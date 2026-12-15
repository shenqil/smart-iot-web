import { useEffect, useState } from 'react'
import { BIZ_TZ, bizNow, dayjs } from '@/lib/time'
import { parseBizTime } from '../analysisRange'
import { mobileToast } from './feedback'
import { FilterOptions } from './selection'

export function validateRecordRange(start: string, end: string) {
  if (!start && !end) return ''
  const a = parseBizTime(start),
    b = parseBizTime(end)
  if (!a.isValid() || !b.isValid() || !b.isAfter(a)) return '请填写完整有效的时间范围'
  if (a.isBefore(bizNow().subtract(1, 'month').startOf('month'))) return '记录只保留当月与上月'
  if (b.isAfter(bizNow())) return '结束时间不能晚于当前时间'
  return ''
}
const wallTime = (value?: string) => {
  const date = value ? dayjs(value).tz(BIZ_TZ) : null
  return date?.isValid() ? date.format('YYYY-MM-DDTHH:mm') : ''
}
export type RecordRangePreset = '' | 'today' | '7d' | '31d' | 'custom'
const PRESETS: { label: string; value: RecordRangePreset }[] = [
  { label: '全部', value: '' },
  { label: '今天', value: 'today' },
  { label: '7 天', value: '7d' },
  { label: '31 天', value: '31d' },
  { label: '自定义', value: 'custom' },
]
const PRESET_VALUES = new Set<string>(PRESETS.map((item) => item.value))

/** 地址栏里认得出的预设。认不出就交给起止时间再判断。 */
export function knownRecordRange(value?: string | null): RecordRangePreset | undefined {
  return value != null && PRESET_VALUES.has(value) ? (value as RecordRangePreset) : undefined
}

/** 7 天、31 天都从当天 0 点起算，含今天在内分别是 7 个、31 个日历日。 */
export function presetBounds(key: string, now = bizNow()) {
  const earliest = now.subtract(1, 'month').startOf('month')
  let start =
    key === 'today'
      ? now.startOf('day')
      : key === '7d'
        ? now.subtract(6, 'day').startOf('day')
        : now.subtract(30, 'day').startOf('day')
  if (start.isBefore(earliest)) start = earliest
  return { start: start.format('YYYY-MM-DDTHH:mm'), end: now.format('YYYY-MM-DDTHH:mm') }
}
function matchedPreset(start: string, end: string) {
  if (!start && !end) return ''
  for (const key of ['today', '7d', '31d']) {
    const bounds = presetBounds(key)
    if (start === bounds.start && end === bounds.end) return key
  }
  return 'custom'
}
export function TimeFilter({
  start,
  end,
  preset,
  apply,
}: {
  start?: string
  end?: string
  /** 已应用的预设。有值时不再用「结束时间是否刚好是现在」来猜，避免过一分钟变成自定义。 */
  preset?: string | null
  apply: (start: string, end: string, preset: RecordRangePreset) => void
}) {
  const [a, setA] = useState(() => wallTime(start)),
    [b, setB] = useState(() => wallTime(end)),
    [custom, setCustom] = useState(false)
  useEffect(() => {
    setA(wallTime(start))
    setB(wallTime(end))
    setCustom(knownRecordRange(preset) === 'custom')
  }, [start, end, preset])
  const stored = knownRecordRange(preset)
  const selected = custom ? 'custom' : (stored ?? matchedPreset(wallTime(start), wallTime(end)))
  const choose = (key: string) => {
    if (key === 'custom') {
      setCustom(true)
      return
    }
    setCustom(false)
    if (!key) {
      apply('', '', '')
      return
    }
    const bounds = presetBounds(key)
    apply(parseBizTime(bounds.start).format(), parseBizTime(bounds.end).format(), key as RecordRangePreset)
  }
  return (
    <section className="h5-time-filter">
      <FilterOptions label="时间" value={selected} options={PRESETS} onChange={choose} />
      {selected === 'custom' && (
        <>
          <div className="lg-field">
            <label htmlFor="lg-time-start">开始时间</label>
            <div className="lg-input-wrap">
              <input
                id="lg-time-start"
                type="datetime-local"
                min={bizNow().subtract(1, 'month').startOf('month').format('YYYY-MM-DDTHH:mm')}
                max={bizNow().format('YYYY-MM-DDTHH:mm')}
                value={a}
                onChange={(e) => setA(e.target.value)}
              />
            </div>
          </div>
          <div className="lg-field">
            <label htmlFor="lg-time-end">结束时间</label>
            <div className="lg-input-wrap">
              <input
                id="lg-time-end"
                type="datetime-local"
                value={b}
                max={bizNow().format('YYYY-MM-DDTHH:mm')}
                onChange={(e) => setB(e.target.value)}
              />
            </div>
          </div>
          <button
            type="button"
            className="lg-btn lg-btn-ghost"
            onClick={() => {
              const error = validateRecordRange(a, b)
              if (error) {
                mobileToast.show(error)
                return
              }
              apply(a ? parseBizTime(a).format() : '', b ? parseBizTime(b).format() : '', 'custom')
            }}
          >
            应用时间
          </button>
        </>
      )}
    </section>
  )
}
