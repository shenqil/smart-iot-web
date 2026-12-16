import { type LoaderFunctionArgs, replace } from 'react-router'
import { meQuery, myCompaniesQuery } from '@/shared/api/auth'
import type { Schemas } from '@/shared/api/client'
import { isMiniProgramRuntime, markMiniProgramEmbed } from '@/shared/miniprogram'
import { queryClient } from '@/shared/queryClient'
import { usePref } from '@/shared/stores/pref'
import { useSession } from '@/shared/stores/session'

const destinations = [
  'home',
  'sites',
  'devices',
  'device-list',
  'alarms',
  'alarm-list',
  'map',
  'operations',
  'me',
  'profile',
  'company-info',
  'device-info',
] as const

type HandoffDestination = (typeof destinations)[number]

const FORWARDED_PARAMS = ['deviceSn', 'deviceTypeId', 'mode', 'tab', 'status', 'severity', 'processed'] as const

function parsePositiveId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const num = Number(value)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

export function resolveHandoffPath(companyId: number, params: URLSearchParams): string {
  const rawTarget = params.get('target')
  const page: HandoffDestination = destinations.find((item) => item === rawTarget) ?? 'home'

  let pathname = `/h5/${companyId}/${page}`
  if (page === 'sites') {
    const siteId = parsePositiveId(params.get('siteId'))
    if (siteId) pathname = `/h5/${companyId}/sites/${siteId}`
  } else if (page === 'alarms') {
    const alarmId = parsePositiveId(params.get('alarmId'))
    if (alarmId) pathname = `/h5/${companyId}/alarms/${alarmId}`
  }

  const query = new URLSearchParams()
  for (const key of FORWARDED_PARAMS) {
    const val = params.get(key)
    if (val) query.set(key, val)
  }
  const siteId = params.get('siteId')
  if (siteId && page !== 'sites') query.set('siteId', siteId)

  const qs = query.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

export async function h5HandoffLoader({ request }: LoaderFunctionArgs) {
  const searchParams = new URL(request.url).searchParams
  const { hash, pathname, search } = window.location
  const handoff = new URLSearchParams(hash.slice(1))
  const token = handoff.get('token')
  const expiresAt = handoff.get('expiresAt')

  if (hash) window.history.replaceState(window.history.state, '', pathname + search)
  if (!isMiniProgramRuntime()) {
    throw new Response('请从微信小程序打开该页面', { status: 403 })
  }
  markMiniProgramEmbed()
  if (!token) {
    throw new Response('小程序登录已失效，请返回小程序重新打开', { status: 401 })
  }

  const headers = { Authorization: `Bearer ${token}` }
  const [meResponse, companiesResponse] = await Promise.all([
    fetch('/api/v1/auth/me', { headers, cache: 'no-store', signal: request.signal }),
    fetch('/api/v1/auth/companies', { headers, cache: 'no-store', signal: request.signal }),
  ])

  const failedResponse = !companiesResponse.ok ? companiesResponse : !meResponse.ok ? meResponse : null
  if (failedResponse) {
    if (failedResponse.status === 401 && useSession.getState().token === token) {
      useSession.getState().clear()
    }
    const message =
      failedResponse.status === 401
        ? '小程序登录已过期，请返回小程序重新登录'
        : '无法同步小程序登录，请返回小程序后重新打开'
    throw new Response(message, { status: failedResponse.status })
  }

  const [me, companies] = (await Promise.all([meResponse.json(), companiesResponse.json()])) as [
    Schemas['DtoProfile'],
    Schemas['DtoMyCompany'][] | null,
  ]
  const companyList = companies ?? []

  await queryClient.cancelQueries()
  request.signal.throwIfAborted()
  queryClient.clear()
  useSession.getState().setSession(token, expiresAt ?? '')
  queryClient.setQueryData(meQuery.queryKey, me)
  queryClient.setQueryData(myCompaniesQuery.queryKey, companyList)

  const requestedCompanyId = parsePositiveId(searchParams.get('companyId'))
  const preferred = requestedCompanyId ?? usePref.getState().lastCompanyId
  const company =
    companyList.find((item) => item.accessible && item.companyId === preferred) ??
    companyList.find((item) => item.accessible)

  return replace(company ? resolveHandoffPath(company.companyId, searchParams) : '/h5/no-company')
}
