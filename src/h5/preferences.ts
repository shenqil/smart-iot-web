import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface DeviceBookmark {
  deviceSn: string
  name: string
  siteId?: number
}
interface State {
  entries: Record<string, { favorites: DeviceBookmark[]; recent: DeviceBookmark[] }>
  toggle: (userId: number, companyId: number, device: DeviceBookmark) => void
  visit: (userId: number, companyId: number, device: DeviceBookmark) => void
}
export const preferenceKey = (userId: number, companyId: number) => `${userId}:${companyId}`
export const useMobilePreferences = create<State>()(
  persist(
    (set) => ({
      entries: {},
      toggle: (uid, cid, device) =>
        set((s) => {
          const key = preferenceKey(uid, cid),
            entry = s.entries[key] ?? { favorites: [], recent: [] }
          const exists = entry.favorites.some((d) => d.deviceSn === device.deviceSn)
          return {
            entries: {
              ...s.entries,
              [key]: {
                ...entry,
                favorites: exists
                  ? entry.favorites.filter((d) => d.deviceSn !== device.deviceSn)
                  : [...entry.favorites, device],
              },
            },
          }
        }),
      visit: (uid, cid, device) =>
        set((s) => {
          const key = preferenceKey(uid, cid),
            entry = s.entries[key] ?? { favorites: [], recent: [] }
          return {
            entries: {
              ...s.entries,
              [key]: {
                ...entry,
                recent: [device, ...entry.recent.filter((d) => d.deviceSn !== device.deviceSn)].slice(0, 20),
              },
            },
          }
        }),
    }),
    {
      name: 'siot.mobile.preferences.v2',
      version: 2,
      migrate: (persisted) => {
        const state = (persisted ?? {}) as Partial<State>
        const nextEntries: State['entries'] = {}
        const valid = (list: unknown): DeviceBookmark[] =>
          Array.isArray(list)
            ? list.filter((d): d is DeviceBookmark => typeof d?.deviceSn === 'string' && d.deviceSn.length > 0)
            : []
        for (const [k, v] of Object.entries(state.entries ?? {})) {
          nextEntries[k] = { favorites: valid(v?.favorites), recent: valid(v?.recent) }
        }
        return { entries: nextEntries } as State
      },
    },
  ),
)
