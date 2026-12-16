#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { loginWithBrowser } from './login.js'
import { clearSession, loadSession } from './session.js'
import { registerTools } from './tools.js'

const VERSION = '0.1.0'

async function cli(command: string): Promise<void> {
  if (command === 'login') {
    console.log('Đang mở Chrome, hãy đăng nhập tài khoản Base của bạn...')
    const s = await loginWithBrowser()
    console.log(`Đã đăng nhập: ${s.name} (@${s.username})`)
  } else if (command === 'logout') {
    await clearSession(process.argv.includes('--forget-browser'))
    console.log('Đã đăng xuất.')
  } else if (command === 'whoami') {
    const s = await loadSession()
    console.log(
      s
        ? `${s.name} (@${s.username}), đăng nhập lúc ${s.savedAt}`
        : 'Chưa đăng nhập.'
    )
  } else {
    console.log(
      'Dùng: base-wework-mcp [login | logout [--forget-browser] | whoami]\nKhông có tham số: chạy MCP server qua stdio.'
    )
  }
}

async function serve(): Promise<void> {
  const server = new McpServer({ name: 'base-wework', version: VERSION })
  registerTools(server)
  await server.connect(new StdioServerTransport())
}

const command = process.argv[2]
;(command ? cli(command) : serve()).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
