type Raw = Record<string, unknown>

const list = (v: unknown): Raw[] =>
  Array.isArray(v)
    ? v.filter((x): x is Raw => !!x && typeof x === 'object')
    : []

/** Base cần ID checklist chứa mục khi tick hoặc xoá mục, nên tra ngược từ ID mục. */
export function findChecklistOfItem(
  checklists: unknown,
  itemId: string
): { checklistId: string; item: Raw } {
  for (const checklist of list(checklists)) {
    const item = list(checklist.items).find((i) => String(i.id) === itemId)
    if (item) return { checklistId: String(checklist.id), item }
  }
  throw new Error(
    `Không tìm thấy mục checklist ${itemId} trong task. Xem lại ID bằng base_get_task.`
  )
}
