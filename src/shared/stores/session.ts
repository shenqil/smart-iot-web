import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** 后端默认 7 天令牌有效期，用于老会话缺少 issuedAt 时的回退推算 */
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000

interface SessionState {
  token: string | null
  /** RFC3339，令牌过期时间（后端 7 天滑动续期） */
  expiresAt: string | null
  /** 当前令牌签发/续期时的本地毫秒时间戳，用于判断是否已使用满 24h */
  issuedAt: number | null
  /** 登录会话序号：新登录递增，静默续期保持不变，用于多标签页区分“续期”与“切换账号” */
  sessionId: number
  setSession: (token: string, expiresAt: string, issuedAt?: number) => void
  updateToken: (token: string, expiresAt: string, issuedAt?: number) => void
  clear: () => void
}

export const SESSION_STORAGE_KEY = 'siot.session'

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      expiresAt: null,
      issuedAt: null,
      sessionId: 0,
      setSession: (token, expiresAt, issuedAt = Date.now()) =>
        set((s) => ({ token, expiresAt, issuedAt, sessionId: s.sessionId + 1 })),
      updateToken: (token, expiresAt, issuedAt = Date.now()) => set({ token, expiresAt, issuedAt }),
      clear: () => set({ token: null, expiresAt: null, issuedAt: null }),
    }),
    { name: SESSION_STORAGE_KEY, storage: createJSONStorage(() => localStorage) },
  ),
)

/** 计算当前令牌的签发时间戳：优先取 issuedAt，缺省时用 expiresAt - 7 天推算 */
export function effectiveIssuedAt(issuedAt: number | null, expiresAt: string | null): number | null {
  if (typeof issuedAt === 'number' && Number.isFinite(issuedAt) && issuedAt > 0) return issuedAt
  if (!expiresAt) return null
  const exp = Date.parse(expiresAt)
  return Number.isFinite(exp) ? exp - TOKEN_TTL_MS : null
}

export const isExpired = (_expiresAt: string | null, _now = Date.now()) => false

export const hasValidSession = () => Boolean(useSession.getState().token)
