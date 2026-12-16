import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { MAX_FILES } from './attachments.js'
import * as collab from './collab.js'
import {
  summarizeChecklists,
  summarizeComment,
  summarizeTask
} from './format.js'
import { ok, READ, safe, taskId, username, WRITE } from './toolkit.js'

const DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: true
} as const

const commentId = z
  .string()
  .regex(/^\d+$/)
  .describe('ID bình luận, lấy từ base_list_comments')
const itemNames = z
  .array(z.string().min(1).max(500))
  .describe('Tên các mục, giữ đúng thứ tự')

const followers = (task: Record<string, unknown>) =>
  (Array.isArray(task.followers) ? task.followers : []).map((f) =>
    String((f as { username?: unknown }).username ?? f)
  )

export function registerCollabTools(server: McpServer): void {
  server.registerTool(
    'base_list_comments',
    {
      title: 'Xem bình luận',
      description: 'Toàn bộ bình luận của một task, cũ trước mới sau.',
      inputSchema: { task_id: taskId },
      annotations: READ
    },
    safe(async ({ task_id }) => {
      const comments = (await collab.listComments(task_id)).map(
        summarizeComment
      )
      return ok({ count: comments.length, comments })
    })
  )

  server.registerTool(
    'base_add_comment',
    {
      title: 'Thêm bình luận',
      description:
        'Gửi bình luận vào task, có thể đính kèm tệp hoặc ảnh từ máy (ảnh hiện ngay trong bình luận). Người trong task sẽ nhận thông báo, nên chỉ gửi khi người dùng đã duyệt nội dung.',
      inputSchema: {
        task_id: taskId,
        content: z
          .string()
          .default('')
          .describe('Nội dung, văn bản thuần; được để trống khi có tệp'),
        attachments: z
          .array(z.string().min(1))
          .max(MAX_FILES)
          .default([])
          .describe(
            `Đường dẫn tuyệt đối tới tệp trên máy chạy MCP, tối đa ${MAX_FILES} tệp, mỗi tệp tối đa 50 MB`
          )
      },
      annotations: WRITE
    },
    safe(async ({ task_id, content, attachments }) =>
      ok({
        added: summarizeComment(
          await collab.addComment(task_id, content, attachments)
        )
      })
    )
  )

  server.registerTool(
    'base_edit_comment',
    {
      title: 'Sửa bình luận',
      description: 'Sửa nội dung một bình luận của chính mình.',
      inputSchema: {
        task_id: taskId,
        comment_id: commentId,
        content: z.string().min(1)
      },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, comment_id, content }) =>
      ok({
        updated: summarizeComment(
          await collab.editComment(task_id, comment_id, content)
        )
      })
    )
  )

  server.registerTool(
    'base_delete_comment',
    {
      title: 'Xoá bình luận',
      description:
        'Xoá hẳn một bình luận. Không hoàn tác được: hỏi người dùng xác nhận trước khi gọi.',
      inputSchema: { task_id: taskId, comment_id: commentId },
      annotations: DESTRUCTIVE
    },
    safe(async ({ task_id, comment_id }) => {
      const removed = await collab.deleteComment(task_id, comment_id)
      return ok({ deleted: summarizeComment(removed) })
    })
  )

  server.registerTool(
    'base_update_task_result',
    {
      title: 'Cập nhật kết quả công việc',
      description:
        'Ghi ô "Kết quả công việc" của task (ghi đè nội dung cũ). Không tự đánh dấu xong.',
      inputSchema: {
        task_id: taskId,
        content: z.string().describe('Kết quả, HTML hoặc văn bản')
      },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, content }) => {
      const task = await collab.updateResult(task_id, content)
      return ok({
        task: summarizeTask(task),
        result: String((task.result as { content?: unknown })?.content ?? '')
      })
    })
  )

  server.registerTool(
    'base_add_followers',
    {
      title: 'Thêm người theo dõi',
      description:
        'Thêm người theo dõi task theo username Base. Người được thêm sẽ nhận thông báo.',
      inputSchema: {
        task_id: taskId,
        usernames: z.array(username).min(1)
      },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, usernames }) =>
      ok({
        followers: followers(await collab.addFollowers(task_id, usernames))
      })
    )
  )

  server.registerTool(
    'base_follow_task',
    {
      title: 'Theo dõi task',
      description:
        'Người đang đăng nhập theo dõi (follow=true) hoặc bỏ theo dõi (follow=false) task.',
      inputSchema: { task_id: taskId, follow: z.boolean() },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, follow }) =>
      ok({ followers: followers(await collab.setFollowing(task_id, follow)) })
    )
  )

  server.registerTool(
    'base_add_checklist',
    {
      title: 'Tạo checklist',
      description:
        'Tạo checklist mới trong task, có thể kèm luôn các mục cần làm.',
      inputSchema: {
        task_id: taskId,
        name: z.string().min(1).max(200),
        items: itemNames.default([])
      },
      annotations: WRITE
    },
    safe(async ({ task_id, name, items }) => {
      const { checklistId, task } = await collab.createChecklist(
        task_id,
        name,
        items
      )
      return ok({
        checklist_id: checklistId,
        checklists: summarizeChecklists(task.checklists)
      })
    })
  )

  server.registerTool(
    'base_add_checklist_items',
    {
      title: 'Thêm mục checklist',
      description:
        'Thêm mục vào một checklist có sẵn của task. Như web, các mục mới nằm trên cùng checklist.',
      inputSchema: {
        task_id: taskId,
        checklist_id: z
          .string()
          .min(1)
          .describe('ID checklist, lấy từ base_get_task'),
        items: itemNames.min(1)
      },
      annotations: WRITE
    },
    safe(async ({ task_id, checklist_id, items }) =>
      ok({
        checklists: summarizeChecklists(
          (await collab.addChecklistItems(task_id, checklist_id, items))
            .checklists
        )
      })
    )
  )

  server.registerTool(
    'base_set_checklist_item',
    {
      title: 'Tick mục checklist',
      description: 'Đánh dấu một mục checklist đã xong (done=true) hoặc chưa.',
      inputSchema: {
        task_id: taskId,
        item_id: z
          .string()
          .min(1)
          .describe('ID mục checklist, lấy từ base_get_task'),
        done: z.boolean()
      },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, item_id, done }) =>
      ok({
        checklists: summarizeChecklists(
          (await collab.setChecklistItemDone(task_id, item_id, done)).checklists
        )
      })
    )
  )

  server.registerTool(
    'base_delete_checklist',
    {
      title: 'Xoá checklist hoặc mục checklist',
      description:
        'Truyền item_id để xoá một mục, hoặc checklist_id để xoá cả checklist. Không hoàn tác được: hỏi người dùng xác nhận trước khi gọi.',
      inputSchema: {
        task_id: taskId,
        item_id: z.string().min(1).optional(),
        checklist_id: z.string().min(1).optional()
      },
      annotations: DESTRUCTIVE
    },
    safe(async ({ task_id, item_id, checklist_id }) => {
      if (!item_id === !checklist_id)
        throw new Error('Truyền đúng một trong hai: item_id hoặc checklist_id.')
      const task = item_id
        ? await collab.deleteChecklistItem(task_id, item_id)
        : await collab.deleteChecklist(task_id, checklist_id as string)
      return ok({ checklists: summarizeChecklists(task.checklists) })
    })
  )
}
