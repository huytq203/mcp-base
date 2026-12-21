import { WEWORK_ORIGIN } from './paths.js'

type Raw = Record<string, unknown>

const TZ = 'Asia/Ho_Chi_Minh'

const str = (v: unknown): string =>
  v === null || v === undefined ? '' : String(v)
const num = (v: unknown): number => Number.parseInt(str(v), 10) || 0
const obj = (v: unknown): Raw =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {}
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Unix giây → chuỗi giờ Việt Nam "dd/MM/yyyy HH:mm"; 0 nghĩa là không đặt. */
export function formatTime(unix: unknown): string | null {
  const s = num(unix)
  if (!s) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(s * 1000))
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`
}

export function taskUrl(id: unknown): string {
  return `${WEWORK_ORIGIN}/mytasks?task=${str(id)}`
}

export type TaskStatus = 'todo' | 'review' | 'done'

/** Base đánh dấu task "Chờ đánh giá" bằng review = 1, độc lập với status. */
function taskStatus(raw: Raw): TaskStatus {
  if (num(raw.completed_time) > 0 || str(raw.status) === '1') return 'done'
  return str(raw.review) === '1' ? 'review' : 'todo'
}

/** Có lọc status thì theo đúng danh sách; không lọc thì ẩn task xong trừ khi include_done. */
export function matchStatus(
  status: TaskStatus,
  wanted: TaskStatus[] | undefined,
  includeDone: boolean
): boolean {
  if (wanted?.length) return wanted.includes(status)
  return includeDone || status !== 'done'
}

/** Bản tóm tắt gọn của một task để trả cho model (bỏ token, hid, acl…). */
export function summarizeTask(raw: Raw) {
  const ns = obj(raw.ns)
  const tasklist = obj(raw.tasklist)
  const status = taskStatus(raw)
  return {
    id: str(raw.id),
    name: str(raw.name),
    type: str(raw.metatype) || 'task',
    done: status === 'done',
    status,
    project: { id: str(raw.project_id || ns.id), name: str(ns.name) },
    tasklist: {
      id: str(raw.tasklist_id || tasklist.id),
      name:
        str(tasklist.name) ||
        (num(raw.tasklist_id || tasklist.id) ? '' : 'Chưa phân loại')
    },
    parent_id: num(raw.parent_id) ? str(raw.parent_id) : null,
    assignee: str(raw.username) || null,
    creator: str(raw.creator_username) || null,
    deadline: formatTime(raw.has_deadline === '0' ? 0 : raw.deadline),
    start_time: formatTime(raw.start_time),
    completed_time: formatTime(raw.completed_time),
    urgent: str(raw.urgent) === '1',
    important: str(raw.important) === '1',
    last_update: formatTime(raw.last_update),
    url: taskUrl(raw.id)
  }
}

export type DueBucket =
  'overdue' | 'today' | 'tomorrow' | 'next_7_days' | 'later' | 'none'

const DAY = 86400
const VN_OFFSET = 7 * 3600
const vnDay = (unix: number): number => Math.floor((unix + VN_OFFSET) / DAY)

/** Nhóm thời hạn giống trang "Việc của tôi": so theo ngày lịch giờ Việt Nam. */
export function dueBucket(raw: Raw, nowUnix: number): DueBucket {
  const deadline = str(raw.has_deadline) === '0' ? 0 : num(raw.deadline)
  if (!deadline) return 'none'
  const diff = vnDay(deadline) - vnDay(nowUnix)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return diff <= 7 ? 'next_7_days' : 'later'
}

export function summarizeChecklists(raw: unknown) {
  return arr(raw).map((c) => {
    const checklist = obj(c)
    const items = arr(checklist.items).map((i) => ({
      id: str(obj(i).id),
      name: str(obj(i).name),
      done: num(obj(i).status) === 1
    }))
    return {
      id: str(checklist.id),
      name: str(checklist.name),
      done: items.filter((i) => i.done).length,
      total: items.length,
      items
    }
  })
}

export function summarizeComment(raw: Raw) {
  return {
    id: str(raw.id),
    author: str(raw.username),
    time: formatTime(raw.since),
    content: str(raw.content),
    likes: num(obj(raw.stats).likes),
    attachments: arr(raw.attachments)
      .map((a) => str(obj(a).name))
      .filter(Boolean),
    edited: arr(raw.edits).length > 0
  }
}

/** Chi tiết task: thêm mô tả, kết quả, người theo dõi, checklist, subtask. */
export function detailTask(raw: Raw) {
  const result = obj(raw.result)
  return {
    ...summarizeTask(raw),
    content: str(raw.content),
    result: str(result.content || raw.result_content),
    followers: arr(raw.followers)
      .map((f) => (typeof f === 'object' ? str(obj(f).username) : str(f)))
      .filter(Boolean),
    checklists: summarizeChecklists(raw.checklists),
    // Subtask trong cached_subtasks thiếu thông tin dự án: lấy theo task cha.
    subtasks: arr(raw.cached_subtasks).map((s) => ({
      ...summarizeTask(obj(s)),
      project: summarizeTask(raw).project
    })),
    comments: num(obj(raw.stats).comments)
  }
}

export function summarizeProject(raw: Raw) {
  const stats = obj(raw.stats)
  return {
    id: str(raw.id),
    name: str(raw.name),
    status: str(raw.status) === '0' ? 'active' : 'closed',
    tasks: {
      total: num(stats.total),
      active: num(stats.active),
      complete: num(stats.complete)
    },
    tasklists: arr(raw.cached_tasklists).map((t) => ({
      id: str(obj(t).id),
      name: str(obj(t).name)
    })),
    url: `${WEWORK_ORIGIN}/project/${str(raw.path || raw.id)}`
  }
}
