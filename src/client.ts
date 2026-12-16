import { AJAX_URL } from './paths.js'
import { loadSession, type BaseSession } from './session.js'

export class NotLoggedInError extends Error {
  constructor(
    message = 'Chưa đăng nhập Base hoặc phiên đã hết hạn. Hãy gọi tool base_login để đăng nhập lại.'
  ) {
    super(message)
    this.name = 'NotLoggedInError'
  }
}

export class BaseApiError extends Error {
  constructor(
    message: string,
    readonly endpoint: string
  ) {
    super(message)
    this.name = 'BaseApiError'
  }
}

export type ParamValue = string | number | boolean | null | undefined
export type Params = Record<string, ParamValue>

export type ApiResponse = Record<string, unknown> & {
  code?: unknown
  message?: unknown
  command?: unknown
}

const AUTH_MARKERS = ['LOGIN', 'FLAG.SYSTEM.REQUIRED.REFRESH', 'SESSION']

function isAuthFailure(res: ApiResponse): boolean {
  const text =
    `${String(res.command ?? '')} ${String(res.message ?? '')}`.toUpperCase()
  return AUTH_MARKERS.some((m) => text.includes(m))
}

function toBody(session: BaseSession, params: Params): URLSearchParams {
  const body = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue
    body.set(
      key,
      typeof value === 'boolean' ? (value ? '1' : '0') : String(value)
    )
  }
  body.set('__code', session.code)
  body.set('__sessionid', session.sessionid)
  body.set('__otp', session.otp)
  return body
}

/** Gọi API nội bộ của web Wework (`POST /ajax/<endpoint>`), xác thực bằng phiên của người dùng. */
export async function basePost(
  endpoint: string,
  params: Params = {}
): Promise<ApiResponse> {
  const session = await loadSession()
  if (!session) throw new NotLoggedInError()

  const res = await fetch(`${AJAX_URL}/${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
    },
    body: toBody(session, params),
    redirect: 'manual'
  })
  if (res.status >= 300 && res.status < 400) throw new NotLoggedInError()

  const text = await res.text()
  let json: ApiResponse
  try {
    json = JSON.parse(text) as ApiResponse
  } catch {
    // Phiên sai/hết hạn: Base trả chữ thuần "Invalid session" hoặc trang HTML đăng nhập.
    if (/invalid session|<html/i.test(text)) throw new NotLoggedInError()
    throw new BaseApiError(
      `Base trả về dữ liệu không đọc được (HTTP ${res.status}).`,
      endpoint
    )
  }

  if (String(json.code) === '1') return json
  if (isAuthFailure(json)) throw new NotLoggedInError()
  const raw = String(json.message ?? '').trim()
  // Base hay trả mã số trần (vd "1002" khi không có quyền hoặc không tìm thấy đối tượng).
  const message = !raw
    ? `Base từ chối yêu cầu (code ${String(json.code)}).`
    : /^\d+$/.test(raw)
      ? `Base từ chối yêu cầu (mã ${raw}): thường do không có quyền hoặc ID không tồn tại.`
      : raw
  throw new BaseApiError(message, endpoint)
}
