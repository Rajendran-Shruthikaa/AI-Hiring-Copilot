// How the screens talk to the server: every screen uses "api" from this file.
// api.get('/x') reads data, api.post('/x', ...) sends data. The address becomes <server>/api/x.
// The sign-in token is added automatically, so the server knows who is asking.
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

export type Role = 'hr' | 'interviewer' | 'hiring_manager' | 'management'

// Home page of each role
export const HOME_BY_ROLE: Record<Role, string> = {
  hr: '/hr',
  interviewer: '/interviews',
  hiring_manager: '/hm',
  management: '/mgmt',
}

// The signed-in person
export interface SessionUser {
  id: string
  email: string | null
  full_name: string
  role: Role
  role_label: string
  is_admin: boolean
  initials: string
}

// What is kept in the browser
interface StoredSession {
  access_token: string
  refresh_token: string
  expires_at: number
  user: SessionUser
}

const KEY = 'hirelens_session'

/**
 * Pages already loaded, so going back to one shows it at once while it is
 * fetched again. Kept in memory only, and emptied after any change or sign-out.
 */
export const pageCache = {
  entries: new Map<string, unknown>(),
  /** Goes up on every clear, so an answer asked for before a change is not kept. */
  version: 0,
  // Empties the saved page data
  clear() {
    this.entries.clear()
    this.version += 1
  },
}

/** "Keep me signed in" uses localStorage; otherwise the tab's sessionStorage. */
export const session = {
  // Reads the saved sign-in from the browser
  get(): StoredSession | null {
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY)

    if (!raw) return null

    try {
      return JSON.parse(raw) as StoredSession
    } catch {
      return null
    }
  },
  // Saves the sign-in ("Keep me signed in" keeps it longer)
  save(value: StoredSession, remember?: boolean) {
    const persist = remember ?? localStorage.getItem(KEY) !== null

    this.clear()
    ;(persist ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(value))
  },
  // Updates the saved user details
  updateUser(user: SessionUser) {
    const current = this.get()

    if (current) this.save({ ...current, user })
  },
  // Signs out: removes the saved sign-in
  clear() {
    pageCache.clear()
    localStorage.removeItem(KEY)
    sessionStorage.removeItem(KEY)
  },
}

/**
 * Backend address. Empty in local development, where Vite forwards /api to
 * the backend. On the live site VITE_API_URL is the backend's Vercel URL.
 */
const API_ORIGIN = String(import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')

export const API_BASE = `${API_ORIGIN}/api`

/**
 * Largest upload per request. The live backend (a Vercel Function) accepts
 * request bodies up to 4.5 MB; a local server accepts 10 MB per file.
 */
export const MAX_UPLOAD_BYTES = API_ORIGIN ? 4 * 1024 * 1024 : 10 * 1024 * 1024
export const MAX_UPLOAD_LABEL = `${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB`

/** CVs sent per upload request. On the live site each request processes its own CVs. */
export const UPLOAD_BATCH_FILES = API_ORIGIN ? 5 : 25

/** Most CVs HR can add to one upload. */
export const MAX_UPLOAD_FILES = 500

/** Most bytes of files in one upload request. Only the live site has this limit. */
export const MAX_REQUEST_BYTES = API_ORIGIN ? 4 * 1024 * 1024 : Infinity

const api = axios.create({ baseURL: API_BASE, timeout: 180000 })

// Does this request change data? (anything except reading)
const changesData = (method?: string) => Boolean(method) && method!.toLowerCase() !== 'get'

// Add the sign-in token to every request
api.interceptors.request.use(config => {
  if (changesData(config.method)) pageCache.clear()

  const current = session.get()

  if (current?.access_token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${current.access_token}`
  }

  return config
})

let refreshing: Promise<string | null> | null = null

// Get a new token when the old one expires
async function refreshToken(): Promise<string | null> {
  const current = session.get()

  if (!current?.refresh_token) return null

  try {
    const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refresh_token: current.refresh_token })

    session.save(data)

    return data.access_token as string
  } catch {
    return null
  }
}

// If the server says "expired", refresh and try again
api.interceptors.response.use(
  response => {
    if (changesData(response.config.method)) pageCache.clear()

    return response
  },
  async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined

    if (changesData(config?.method)) pageCache.clear()

    if (error.response?.status === 401 && config && !config._retried && !config.url?.startsWith('/auth/')) {
      config._retried = true
      refreshing ??= refreshToken().finally(() => {
        refreshing = null
      })

      const token = await refreshing

      if (token) {
        config.headers.Authorization = `Bearer ${token}`

        return api(config)
      }

      session.clear()
      window.dispatchEvent(new Event('hirelens:signed-out'))
    }

    return Promise.reject(error)
  },
)

/** Returns the backend's error message, or the fallback text. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.'
    if (!error.response) return 'Cannot reach the server. Check that the backend is running.'
    if (error.response.status === 413) return `The upload is too large (limit ${MAX_UPLOAD_LABEL}). Try a smaller file.`

    const data = error.response.data as { message?: unknown } | Blob | undefined
    const message = data && !(data instanceof Blob) ? data.message : undefined

    if (Array.isArray(message)) return message.join('. ')
    if (typeof message === 'string' && message.trim()) return message
  }

  return fallback
}


export default api
