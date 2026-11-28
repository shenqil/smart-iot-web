import { nextAlarmCursor } from '@shared/api/alarm'
import { QueryClient, QueryClientProvider, useInfiniteQuery } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

type Page = { records: { id: number }[]; hasMore: boolean; nextCursor?: string }

function pageOf(from: number, count: number, more: boolean): Page {
  const ids = Array.from({ length: count }, (_, index) => from - index)
  const last = ids[ids.length - 1]
  return { records: ids.map((id) => ({ id })), hasMore: more, nextCursor: more ? String(last) : undefined }
}

describe('告警列表刷新', () => {
  it('新告警进来后，后续页跟新的第一页游标，边界上的记录还在', async () => {
    let shifted = false
    const calls: (string | undefined)[] = []
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(
      () =>
        useInfiniteQuery({
          queryKey: ['alarms', 'refresh'],
          initialPageParam: undefined as string | undefined,
          queryFn: ({ pageParam }) => {
            calls.push(pageParam)
            if (!pageParam) return shifted ? pageOf(101, 20, true) : pageOf(100, 20, true)
            if (pageParam === '81') return pageOf(80, 20, false)
            if (pageParam === '82') return pageOf(81, 20, false)
            throw new Error(`意外游标 ${pageParam}`)
          },
          getNextPageParam: (last) => nextAlarmCursor(last),
        }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    await result.current.fetchNextPage()
    shifted = true
    calls.length = 0
    await result.current.refetch()
    const ids = result.current.data?.pages.flatMap((page) => page.records.map((alarm) => alarm.id)) ?? []
    expect(calls).toEqual([undefined, '82'])
    expect(ids).toContain(81)
  })
})
