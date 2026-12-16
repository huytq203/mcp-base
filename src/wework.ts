import {
  basePost,
  BaseApiError,
  type ApiResponse,
  type Params
} from './client.js'
import { toFormContent } from './content.js'
import { parseDeadline } from './deadline.js'

type Raw = Record<string, unknown>

const asObj = (v: unknown): Raw =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {}
const asList = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(asObj) : [])

function need(res: ApiResponse, key: string, endpoint: string): Raw {
  const value = asObj(res[key])
  if (!Object.keys(value).length)
    throw new BaseApiError(`Base không trả về "${key}".`, endpoint)
  return value
}

export async function listProjects(): Promise<Raw[]> {
  const res = await basePost('api/project/list')
  return asList(res.projects)
}

export async function getProject(id: string): Promise<Raw> {
  return need(
    await basePost('api/project/get', { id }),
    'project',
    'api/project/get'
  )
}

export async function getTask(
  id: string
): Promise<{ task: Raw; project: Raw }> {
  const res = await basePost('api/task/get', { id })
  return {
    task: need(res, 'task', 'api/task/get'),
    project: asObj(res.project)
  }
}

export type MyTaskRole = 'assignee' | 'creator' | 'follower'

/** Task trong "Việc của tôi" theo vai trò, sắp xếp mới cập nhật trước. */
export async function listMyTasks(role: MyTaskRole): Promise<Raw[]> {
  const res = await basePost('api/mytasks/get.data', {
    id: 1,
    role,
    order: 'last_update'
  })
  return asList(res.tasks)
}

/** Một trang task của dự án (Base trả tối đa 1000 task/trang). */
export async function listProjectTasks(
  projectId: string,
  page: number
): Promise<{ tasks: Raw[]; total: number; hasMore: boolean }> {
  const res = await basePost('api/project/get.partial', {
    project_id: projectId,
    page,
    process_id: 1,
    subtask_display: 1
  })
  return {
    tasks: asList(res.tasks),
    total: Number(res.total_tasks ?? 0),
    hasMore: String(res.is_remaining) === 'true'
  }
}

export interface CreateTaskInput {
  projectId: string
  name: string
  content?: string
  tasklistId?: string
  parentId?: string
  assignee?: string
  deadline?: string
  urgent?: boolean
  important?: boolean
}

export async function createTask(input: CreateTaskInput): Promise<Raw> {
  const project = await getProject(input.projectId)
  const params: Params = {
    id: project.id as string,
    hid: project.hid as string,
    token: project.token as string,
    input_type: 'form',
    name: input.name,
    content: toFormContent(input.content ?? ''),
    tasklist_id: input.tasklistId ?? 0,
    parent_id: input.parentId,
    assign: input.assignee,
    urgent: input.urgent,
    important: input.important
  }
  if (input.deadline) {
    const { date, time } = parseDeadline(input.deadline)
    Object.assign(params, {
      has_deadline: 1,
      deadline: date,
      'deadline-date': date,
      'deadline-time': time
    })
  }
  return need(await basePost('api/task/add', params), 'task', 'api/task/add')
}

export interface UpdateTaskInput {
  name?: string
  content?: string
  tasklistId?: string
  assignee?: string
  urgent?: boolean
  important?: boolean
  deadline?: string | null
  startTime?: string | null
}

/**
 * Sửa task. Form sửa của Base ghi đè mọi trường nó nhận, nên luôn đọc task hiện tại
 * rồi gửi lại đủ tên, mô tả, người thực hiện, nhóm việc để không làm mất dữ liệu.
 */
export async function updateTask(
  id: string,
  patch: UpdateTaskInput
): Promise<Raw> {
  const { task } = await getTask(id)
  let updated = task
  const formChanged = [
    'name',
    'content',
    'tasklistId',
    'assignee',
    'urgent'
  ].some((k) => patch[k as keyof UpdateTaskInput] !== undefined)
  if (formChanged) {
    const res = await basePost('api/task/edit', {
      hid: task.hid as string,
      token: task.token as string,
      name: patch.name ?? (task.name as string),
      content: toFormContent(patch.content ?? String(task.content ?? '')),
      assign: patch.assignee ?? (task.username as string),
      tasklist_id: patch.tasklistId ?? (task.tasklist_id as string),
      urgent: patch.urgent ?? String(task.urgent) === '1'
    })
    updated = asObj(res.task)
  }
  if (patch.deadline === null) {
    await basePost('api/task/fix', { id, key: 'deadline.remove', value: 1 })
  } else if (patch.deadline !== undefined) {
    const { date, time } = parseDeadline(patch.deadline)
    await basePost('api/task/fix', {
      id,
      key: 'deadline',
      value: date,
      'deadline-date': date,
      'deadline-time': time
    })
  }
  if (patch.important !== undefined) {
    await basePost('api/task/fix', {
      id,
      key: 'important',
      value: patch.important ? 1 : 0
    })
  }
  if (patch.startTime === null) {
    await basePost('api/task/fix', { id, key: 'starttime.remove' })
  } else if (patch.startTime !== undefined) {
    const { date, time } = parseDeadline(patch.startTime, '08:00')
    await basePost('api/task/fix', {
      id,
      key: 'starttime',
      value: date,
      'starttime-date': date,
      'starttime-time': time
    })
  }
  const fixed = ['deadline', 'important', 'startTime'].some(
    (k) => patch[k as keyof UpdateTaskInput] !== undefined
  )
  if (fixed || !Object.keys(updated).length) updated = (await getTask(id)).task
  return updated
}

export async function setTaskDone(id: string, done: boolean): Promise<Raw> {
  await basePost('api/task/check', { id, action: done ? 'check' : 'uncheck' })
  return (await getTask(id)).task
}

export async function deleteTask(id: string): Promise<void> {
  await basePost('api/task/remove', { id })
}
