import { z } from 'zod'
import { BaseApiError, NotLoggedInError } from './client.js'

export type ToolResult = {
  content: { type: 'text'; text: string }[]
  isError?: boolean
}

export const ok = (data: unknown): ToolResult => ({
  content: [
    {
      type: 'text',
      text: typeof data === 'string' ? data : JSON.stringify(data, null, 2)
    }
  ]
})

/** Bọc handler: lỗi phiên và lỗi Base trả về dạng thông báo đọc được thay vì ném lỗi. */
export function safe<A>(
  fn: (args: A) => Promise<ToolResult>
): (args: A) => Promise<ToolResult> {
  return async (args) => {
    try {
      return await fn(args)
    } catch (err) {
      const message =
        err instanceof NotLoggedInError ||
        err instanceof BaseApiError ||
        err instanceof Error
          ? err.message
          : String(err)
      return {
        content: [{ type: 'text', text: `Lỗi: ${message}` }],
        isError: true
      }
    }
  }
}

export const taskId = z
  .string()
  .regex(/^\d+$/, 'ID task là dãy số, ví dụ 6625353')
  .describe('ID task (số trong ?task=... của link)')
export const projectId = z
  .string()
  .regex(/^\d+$/)
  .describe('ID dự án, lấy từ base_list_projects')
export const deadline = z
  .string()
  .describe(
    'Thời hạn giờ Việt Nam: "dd/MM/yyyy" (mặc định 23:59) hoặc "dd/MM/yyyy HH:mm"; cũng nhận "yyyy-MM-dd"'
  )
export const username = z
  .string()
  .regex(/^[\w.\-]+$/)
  .describe('Username Base của người thực hiện, ví dụ "huytq" (không có @)')

export const READ = { readOnlyHint: true, openWorldHint: true } as const
export const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: true
} as const
