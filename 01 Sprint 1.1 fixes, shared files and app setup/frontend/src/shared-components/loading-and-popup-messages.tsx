// SHARED: pop-up messages, data loading and simple states used by all screens.
/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, Inbox } from 'lucide-react'
import api, { errorMessage, pageCache } from '../server-connection'
import { Ic } from './icons'

// ---------------------------------------------------------------------
// Toasts: slide up from the bottom right and leave after 2.6 s.
// Undoable actions keep an Undo link (and a shrinking bar).
// ---------------------------------------------------------------------
export interface ToastOptions {
  error?: boolean
  undo?: () => void
  /** How long the toast stays, in ms. */
  ms?: number
}

// One message in the corner
interface ToastItem extends ToastOptions {
  id: number
  text: string
}

type ToastFn = (text: string, options?: boolean | ToastOptions) => void

const ToastContext = createContext<ToastFn>(() => undefined)

// Shows those messages
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null)
  const nextId = useRef(1)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Add a message
  const push = useCallback<ToastFn>((text, options) => {
    const opts: ToastOptions = typeof options === 'boolean' ? { error: options } : options ?? {}
    const id = nextId.current++
    const ms = opts.ms ?? (opts.undo ? 30000 : opts.error ? 6000 : 2600)

    clearTimeout(timer.current)
    setToast({ id, text, ...opts, ms })
    timer.current = setTimeout(() => setToast(t => (t?.id === id ? null : t)), ms)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast${toast.error ? ' err' : ''}`}>
            {toast.error ? (
              <Ic n="alertCircle" />
            ) : (
              <svg className="okmark" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" pathLength="1" />
                <path d="M7.5 12.5l3 3 6-6.5" pathLength="1" />
              </svg>
            )}
            <span>{toast.text}</span>
            {toast.undo && (
              <b
                tabIndex={0}
                role="button"
                onClick={() => {
                  setToast(null)
                  toast.undo?.()
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    setToast(null)
                    toast.undo?.()
                  }
                }}
              >
                Undo
              </b>
            )}
            {toast.undo && <span className="ubar" style={{ animationDuration: `${toast.ms}ms` }} />}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

// ---------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------
export function useToast() {
  return useContext(ToastContext)
}

// Load data from the server
export function useLoad<T>(url: string | null, params?: Record<string, unknown>) {
  const key = JSON.stringify(params ?? {})
  const page = url ? `${url} ${key}` : ''
  const [data, setData] = useState<T | null>(() => (pageCache.entries.get(page) as T | undefined) ?? null)
  const [shown, setShown] = useState(page)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [settled, setSettled] = useState('')
  // Moving to something already seen shows it straight away.
  if (shown !== page) {
    setShown(page)
    const hit = pageCache.entries.get(page) as T | undefined
    if (hit !== undefined) setData(hit)
  }
  const request = `${url} ${key} ${tick}`
  // Loading until the answer to the latest request has arrived.
  const loading = Boolean(url) && settled !== request

  // Run the loading
  useEffect(() => {
    if (!url) return

    let alive = true
    const version = pageCache.version

    api
      .get<T>(url, { params: JSON.parse(key) })
      .then(({ data: result }) => {
        if (!alive) return
        if (version === pageCache.version) pageCache.entries.set(`${url} ${key}`, result)
        // Unchanged data keeps the same object, so anything typed on the page is not reset.
        setData(previous => (tick === 0 && JSON.stringify(previous) === JSON.stringify(result) ? previous : result))
        setError(null)
      })
      .catch(err => {
        if (alive) setError(errorMessage(err, 'Unable to load this page'))
      })
      .finally(() => {
        if (alive) setSettled(request)
      })

    return () => {
      alive = false
    }
  }, [url, key, request, tick])

  // Load the data again
  const reload = useCallback(() => setTick(t => t + 1), [])

  return { data, setData, error, loading, reload }
}

/**
 * Resets local state when `key` changes, for example when fresh data arrives.
 * `apply` runs during render, so it may only set this component's own state.
 */
export function useSync<T>(key: T, apply: (key: T) => void) {
  const [seen, setSeen] = useState<{ key: T } | null>(null)

  if (!seen || !Object.is(seen.key, key)) {
    setSeen({ key })
    apply(key)
  }
}

// ---------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------
export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-lines" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="loading-label">{label}</span>
    </div>
  )
}

// Error box with a retry button
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty">
      <AlertCircle size={28} />
      <div className="title">Something went wrong</div>
      <div>{message}</div>
      {onRetry && (
        // Button: try loading again
        <button className="btn sm mt-8" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

// "Nothing here yet" box
export function Empty({
  title,
  children,
  icon,
  action,
}: {
  title: string
  children?: ReactNode
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="empty">
      {icon ?? <Inbox size={28} />}
      <div className="title">{title}</div>
      {children && <div>{children}</div>}
      {action && <div className="mt-8">{action}</div>}
    </div>
  )
}

