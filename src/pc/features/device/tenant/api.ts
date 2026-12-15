import { api, companyHeader, type Schemas, unwrap } from '@/api/client'
import { fetchAllPages } from '@/api/page'
import type { PageParams } from '@/api/types'

export type DeviceTenantCreateBody = Schemas['TenantCreateDeviceBody']
export type MountedSite = Schemas['DtoMountedSite']
export type AvailableSite = Schemas['DtoCompanySite']

export const tenantDeviceKeys = {
  all: (cid: number) => ['tenant', cid, 'devices'] as const,
  list: (cid: number) => ['tenant', cid, 'devices', 'list'] as const,
  sites: (cid: number, sn: string) => ['tenant', cid, 'devices', sn, 'sites'] as const,
}

/** 设备一次最多挂载的园区数 (PUT siteIds 上限) */
export const MAX_DEVICE_SITES = 200

/** 企业端设备接口；配置相关接口见 config/api.ts tenantDeviceConfigApi */
export function tenantDeviceApi(cid: number) {
  const header = companyHeader(cid)
  const p = (sn: string) => ({ params: { header, path: { sn } } })
  const sites = (sn: string, q: PageParams) =>
    unwrap(api.GET('/api/v1/tenant/devices/{sn}/sites', { params: { header, path: { sn }, query: q as never } }))
  return {
    list: (q: PageParams) => unwrap(api.GET('/api/v1/tenant/devices', { params: { header, query: q as never } })),
    create: (body: DeviceTenantCreateBody) => unwrap(api.POST('/api/v1/tenant/devices', { params: { header }, body })),
    /** 移出本企业：解除归属与本企业园区下的挂载，设备与基础配置保留 */
    remove: (deviceSns: string[]) =>
      unwrap(api.DELETE('/api/v1/tenant/devices', { params: { header }, body: { deviceSns } })),

    sites,
    availableSites: (sn: string, q: Partial<PageParams>) =>
      unwrap(
        api.GET('/api/v1/tenant/devices/{sn}/sites/available', {
          params: { header, path: { sn }, query: q as never },
        }),
      ),
    /** 设置挂载园区 (全集，按差异增删；空数组解除本企业全部挂载) */
    setSites: (sn: string, siteIds: number[]) =>
      unwrap(api.PUT('/api/v1/tenant/devices/{sn}/sites', { ...p(sn), body: { siteIds } })),
    /** 当前挂载的全部园区 ID (修改前现取，保证全集基于最新数据) */
    mountedSiteIds: async (sn: string) =>
      (await fetchAllPages((page, pageSize) => sites(sn, { page, pageSize }))).map((s) => s.id),
  }
}

/** 在当前挂载集合上增删，得到要提交的全集 */
export function nextSiteIds(current: number[], add: number[] = [], remove: number[] = []): number[] {
  const drop = new Set(remove)
  return [...new Set([...current, ...add])].filter((id) => !drop.has(id))
}
