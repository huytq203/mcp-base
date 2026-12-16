import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { NotLoggedInError } from './client.js'
import { loginWithBrowser } from './login.js'
import { clearSession, loadSession } from './session.js'
import { ok, READ, safe } from './toolkit.js'
import * as wework from './wework.js'

export function registerAuthTools(server: McpServer): void {
  server.registerTool(
    'base_login',
    {
      title: 'Đăng nhập Base',
      description:
        'Mở cửa sổ Chrome để người dùng tự đăng nhập tài khoản Base của họ (hỗ trợ 2FA, Google). Chờ tối đa 5 phút. Mật khẩu không đi qua MCP.',
      inputSchema: {},
      annotations: { readOnlyHint: false, openWorldHint: true }
    },
    safe(async () => {
      const s = await loginWithBrowser()
      return ok(`Đã đăng nhập Base: ${s.name} (@${s.username}).`)
    })
  )

  server.registerTool(
    'base_logout',
    {
      title: 'Đăng xuất Base',
      description:
        'Xoá phiên Base đã lưu trên máy. forget_browser=true xoá luôn cookie để lần sau phải nhập lại tài khoản.',
      inputSchema: { forget_browser: z.boolean().default(false) },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false
      }
    },
    safe(async ({ forget_browser }) => {
      await clearSession(forget_browser)
      return ok('Đã đăng xuất Base trên máy này.')
    })
  )

  server.registerTool(
    'base_whoami',
    {
      title: 'Tài khoản đang đăng nhập',
      description: 'Cho biết MCP đang dùng tài khoản Base nào.',
      inputSchema: {},
      annotations: READ
    },
    safe(async () => {
      const s = await loadSession()
      if (!s) throw new NotLoggedInError('Chưa đăng nhập. Gọi base_login.')
      await wework.listProjects() // xác nhận phiên còn sống
      return ok({
        name: s.name,
        username: s.username,
        user_id: s.userId,
        logged_in_at: s.savedAt
      })
    })
  )
}
