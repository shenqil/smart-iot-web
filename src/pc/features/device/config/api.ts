import { api, companyHeader, type Schemas, unwrap } from '@/api/client'

export type DeviceDetail = Schemas['DtoDeviceDetail']
/** 修改基本信息 (部分更新：未传的字段不修改；deviceTypeId、经纬度传 null 表示清除) */
export type DeviceUpdateBody = Schemas['DtoDeviceUpdate']
/** 传感器通道 (详情) 与保存时的请求体 */
export type SensorView = Schemas['DtoDeviceSensor']
export type SensorBody = Schemas['DtoDeviceSensorInput']
/** 告警规则 (在传感器配置中维护；联动动作单独配置) */
export type RuleView = Schemas['DtoSensorRule']
export type RuleBody = Schemas['DtoDeviceSensorRuleInput']
export type Calibration = Schemas['DtoSensorCalibration']
export type Simulation = Schemas['DtoSensorSimulation']
/** 继电器通道 (详情) 与保存时的请求体 */
export type RelayView = Schemas['DtoDeviceRelay']
export type RelayFields = Schemas['DtoDeviceRelayInput']
/** 摄像头 (详情；appSecret 脱敏) 与修改请求体 (部分更新) */
export type CameraView = Schemas['DtoDeviceCamera']
export type CameraBody = Schemas['DtoDeviceCameraUpdate']
/** 可选的被控设备 (设备列表行) */
export type DeviceOption = Schemas['DtoCompanyDevice']
/** 定时开关规则 */
export type RelaySchedule = Schemas['DtoScheduleView']
/** 新增 / 修改定时规则 (整体替换) */
export type RelayScheduleBody = Schemas['DtoScheduleInput']
/** 联动配置页：设备的一条告警规则及其联动动作 */
export type LinkageRule = Schemas['DtoAlertRuleView']
export type LinkageAction = Schemas['DtoRuleAction']
export type LinkageActionBody = Schemas['DtoRuleActionInput']
/** 控制本设备某一路继电器的一条规则 (含其他设备的规则) */
export type RelayLinkage = Schemas['DtoLinkageView']

/** 企业级自动化配置接口（告警联动与定时开关仅归属企业管理端） */
export interface DeviceAutomationApi {
  /** 联动：设备的全部告警规则及联动动作 / 整体替换一条规则的联动动作 */
  alertRules: (sn: string) => Promise<LinkageRule[]>
  setActions: (ruleId: number, actions: LinkageActionBody[]) => Promise<LinkageAction[]>
  /** 联动总览：哪些规则控制这台设备的继电器 */
  relayLinkages: (sn: string) => Promise<RelayLinkage[]>
  /** 联动动作：搜索可选的被控设备 (范围内，最多 20 个) */
  searchDevices: (keyword: string) => Promise<DeviceOption[]>
  /** 定时开关：设备的全部规则 / 新增 / 修改 / 删除 */
  schedules: (sn: string) => Promise<RelaySchedule[]>
  createSchedule: (sn: string, body: RelayScheduleBody) => Promise<RelaySchedule>
  updateSchedule: (scheduleId: number, body: RelayScheduleBody) => Promise<RelaySchedule>
  deleteSchedule: (scheduleId: number) => Promise<unknown>
}

/**
 * 设备配置页的接口：平台端与企业端路径不同，页面只依赖这个接口
 * 配置保存后立即生效 (服务端刷新配置缓存)，不需要设备重连
 */
export interface DeviceConfigApi {
  /** 缓存键前缀 (端 + 企业) */
  keyPrefix: readonly unknown[]
  detail: (sn: string) => Promise<DeviceDetail>
  updateBasic: (sn: string, body: DeviceUpdateBody) => Promise<DeviceDetail>
  updateSensors: (sn: string, sensors: SensorBody[]) => Promise<DeviceDetail>
  updateRelays: (sn: string, relays: RelayFields[]) => Promise<DeviceDetail>
  updateCamera: (sn: string, camera: CameraBody) => Promise<void>
  disconnect: (sn: string) => Promise<{ notice: string }>
  /** 设备详情页链接 */
  deviceHref: (sn: string) => string
  /** 企业自动化（仅企业管理端提供） */
  automation?: DeviceAutomationApi
}

const p = (sn: string) => ({ params: { path: { sn } } })

export const adminDeviceConfigApi: DeviceConfigApi = {
  keyPrefix: ['admin', 0, 'devices'],
  detail: (sn) => unwrap(api.GET('/api/v1/admin/devices/{sn}', p(sn))),
  updateBasic: (sn, body) => unwrap(api.PUT('/api/v1/admin/devices/{sn}', { ...p(sn), body })),
  updateSensors: (sn, sensors) =>
    unwrap(api.PUT('/api/v1/admin/devices/{sn}/sensors', { ...p(sn), body: { sensors } })),
  updateRelays: (sn, relays) => unwrap(api.PUT('/api/v1/admin/devices/{sn}/relays', { ...p(sn), body: { relays } })),
  updateCamera: (sn, body) => unwrap(api.PUT('/api/v1/admin/devices/{sn}/camera', { ...p(sn), body })),
  disconnect: (sn) => unwrap(api.POST('/api/v1/admin/devices/{sn}/disconnect', p(sn))),
  deviceHref: (sn) => `/admin/devices/${encodeURIComponent(sn)}`,
}

/** 企业管理端 */
export const tenantDeviceConfigApi = (companyId: number): DeviceConfigApi => {
  const hSn = (sn: string) => ({ params: { path: { sn }, header: companyHeader(companyId) } })
  const hId = (id: number) => ({ params: { path: { id }, header: companyHeader(companyId) } })
  return {
    keyPrefix: ['tenant', companyId, 'devices'],
    detail: (sn) => unwrap(api.GET('/api/v1/tenant/devices/{sn}', hSn(sn))),
    updateBasic: (sn, body) => unwrap(api.PUT('/api/v1/tenant/devices/{sn}', { ...hSn(sn), body })),
    updateSensors: (sn, sensors) =>
      unwrap(api.PUT('/api/v1/tenant/devices/{sn}/sensors', { ...hSn(sn), body: { sensors } })),
    updateRelays: (sn, relays) =>
      unwrap(api.PUT('/api/v1/tenant/devices/{sn}/relays', { ...hSn(sn), body: { relays } })),
    updateCamera: (sn, body) => unwrap(api.PUT('/api/v1/tenant/devices/{sn}/camera', { ...hSn(sn), body })),
    disconnect: (sn) => unwrap(api.POST('/api/v1/tenant/devices/{sn}/disconnect', hSn(sn))),
    deviceHref: (sn) => `/tenant/${companyId}/devices/${encodeURIComponent(sn)}`,
    automation: {
      alertRules: (sn) => unwrap(api.GET('/api/v1/tenant/devices/{sn}/alert-rules', hSn(sn))).then((r) => r ?? []),
      setActions: (rid, actions) =>
        unwrap(api.PUT('/api/v1/tenant/alert-rules/{id}/actions', { ...hId(rid), body: { actions } })).then(
          (r) => r ?? [],
        ),
      relayLinkages: (sn) =>
        unwrap(api.GET('/api/v1/tenant/devices/{sn}/relays/linkages', hSn(sn))).then((r) => r ?? []),
      searchDevices: (keyword) =>
        unwrap(
          api.GET('/api/v1/tenant/devices', {
            params: {
              header: companyHeader(companyId),
              query: { keyword: keyword || undefined, pageSize: 20 } as never,
            },
          }),
        ).then((r) => r.records ?? []),
      schedules: (sn) => unwrap(api.GET('/api/v1/tenant/devices/{sn}/relay-schedules', hSn(sn))).then((r) => r ?? []),
      createSchedule: (sn, body) =>
        unwrap(api.POST('/api/v1/tenant/devices/{sn}/relay-schedules', { ...hSn(sn), body })),
      updateSchedule: (sid, body) => unwrap(api.PUT('/api/v1/tenant/relay-schedules/{id}', { ...hId(sid), body })),
      deleteSchedule: (sid) => unwrap(api.DELETE('/api/v1/tenant/relay-schedules/{id}', hId(sid))),
    },
  }
}

export const deviceDetailKey = (cfg: DeviceConfigApi, sn: string) => [...cfg.keyPrefix, 'detail', sn] as const

/** 联动相关缓存 (规则的联动动作、继电器联动总览)：保存传感器 / 继电器 / 联动后整体失效 */
export const linkageKeys = {
  all: (cfg: DeviceConfigApi) => [...cfg.keyPrefix, 'linkage'] as const,
  rules: (cfg: DeviceConfigApi, sn: string) => [...cfg.keyPrefix, 'linkage', 'rules', sn] as const,
  relays: (cfg: DeviceConfigApi, sn: string) => [...cfg.keyPrefix, 'linkage', 'relays', sn] as const,
}

export const schedulesKey = (cfg: DeviceConfigApi, sn: string) => [...cfg.keyPrefix, 'schedules', sn] as const
