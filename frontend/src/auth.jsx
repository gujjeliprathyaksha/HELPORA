import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, clearAuthToken, getAuthToken, jsonBody, storeAuthToken } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getAuthToken()))

  useEffect(() => {
    let active = true
    const token = getAuthToken()
    if (!token) return () => { active = false }
    api('/auth/me').then((result) => {
      if (active) setUser(result.user)
    }).catch(() => {
      clearAuthToken()
    }).finally(() => {
      if (active) setLoading(false)
    })
    const unauthorized = () => setUser(null)
    window.addEventListener('helpora:unauthorized', unauthorized)
    return () => {
      active = false
      window.removeEventListener('helpora:unauthorized', unauthorized)
    }
  }, [])

  const authenticate = async (mode, values, rememberMe = true) => {
    const result = await api(`/auth/${mode}`, { method: 'POST', body: jsonBody(values) })
    storeAuthToken(result.token, rememberMe)
    setUser(result.user)
    return result
  }
  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch (error) {
      console.error('Server logout tracking failed', error)
    } finally {
      clearAuthToken()
      setUser(null)
    }
  }
  const value = useMemo(() => ({ user, loading, authenticate, logout }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}
