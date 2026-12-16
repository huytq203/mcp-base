import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { APP_HOME, BROWSER_PROFILE_DIR, SESSION_FILE } from './paths.js'

export interface BaseSession {
  code: string
  sessionid: string
  otp: string
  userId: string
  username: string
  name: string
  savedAt: string
}

function isSession(value: unknown): value is BaseSession {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return ['code', 'sessionid', 'otp', 'username'].every(
    (k) => typeof v[k] === 'string' && v[k] !== ''
  )
}

export async function loadSession(): Promise<BaseSession | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(SESSION_FILE, 'utf8'))
    return isSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

export async function saveSession(session: BaseSession): Promise<void> {
  await mkdir(APP_HOME, { recursive: true, mode: 0o700 })
  await chmod(APP_HOME, 0o700)
  await writeFile(SESSION_FILE, JSON.stringify(session, null, 2), {
    mode: 0o600
  })
  await chmod(SESSION_FILE, 0o600)
}

/** Xoá phiên đã lưu; `forgetBrowser` xoá luôn cookie trong hồ sơ trình duyệt riêng của MCP. */
export async function clearSession(forgetBrowser: boolean): Promise<void> {
  await rm(SESSION_FILE, { force: true })
  if (forgetBrowser)
    await rm(BROWSER_PROFILE_DIR, { recursive: true, force: true })
}
