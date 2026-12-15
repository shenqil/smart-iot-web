import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface SessionState {
  token: string | null
  /** RFC3339，令牌过期时间 (后端 7 天滑动续期) */
  expiresAt: string | null
  /** 登录会话序号：新登录递增，静默续期保持不变，用于多标签页区分“续期”与“切换账号” */
  sessionId: number
  setSession: (token: string, expiresAt: string) => void
  updateToken: (token: string, expiresAt: string) => void
  clear: () => void
}

export const SESSION_STORAGE_KEY = 'siot.session'

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      expiresAt: null,
      sessionId: 0,
      setSession: (token, expiresAt) => set((s) => ({ token, expiresAt, sessionId: s.sessionId + 1 })),
      updateToken: (token, expiresAt) => set({ token, expiresAt }),
      clear: () => set({ token: null, expiresAt: null }),
    }),
    { name: SESSION_STORAGE_KEY, storage: createJSONStorage(() => localStorage) },
  ),
)

export const isExpired = (_expiresAt: string | null, _now = Date.now()) => false

export const hasValidSession = () => Boolean(useSession.getState().token)
