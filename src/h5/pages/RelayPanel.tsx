import type { AppDevice } from '@shared/api/device'
import {
  type ControlOutcome,
  controlRelay,
  interpretControl,
  type RelayLink,
  relayLinksKey,
  relayLinksQuery,
  releaseRelayHold,
} from '@shared/api/relay'
import { handleGlobalError } from '@shared/queryClient'
import { linkageActionText, linkageTriggerText } from '@shared/relay/linkage'
import { autoControlText, nextActionText, scheduleText } from '@shared/relay/schedule'
import { relayKind } from '@shared/telemetry/lib/channelKind'
import {
  type AppRelay,
  agoText,
  byChannel,
  channelName,
  type Realtime,
  relayBlockedReason,
} from '@shared/telemetry/lib/realtime'
import { realtimeKey } from '@shared/telemetry/realtime/api'
import { RelayGlyph } from '@shared/telemetry/realtime/ChannelGlyph'
import { hashKey, notifyManager, type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCompanyId } from '@/hooks/session'
import { useNow } from '@/hooks/useNow'
import { fmtDateTime } from '@/lib/time'
import { Card, mobileDialog as Dialog, Failure, Icon, Notice, showFailure, mobileToast as Toast } from '../ui'

export default function MobileRelayPanel({
  device,
  realtime,
  realtimeError = false,
  refreshTick = 0,
  deviceQueryKey,
  compact = false,
}: {
  device: AppDevice
  realtime?: Realtime
  realtimeError?: boolean
  refreshTick?: number
  deviceQueryKey?: QueryKey
  compact?: boolean
}) {
  const cid = useCompanyId()
  const qc = useQueryClient()
  const now = useNow(10_000)
  const linksQuery = useQuery({ ...relayLinksQuery(cid, device.deviceSn), enabled: device.relays.length > 0 })
  const [denied, setDenied] = useState<{ message: string; tick: number }>()
  const stopVerification = useRef<(() => void) | undefined>(undefined)
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set())
  const busyRef = useRef(new Set<number>())
  const alive = useRef(true)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  if (denied && refreshTick !== denied.tick) setDenied(undefined)

  const lockControls = (message: string) => {
    const lock = { message, tick: refreshTick }
    setDenied(lock)
    stopVerification.current?.()
    if (!deviceQueryKey) return

    // GIS 只认可拒绝后两项查询各自的成功响应，忽略本地缓存写入和时间戳精度。
    const cache = qc.getQueryCache()
    const pending = new Set([hashKey(deviceQueryKey), hashKey(realtimeKey(cid, device.deviceSn))])
    const unsubscribe = cache.subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual) return
      if (!pending.delete(event.query.queryHash) || pending.size) return
      unsubscribe()
      notifyManager.schedule(() => {
        if (alive.current) setDenied((current) => (current === lock ? undefined : current))
      })
    })
    stopVerification.current = unsubscribe
  }

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stopVerification.current?.()
      timers.current.forEach(clearTimeout)
    }
  }, [])

  const links = useMemo(
    () => new Map<number, RelayLink>((linksQuery.data ?? []).map((l) => [l.channel, l])),
    [linksQuery.data],
  )

  const blocked =
    (realtimeError
      ? compact
        ? '实时状态暂不可用，已暂停控制'
        : '实时状态获取失败，下拉刷新后再控制'
      : relayBlockedReason(device, realtime?.online ?? device.online)) || denied?.message

  const relays = byChannel(device.relays)

  const showLinkageRules = (relay: AppRelay, link: RelayLink) => {
    void Dialog.alert({
      title: `${channelName(relay)} · 联动规则`,
      content: (
        <div style={{ textAlign: 'left', fontSize: 13, lineHeight: 1.6 }}>
          <div>受以下告警规则联动控制（告警时自动执行）：</div>
          {link.linkages.map((l) => (
            <div key={l.ruleId}>
              · {linkageTriggerText(l)} → {linkageActionText(l.state)}
              {!l.ruleEnabled && ' (规则已停用)'}
            </div>
          ))}
        </div>
      ),
    })
  }

  const showScheduleRules = (relay: AppRelay, link: RelayLink) => {
    void Dialog.alert({
      title: `${channelName(relay)} · 定时规则`,
      content: (
        <div style={{ textAlign: 'left', fontSize: 13, lineHeight: 1.6 }}>
          <div>定时开关：</div>
          {link.schedules.map((s) => (
            <div key={s.id}>
              · {scheduleText(s)}
              {s.remark ? ` (${s.remark})` : ''}
            </div>
          ))}
          {link.next && <div style={{ marginTop: 6 }}>下一次：{nextActionText(link.next)}</div>}
        </div>
      ),
    })
  }

  const run = async (relay: AppRelay, state: 0 | 1, takeover = false) => {
    const ch = relay.channel
    let outcome: ControlOutcome
    try {
      outcome = interpretControl({ ok: true, data: await controlRelay(cid, device.deviceSn, ch, state, takeover) })
    } catch (error) {
      outcome = interpretControl({ ok: false, error })
      if (outcome.lockAll && alive.current) lockControls(outcome.message)
      if (outcome.global) handleGlobalError(error)
    } finally {
      busyRef.current.delete(ch)
      if (alive.current) setBusy(new Set(busyRef.current))
    }

    if (takeover) void qc.invalidateQueries({ queryKey: relayLinksKey(cid, device.deviceSn) })
    if (outcome.global) return

    const name = channelName(relay)
    if (alive.current) {
      Toast.show({
        content: outcome.level === 'success' ? `${name}已${state ? '开启' : '关闭'}` : outcome.message,
      })
    }

    const actual = outcome.actualState
    if (actual != null) {
      qc.setQueryData<Realtime>(realtimeKey(cid, device.deviceSn), (old) => {
        if (!old) return old
        const nextRelays = [...(old.relays ?? [])]
        nextRelays[ch] = actual
        return { ...old, relays: nextRelays }
      })
    }
    if (outcome.refresh) void qc.invalidateQueries({ queryKey: realtimeKey(cid, device.deviceSn) })
    if (outcome.refreshAgain && alive.current) {
      timers.current.push(
        setTimeout(() => {
          void qc.invalidateQueries({ queryKey: realtimeKey(cid, device.deviceSn) })
        }, 5_000),
      )
    }
    void qc.invalidateQueries({ queryKey: ['app', cid, 'operations'] })
    void qc.invalidateQueries({ queryKey: ['app', cid, 'devices'] })
  }

  const toggle = async (relay: AppRelay, next: 0 | 1) => {
    const ch = relay.channel
    if (blocked || busyRef.current.has(ch) || !linksQuery.data) return

    busyRef.current.add(ch)
    setBusy(new Set(busyRef.current))

    const link = links.get(ch)
    const takeover = Boolean(link && !link.hold && autoControlText(link))

    if (takeover && link) {
      const ok = await Dialog.confirm({
        title: `手动${next ? '开启' : '关闭'}「${channelName(relay)}」？`,
        content: `当前由${autoControlText(link).trim()}自动控制。接管后暂停联动和定时，直到恢复自动。`,
        confirmText: `接管并${next ? '开启' : '关闭'}`,
        cancelText: '取消',
      })
      if (!ok) {
        busyRef.current.delete(ch)
        if (alive.current) setBusy(new Set(busyRef.current))
        return
      }
      if (!alive.current) return
      return run(relay, next, true)
    }

    if (!next) return run(relay, 0, false)

    const ok = await Dialog.confirm({
      title: `开启「${channelName(relay)}」？`,
      content: '确认现场安全后再开启。',
      confirmText: '开启',
      cancelText: '取消',
    })
    if (!ok) {
      busyRef.current.delete(ch)
      if (alive.current) setBusy(new Set(busyRef.current))
      return
    }
    if (!alive.current) return
    return run(relay, 1, false)
  }

  const release = async (relay: AppRelay) => {
    const ch = relay.channel
    if (blocked || busyRef.current.has(ch)) return
    busyRef.current.add(ch)
    setBusy(new Set(busyRef.current))
    try {
      const ok = await Dialog.confirm({
        title: '恢复自动控制？',
        content: '恢复联动和定时，不改变当前开关。',
        confirmText: '恢复自动',
        cancelText: '取消',
      })
      if (!ok || !alive.current) return
      const r = await releaseRelayHold(cid, device.deviceSn, ch)
      if (alive.current) Toast.show({ content: r.released ? '已恢复自动控制' : '当前未处于接管状态' })
    } catch (e) {
      showFailure(e)
    } finally {
      busyRef.current.delete(ch)
      if (alive.current) setBusy(new Set(busyRef.current))
      void qc.invalidateQueries({ queryKey: relayLinksKey(cid, device.deviceSn) })
      void qc.invalidateQueries({ queryKey: ['app', cid, 'operations'] })
    }
  }

  const updated = realtime?.relaysAt && (
    <span className="lg-muted" title={fmtDateTime(realtime.relaysAt)}>
      更新于 {agoText(realtime.relaysAt, now)}
    </span>
  )
  const rows = relays.map((relay, index) => {
    const channel = relay.channel
    const value = realtime?.relays?.[channel]
    const known = value === 0 || value === 1
    const on = value === 1
    const link = links.get(channel)
    const isBusy = busy.has(channel)
    const disabled = Boolean(blocked) || !linksQuery.data || isBusy || (compact && (!known || linksQuery.isError))
    const icon = relay.iconUrl || undefined
    const kind = relayKind(relay)

    return (
      <div key={channel}>
        {index > 0 && <div className="lg-divider" />}
        <div className="lg-list-row" style={{ cursor: 'default' }}>
          <span
            className="lg-tile lg-tile-sm"
            style={{
              background: on ? 'linear-gradient(150deg,#2fbf8f,#0b7a58)' : 'linear-gradient(150deg,#94a3b8,#64748b)',
            }}
          >
            {icon ? (
              <img src={icon} alt="" style={{ width: 20, height: 20, objectFit: 'contain' }} />
            ) : (
              <RelayGlyph kind={kind} className="size-5" />
            )}
          </span>

          <div className="lg-grow">
            <div className="lg-list-name lg-ellipsis">{channelName(relay)}</div>
            <div className="lg-list-sub">
              {compact ? (link?.hold ? '接管中 · ' : '') : `通道 ${channel} · `}
              <span style={{ color: on ? 'var(--lg-green)' : undefined, fontWeight: on ? 700 : undefined }}>
                {known ? (on ? '已开启' : '已关闭') : '状态未知'}
                {isBusy ? ' · 执行中…' : ''}
              </span>
            </div>

            {!compact && link && (link.linkages.length > 0 || link.schedules.length > 0 || link.hold) && (
              <div className="lg-tag-row" style={{ marginTop: 6 }}>
                {link.linkages.length > 0 && (
                  <button type="button" className="lg-tag info" onClick={() => showLinkageRules(relay, link)}>
                    <Icon name="zap" size={12} /> 联动 {link.linkages.length}
                  </button>
                )}
                {link.schedules.length > 0 && (
                  <button type="button" className="lg-tag plain" onClick={() => showScheduleRules(relay, link)}>
                    <Icon name="clock" size={12} /> 定时 {link.schedules.length}
                  </button>
                )}
                {link.hold && (
                  <>
                    <span className="lg-tag warn" title={`${link.hold.operatorName || '—'} 手动接管`}>
                      <Icon name="lock" size={11} /> 接管中
                    </span>
                    <button
                      type="button"
                      className="lg-sec-link"
                      style={{ fontSize: 11.5, minHeight: 24, padding: '0 4px' }}
                      disabled={disabled}
                      onClick={() => void release(relay)}
                    >
                      恢复自动
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`${channelName(relay)}开关`}
            disabled={disabled}
            className="lg-switch"
            onClick={() => void toggle(relay, on ? 0 : 1)}
          >
            <i />
          </button>
        </div>
      </div>
    )
  })
  return (
    <>
      {compact && (
        <div className="lg-sec-head">
          <h3>设备控制</h3>
          {updated}
        </div>
      )}
      {blocked && <Notice tone="warning">{blocked}</Notice>}
      {linksQuery.isError && <Failure error={linksQuery.error} retry={() => void linksQuery.refetch()} />}

      {compact ? (
        rows
      ) : (
        <Card className="lg-card-tight" title={`继电器控制（${relays.length} 路）`} extra={updated}>
          {rows}
        </Card>
      )}
      {!compact && (
        <p className="lg-hint lg-hint-light">开关操作将下发到设备并记入操作记录；请确认现场安全后再操作。</p>
      )}
    </>
  )
}
