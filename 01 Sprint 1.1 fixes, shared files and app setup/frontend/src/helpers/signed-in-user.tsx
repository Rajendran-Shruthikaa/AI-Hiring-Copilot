// FEATURE SYS-01: keeps track of who is signed in.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import api, { session, type Role, type SessionUser } from '../server-connection'
import { IDLE_FLAG, markActive, watchIdle } from './sign-out-when-idle'

// What the rest of the app can ask about sign-in
interface AuthState {
  user: SessionUser | null
  login: (email: string, password: string, role: Role, remember: boolean) => Promise<SessionUser>
  logout: () => Promise<void>
  setUser: (user: SessionUser) => void
}

const AuthContext = createContext<AuthState | null>(null)

// Keeps track of who is signed in
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(() => session.get()?.user ?? null)

  // Check for a saved session when the page opens
  useEffect(() => {
    // Forget the user when they are signed out
    const onSignedOut = () => setUserState(null)

    window.addEventListener('hirelens:signed-out', onSignedOut)

    return () => window.removeEventListener('hirelens:signed-out', onSignedOut)
  }, [])

  // Refresh the profile once per load so role changes take effect.
  useEffect(() => {
    if (!session.get()) return

    api
      .get<SessionUser>('/auth/me')
      .then(({ data }) => {
        session.updateUser(data)
        setUserState(data)
      })
      .catch(() => undefined)
  }, [])

  // Sign in
  const login = useCallback(async (email: string, password: string, role: Role, remember: boolean) => {
    const { data } = await api.post('/auth/login', { email, password, role })

    session.save(data, remember)
    markActive()
    setUserState(data.user)

    return data.user as SessionUser
  }, [])

  // Sign out
  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // The local session is cleared either way.
    }

    session.clear()
    setUserState(null)
  }, [])

  // SYS-01: log out after a period without any activity, also after closing the tab.
  const signedIn = Boolean(user)
  // Sign out after a long time without use
  useEffect(() => {
    if (!signedIn) return

    return watchIdle(() => {
      // Set first: the sign-in page reads it as soon as the user is cleared.
      sessionStorage.setItem(IDLE_FLAG, '1')
      void logout()
    })
  }, [signedIn, logout])

  // Save the signed-in user
  const setUser = useCallback((next: SessionUser) => {
    session.updateUser(next)
    setUserState(next)
  }, [])

  const value = useMemo(() => ({ user, login, logout, setUser }), [user, login, logout, setUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const value = useContext(AuthContext)

  if (!value) throw new Error('useAuth must be used inside AuthProvider')

  return value
}
