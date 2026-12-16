import { setDefaultResultOrder } from 'node:dns'
import type { Attachment } from './attachments.js'
import { AJAX_URL } from './paths.js'
import { loadSession, type BaseSession } from './session.js'

// Base có bản ghi IPv6 nhưng nhiều mạng không đi được IPv6: fetch treo 10 giây rồi báo "fetch failed".
setDefaultResultOrder('ipv4first')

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

type SessionKeys = Pick<BaseSession, 'code' | 'sessionid' | 'otp'>

function fill<T extends URLSearchParams | FormData>(
  body: T,
  session: SessionKeys,
  params: Params
): T {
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

/** Form có tệp như web gửi: tệp ở `file-0`, `file-1`…, `dnd` là số tệp. */
export function toMultipart(
  session: SessionKeys,
  params: Params,
  files: Attachment[]
): FormData {
  const form = fill(new FormData(), session, params)
  files.forEach((f, i) =>
    form.set(`file-${i}`, new Blob([new Uint8Array(f.data)]), f.filename)
  )
  form.set('dnd', String(files.length))
  return form
}

/**
 * Gọi API nội bộ của web Wework (`POST /ajax/<endpoint>`), xác thực bằng phiên của người dùng.
 * Có `files` thì gửi multipart như form đính tệp của web.
 */
export async function basePost(
  endpoint: string,
  params: Params = {},
  files: Attachment[] = []
): Promise<ApiResponse> {
  const session = await loadSession()
  if (!session) throw new NotLoggedInError()

  const res = await fetch(`${AJAX_URL}/${endpoint}`, {
    method: 'POST',
    body: files.length
      ? toMultipart(session, params, files)
      : fill(new URLSearchParams(), session, params),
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
