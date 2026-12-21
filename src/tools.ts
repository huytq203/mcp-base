import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  detailTask,
  dueBucket,
  matchStatus,
  summarizeProject,
  summarizeTask
} from './format.js'
import {
  deadline,
  ok,
  projectId,
  READ,
  safe,
  taskId,
  username,
  WRITE
} from './toolkit.js'
import { registerAuthTools } from './tools-auth.js'
import { registerCollabTools } from './tools-collab.js'
import * as wework from './wework.js'

export function registerTools(server: McpServer): void {
  registerAuthTools(server)
  registerCollabTools(server)

  server.registerTool(
    'base_list_projects',
    {
      title: 'Danh sách dự án',
      description:
        'Liệt kê dự án Wework người dùng tham gia, kèm ID và các nhóm công việc (tasklist).',
      inputSchema: {},
      annotations: READ
    },
    safe(async () => ok((await wework.listProjects()).map(summarizeProject)))
  )

  server.registerTool(
    'base_list_my_tasks',
    {
      title: 'Việc của tôi',
      description:
        'Task của người đang đăng nhập theo vai trò, mới cập nhật trước.',
      inputSchema: {
        role: z
          .enum(['assignee', 'creator', 'follower'])
          .default('assignee')
          .describe(
            'assignee: được giao; creator: mình tạo; follower: đang theo dõi'
          ),
        due: z
          .array(
            z.enum([
              'overdue',
              'today',
              'tomorrow',
              'next_7_days',
              'later',
              'none'
            ])
          )
          .optional()
          .describe(
            'Lọc theo nhóm thời hạn như web: overdue (trước hôm nay), today, tomorrow, next_7_days, later, none (không thời hạn)'
          ),
        status: z
          .array(z.enum(['todo', 'review', 'done']))
          .optional()
          .describe(
            'Lọc theo trạng thái: todo (cần làm/đang làm), review (chờ đánh giá), done (đã xong). Có done thì không cần include_done.'
          ),
        include_done: z.boolean().default(false),
        limit: z.number().int().min(1).max(200).default(50)
      },
      annotations: READ
    },
    safe(async ({ role, due, status, include_done, limit }) => {
      const now = Math.floor(Date.now() / 1000)
      const tasks = (await wework.listMyTasks(role))
        .map((raw) => ({ ...summarizeTask(raw), due: dueBucket(raw, now) }))
        .filter((t) => matchStatus(t.status, status, include_done))
        .filter((t) => !due?.length || due.includes(t.due))
      return ok({ count: tasks.length, tasks: tasks.slice(0, limit) })
    })
  )

  server.registerTool(
    'base_list_project_tasks',
    {
      title: 'Task của dự án',
      description:
        'Liệt kê task trong một dự án, lọc theo nhóm công việc, người thực hiện, từ khoá, trạng thái.',
      inputSchema: {
        project_id: projectId,
        tasklist_id: z
          .string()
          .optional()
          .describe('Chỉ lấy task trong nhóm công việc này'),
        assignee: username.optional(),
        keyword: z
          .string()
          .optional()
          .describe('Lọc theo tên task (không phân biệt hoa thường)'),
        status: z
          .array(z.enum(['todo', 'review', 'done']))
          .optional()
          .describe(
            'Lọc theo trạng thái: todo (cần làm/đang làm), review (chờ đánh giá), done (đã xong). Có done thì không cần include_done.'
          ),
        include_done: z.boolean().default(false),
        page: z
          .number()
          .int()
          .min(0)
          .default(0)
          .describe('Trang dữ liệu Base (1000 task/trang)'),
        limit: z.number().int().min(1).max(500).default(100)
      },
      annotations: READ
    },
    safe(async (a) => {
      const { tasks, total, hasMore } = await wework.listProjectTasks(
        a.project_id,
        a.page
      )
      const kw = a.keyword?.toLowerCase()
      const filtered = tasks
        .map(summarizeTask)
        .filter((t) => matchStatus(t.status, a.status, a.include_done))
        .filter((t) => !a.tasklist_id || t.tasklist.id === a.tasklist_id)
        .filter(
          (t) =>
            !a.assignee ||
            t.assignee?.toLowerCase() === a.assignee.toLowerCase()
        )
        .filter((t) => !kw || t.name.toLowerCase().includes(kw))
      return ok({
        total_in_project: total,
        has_more_pages: hasMore,
        matched: filtered.length,
        tasks: filtered.slice(0, a.limit)
      })
    })
  )

  server.registerTool(
    'base_get_task',
    {
      title: 'Xem chi tiết task',
      description:
        'Chi tiết một task: mô tả, kết quả, người thực hiện, thời hạn, subtask.',
      inputSchema: { task_id: taskId },
      annotations: READ
    },
    safe(async ({ task_id }) =>
      ok(detailTask((await wework.getTask(task_id)).task))
    )
  )

  server.registerTool(
    'base_create_task',
    {
      title: 'Tạo task',
      description:
        'Tạo task mới trong dự án (hoặc subtask nếu có parent_task_id).',
      inputSchema: {
        project_id: projectId,
        name: z.string().min(1).max(500),
        content: z
          .string()
          .optional()
          .describe('Mô tả công việc (HTML hoặc văn bản)'),
        tasklist_id: z
          .string()
          .optional()
          .describe('Nhóm công việc, lấy từ base_list_projects'),
        parent_task_id: z
          .string()
          .optional()
          .describe('Tạo thành subtask của task này'),
        assignee: username.optional(),
        deadline: deadline.optional(),
        urgent: z.boolean().optional(),
        important: z.boolean().optional()
      },
      annotations: WRITE
    },
    safe(async (a) => {
      const task = await wework.createTask({
        projectId: a.project_id,
        name: a.name,
        content: a.content,
        tasklistId: a.tasklist_id,
        parentId: a.parent_task_id,
        assignee: a.assignee,
        deadline: a.deadline,
        urgent: a.urgent,
        important: a.important
      })
      return ok({ created: summarizeTask(task) })
    })
  )

  server.registerTool(
    'base_update_task',
    {
      title: 'Sửa task',
      description:
        'Sửa tên, mô tả, người thực hiện, nhóm công việc, khẩn cấp, quan trọng, thời gian bắt đầu hoặc thời hạn. Trường không truyền giữ nguyên.',
      inputSchema: {
        task_id: taskId,
        name: z.string().min(1).max(500).optional(),
        content: z.string().optional(),
        tasklist_id: z.string().optional(),
        assignee: username.optional(),
        urgent: z.boolean().optional(),
        important: z.boolean().optional(),
        start_time: z
          .string()
          .nullable()
          .optional()
          .describe(
            'Thời gian bắt đầu giờ Việt Nam "dd/MM/yyyy" (mặc định 08:00) hoặc "dd/MM/yyyy HH:mm"; null để xoá'
          ),
        deadline: deadline
          .nullable()
          .optional()
          .describe('Thời hạn mới; null để xoá thời hạn')
      },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async (a) => {
      const task = await wework.updateTask(a.task_id, {
        name: a.name,
        content: a.content,
        tasklistId: a.tasklist_id,
        assignee: a.assignee,
        urgent: a.urgent,
        important: a.important,
        startTime: a.start_time,
        deadline: a.deadline
      })
      return ok({ updated: summarizeTask(task) })
    })
  )

  server.registerTool(
    'base_set_task_status',
    {
      title: 'Đánh dấu hoàn thành',
      description:
        'Đánh dấu task đã xong (done=true) hoặc mở lại (done=false).',
      inputSchema: { task_id: taskId, done: z.boolean() },
      annotations: { ...WRITE, idempotentHint: true }
    },
    safe(async ({ task_id, done }) =>
      ok({ updated: summarizeTask(await wework.setTaskDone(task_id, done)) })
    )
  )

  server.registerTool(
    'base_delete_task',
    {
      title: 'Xoá task',
      description:
        'Xoá hẳn một task trên Base. Không hoàn tác được: hỏi người dùng xác nhận trước khi gọi.',
      inputSchema: { task_id: taskId },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true
      }
    },
    safe(async ({ task_id }) => {
      const { task } = await wework.getTask(task_id)
      await wework.deleteTask(task_id)
      return ok(`Đã xoá task ${task_id}: ${String(task.name)}`)
    })
  )
}
