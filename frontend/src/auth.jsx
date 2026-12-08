import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, jsonBody } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('helpora_token')))

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('helpora_token')
    if (!token) return () => { active = false }
    api('/auth/me').then((result) => {
      if (active) setUser(result.user)
    }).catch(() => {
      localStorage.removeItem('helpora_token')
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

  const authenticate = async (mode, values) => {
    const result = await api(`/auth/${mode}`, { method: 'POST', body: jsonBody(values) })
    localStorage.setItem('helpora_token', result.token)
    setUser(result.user)
    return result
  }
  const logout = () => {
    localStorage.removeItem('helpora_token')
    setUser(null)
  }
  const value = useMemo(() => ({ user, loading, authenticate, logout }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}
