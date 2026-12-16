import { homedir } from 'node:os'
import { join } from 'node:path'

/** Thư mục lưu phiên đăng nhập và hồ sơ trình duyệt của riêng người dùng này. */
export const APP_HOME =
  process.env.BASE_WEWORK_HOME ?? join(homedir(), '.config', 'base-wework-mcp')
export const SESSION_FILE = join(APP_HOME, 'session.json')
export const BROWSER_PROFILE_DIR = join(APP_HOME, 'browser-profile')

export const WEWORK_ORIGIN = 'https://wework.base.vn'
export const AJAX_URL = `${WEWORK_ORIGIN}/ajax`
