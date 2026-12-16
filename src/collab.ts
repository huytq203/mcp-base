import { loadAttachments } from './attachments.js'
import { basePost, NotLoggedInError } from './client.js'
import { findChecklistOfItem } from './checklist.js'
import { toCommentText, toFormContent } from './content.js'
import { loadSession } from './session.js'
import { getTask } from './wework.js'

type Raw = Record<string, unknown>

const asObj = (v: unknown): Raw =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {}
const asList = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(asObj) : [])

const MAX_COMMENT_PAGES = 20

/** Toàn bộ bình luận của task. Base trả theo trang, trang sau lấy từ ID nhỏ nhất đã có. */
export async function listComments(taskId: string): Promise<Raw[]> {
  const { task } = await getTask(taskId)
  const seen = new Map<string, Raw>()
  let position = 0
  for (let page = 0; page < MAX_COMMENT_PAGES; page++) {
    const res = await basePost('api/comment/load', {
      hid: task.hid as string,
      token: task.token as string,
      method: 'prev',
      position
    })
    const fresh = asList(res.comments).filter((c) => !seen.has(String(c.id)))
    if (!fresh.length) break
    for (const c of fresh) seen.set(String(c.id), c)
    position = Math.min(...fresh.map((c) => Number(c.id)))
  }
  return [...seen.values()].sort((a, b) => Number(a.since) - Number(b.since))
}

export async function addComment(
  taskId: string,
  text: string,
  attachmentPaths: string[] = []
): Promise<Raw> {
  const comment = toCommentText(text)
  if (!comment && !attachmentPaths.length)
    throw new Error('Bình luận cần có nội dung hoặc ít nhất một tệp đính kèm.')
  const files = await loadAttachments(attachmentPaths)
  const { task } = await getTask(taskId)
  const res = await basePost(
    'api/comment/post',
    {
      hid: task.hid as string,
      token: task.token as string,
      comment,
      content: comment
    },
    files
  )
  return asObj(res.comment)
}

async function findComment(taskId: string, commentId: string): Promise<Raw> {
  const comment = (await listComments(taskId)).find(
    (c) => String(c.id) === commentId
  )
  if (!comment)
    throw new Error(
      `Task ${taskId} không có bình luận ${commentId}. Xem lại bằng base_list_comments.`
    )
  return comment
}

export async function editComment(
  taskId: string,
  commentId: string,
  text: string
): Promise<Raw> {
  const comment = await findComment(taskId, commentId)
  const res = await basePost('api/comment/edit', {
    hid: comment.hid as string,
    token: comment.token as string,
    content: toCommentText(text)
  })
  return asObj(res.comment)
}

export async function deleteComment(
  taskId: string,
  commentId: string
): Promise<Raw> {
  const { task } = await getTask(taskId)
  const comment = await findComment(taskId, commentId)
  await basePost('api/comment/remove', {
    hid: comment.hid as string,
    token: comment.token as string,
    origin_hid: task.hid as string
  })
  return comment
}

export async function updateResult(
  taskId: string,
  content: string
): Promise<Raw> {
  const { task } = await getTask(taskId)
  await basePost('api/task/update.result', {
    id: taskId,
    hid: task.hid as string,
    token: task.token as string,
    content: toFormContent(content)
  })
  return (await getTask(taskId)).task
}

export async function addFollowers(
  taskId: string,
  usernames: string[]
): Promise<Raw> {
  const res = await basePost('api/task/add.multi.followers', {
    id: taskId,
    name: usernames.map((u) => `@${u.replace(/^@/, '')}`).join(' '),
    flag: 1
  })
  return asObj(res.task)
}

/** Người đang đăng nhập theo dõi hoặc bỏ theo dõi task. */
export async function setFollowing(
  taskId: string,
  follow: boolean
): Promise<Raw> {
  const session = await loadSession()
  if (!session?.userId) throw new NotLoggedInError()
  await basePost('api/task/action', {
    id: taskId,
    flag: follow ? 1 : 0,
    user_id: session.userId,
    action: 'follow'
  })
  return (await getTask(taskId)).task
}

/** Base chèn mục mới lên đầu checklist: thêm theo thứ tự ngược để giữ đúng thứ tự người dùng đưa. */
export async function addChecklistItems(
  taskId: string,
  checklistId: string,
  items: string[]
): Promise<Raw> {
  const { task } = await getTask(taskId)
  let latest = task
  for (const name of [...items].reverse()) {
    const res = await basePost('api/checklist/add', {
      id: taskId,
      token: task.token as string,
      checklist: checklistId,
      name,
      status: 0
    })
    latest = asObj(res.task)
  }
  return latest
}

export async function createChecklist(
  taskId: string,
  name: string,
  items: string[]
): Promise<{ checklistId: string; task: Raw }> {
  const { task } = await getTask(taskId)
  const before = new Set(asList(task.checklists).map((c) => String(c.id)))
  const res = await basePost('api/checklist/list.create', {
    id: taskId,
    checklist_name: name
  })
  const created = asList(asObj(res.task).checklists).find(
    (c) => !before.has(String(c.id))
  )
  if (!created) throw new Error('Base không trả về checklist vừa tạo.')
  const checklistId = String(created.id)
  const latest = items.length
    ? await addChecklistItems(taskId, checklistId, items)
    : asObj(res.task)
  return { checklistId, task: latest }
}

export async function setChecklistItemDone(
  taskId: string,
  itemId: string,
  done: boolean
): Promise<Raw> {
  const { task } = await getTask(taskId)
  const { checklistId, item } = findChecklistOfItem(task.checklists, itemId)
  if ((Number(item.status) === 1) === done) return task
  const res = await basePost('api/checklist/toggle', {
    id: taskId,
    checklist: checklistId,
    todo: itemId
  })
  return asObj(res.task)
}

export async function deleteChecklistItem(
  taskId: string,
  itemId: string
): Promise<Raw> {
  const { task } = await getTask(taskId)
  const { checklistId } = findChecklistOfItem(task.checklists, itemId)
  const res = await basePost('api/checklist/remove', {
    id: taskId,
    checklist: checklistId,
    todo: itemId
  })
  return asObj(res.task)
}

export async function deleteChecklist(
  taskId: string,
  checklistId: string
): Promise<Raw> {
  const res = await basePost('api/checklist/list.remove', {
    id: taskId,
    checklist: checklistId
  })
  return asObj(res.task)
}
