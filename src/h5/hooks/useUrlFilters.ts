import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/** 列表筛选写在地址上。条件变化时丢掉旧游标，列表从最新一条重新往下加载。 */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams()
  const patch = useCallback(
    (values: Record<string, string>) =>
      setParams((old) => {
        const next = new URLSearchParams(old)
        next.delete('page')
        next.delete('cursor')
        for (const [k, v] of Object.entries(values)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      }),
    [setParams],
  )
  return { params, setParams, patch }
}
