import { api, type Schemas, unwrap } from '@/api/client'
import type { PageParams } from '@/api/types'

export type DeviceCreateBody = Schemas['DtoDeviceCreate']
export type DeviceCompany = Schemas['DtoCompany']

export const adminDeviceKeys = {
  all: ['admin', 0, 'devices'] as const,
  list: ['admin', 0, 'devices', 'list'] as const,
}

export const adminDeviceApi = {
  list: (q: PageParams) => unwrap(api.GET('/api/v1/admin/devices', { params: { query: q as never } })),
  create: (body: DeviceCreateBody) => unwrap(api.POST('/api/v1/admin/devices', { body })),
  remove: (deviceSns: string[]) => unwrap(api.DELETE('/api/v1/admin/devices', { body: { deviceSns } })),
  claimToCompany: (companyId: number, deviceSns: string[]) =>
    unwrap(
      api.PUT('/api/v1/admin/companies/{id}/devices', {
        params: { path: { id: companyId } },
        body: { deviceSns },
      }),
    ),
  searchCompanies: (keyword: string) =>
    unwrap(
      api.GET('/api/v1/admin/companies', {
        params: { query: { keyword: keyword || undefined, pageSize: 20, sort: 'name' } },
      }),
    ),
}
