import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { APP_HOME, BROWSER_PROFILE_DIR, WEWORK_ORIGIN } from './paths.js'
import { saveSession, type BaseSession } from './session.js'

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000

type Captured = Omit<BaseSession, 'savedAt'>

const CHROME_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
]

function findChrome(): string | undefined {
  const fromEnv = process.env.BASE_WEWORK_CHROME
  if (fromEnv) return fromEnv
  return CHROME_CANDIDATES.find((p) => existsSync(p))
}

/** Đọc các giá trị phiên mà web Wework tự gắn vào mọi request `/ajax/api/*`. */
async function readSession(page: Page): Promise<Captured | null> {
  if (!page.url().startsWith(WEWORK_ORIGIN)) return null
  return page
    .evaluate(() => {
      type Win = {
        Client?: {
          code?: string
          viewer?: { id?: string | number; username?: string; name?: string }
        }
        AP?: { ajax_data?: { __sessionid?: string; __otp?: string } }
      }
      const w = window as unknown as Win
      const code = w.Client?.code
      const data = w.AP?.ajax_data
      const viewer = w.Client?.viewer
      if (!code || !data?.__sessionid || !data.__otp || !viewer?.username)
        return null
      return {
        code,
        sessionid: data.__sessionid,
        otp: data.__otp,
        userId: String(viewer.id ?? ''),
        username: viewer.username,
        name: viewer.name ?? viewer.username
      }
    })
    .catch(() => null)
}

async function waitForLogin(
  context: BrowserContext,
  page: Page
): Promise<Captured> {
  const deadline = Date.now() + LOGIN_TIMEOUT_MS
  while (Date.now() < deadline) {
    for (const p of context.pages()) {
      const captured = await readSession(p)
      if (captured) return captured
    }
    // Sau khi đăng nhập ở account.base.vn, Base có thể đưa về trang chủ: kéo lại về Wework.
    if (
      !page.isClosed() &&
      /account\.base\.vn\/?(home|apps)?\/?$/.test(page.url())
    ) {
      await page.goto(`${WEWORK_ORIGIN}/mytasks`).catch(() => undefined)
    }
    if (context.pages().length === 0)
      throw new Error('Cửa sổ đăng nhập đã bị đóng trước khi đăng nhập xong.')
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(
    'Hết 5 phút mà chưa đăng nhập xong Base. Hãy chạy lại base_login.'
  )
}

/**
 * Mở cửa sổ Chrome riêng của MCP để người dùng tự đăng nhập Base (mật khẩu, 2FA, Google…).
 * MCP không bao giờ thấy mật khẩu: chỉ đọc giá trị phiên sau khi web Wework đã tải xong.
 */
export async function loginWithBrowser(): Promise<BaseSession> {
  const executablePath = findChrome()
  if (!executablePath) {
    throw new Error(
      'Không tìm thấy Google Chrome. Cài Chrome hoặc đặt biến BASE_WEWORK_CHROME trỏ tới file chạy của Chrome.'
    )
  }
  await mkdir(APP_HOME, { recursive: true, mode: 0o700 })
  const context = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, {
    executablePath,
    headless: false,
    viewport: null,
    args: ['--no-first-run', '--no-default-browser-check']
  })
  try {
    const page = context.pages()[0] ?? (await context.newPage())
    await page.goto(`${WEWORK_ORIGIN}/mytasks`).catch(() => undefined)
    const captured = await waitForLogin(context, page)
    const session: BaseSession = {
      ...captured,
      savedAt: new Date().toISOString()
    }
    await saveSession(session)
    return session
  } finally {
    await context.close().catch(() => undefined)
  }
}
