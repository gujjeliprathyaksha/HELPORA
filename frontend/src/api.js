export const API_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? '/api' : 'http://localhost:5000/api')
const TOKEN_KEY = 'helpora_token'

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)
}

export function storeAuthToken(token, rememberMe) {
  clearAuthToken()
  const storage = rememberMe ? localStorage : sessionStorage
  storage.setItem(TOKEN_KEY, token)
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(TOKEN_KEY)
}

export async function api(path, options = {}) {
  const token = getAuthToken()
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot connect to Students Portfolio API at ${API_URL}. Check the backend server and browser network settings.`)
    }
    throw error
  }
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && token) {
      clearAuthToken()
      window.dispatchEvent(new Event('helpora:unauthorized'))
    }
    throw new Error(payload.message || `Request failed (${response.status})`)
  }
  return payload
}

export const jsonBody = (data) => JSON.stringify(data)

export async function downloadApiFile(path, suggestedName) {
  const token = getAuthToken()
  const response = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) {
    if (response.status === 401 && token) {
      clearAuthToken()
      window.dispatchEvent(new Event('helpora:unauthorized'))
    }
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.message || `Request failed (${response.status})`)
  }
  const objectUrl = URL.createObjectURL(await response.blob())
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = suggestedName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectUrl)
}
