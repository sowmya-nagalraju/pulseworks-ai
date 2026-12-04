
const SESSION_TOKEN_KEY = 'pulseworks_session_token'

export function getSessionToken(): string | null {
  return sessionStorage.getItem(SESSION_TOKEN_KEY)
}

export function setSessionToken(token: string): void {
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

export function clearSessionToken(): void {
  sessionStorage.removeItem(SESSION_TOKEN_KEY)
}
