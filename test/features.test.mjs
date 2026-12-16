import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findChecklistOfItem } from '../dist/checklist.js'
import { toCommentText } from '../dist/content.js'
import { parseDeadline } from '../dist/deadline.js'
import {
  detailTask,
  dueBucket,
  summarizeChecklists,
  summarizeComment
} from '../dist/format.js'

const vn = (y, m, d, hh = 0, mm = 0) =>
  Math.floor(Date.UTC(y, m - 1, d, hh - 7, mm) / 1000)

test('parseDeadline dùng giờ mặc định truyền vào khi thiếu giờ', () => {
  assert.deepEqual(parseDeadline('17/12/2026', '08:00'), {
    date: '17/12/2026',
    time: '08:00'
  })
  assert.deepEqual(parseDeadline('17/12/2026 10:15', '08:00'), {
    date: '17/12/2026',
    time: '10:15'
  })
})

test('dueBucket xếp theo ngày lịch giờ Việt Nam', () => {
  const now = vn(2026, 12, 16, 23, 30)
  const at = (ts) => dueBucket({ has_deadline: '1', deadline: ts }, now)
  assert.equal(at(vn(2026, 12, 15, 23, 59)), 'overdue')
  assert.equal(at(vn(2026, 12, 16, 0, 5)), 'today')
  assert.equal(at(vn(2026, 12, 17, 0, 1)), 'tomorrow')
  assert.equal(at(vn(2026, 12, 23, 23, 59)), 'next_7_days')
  assert.equal(at(vn(2026, 12, 24, 0, 0)), 'later')
  assert.equal(dueBucket({ has_deadline: '0', deadline: '0' }, now), 'none')
  assert.equal(dueBucket({ deadline: 0 }, now), 'none')
})

test('summarizeComment giữ thông tin cần đọc, bỏ token', () => {
  const c = summarizeComment({
    id: '1',
    hid: 'h',
    token: 't',
    username: 'Huytq',
    since: '1797389143',
    content: 'xin chào',
    stats: { likes: 2 },
    attachments: [{ name: 'a.png' }],
    edits: [{ old: 'x' }]
  })
  assert.deepEqual(c, {
    id: '1',
    author: 'Huytq',
    time: '16/12/2026 09:45',
    content: 'xin chào',
    likes: 2,
    attachments: ['a.png'],
    edited: true
  })
})

test('summarizeChecklists đếm mục đã xong', () => {
  const lists = summarizeChecklists([
    {
      id: 'C1',
      name: 'Kiểm thử',
      items: [
        { id: 'I1', name: 'a', status: 1 },
        { id: 'I2', name: 'b', status: '0' }
      ]
    }
  ])
  assert.deepEqual(lists, [
    {
      id: 'C1',
      name: 'Kiểm thử',
      done: 1,
      total: 2,
      items: [
        { id: 'I1', name: 'a', done: true },
        { id: 'I2', name: 'b', done: false }
      ]
    }
  ])
  assert.deepEqual(summarizeChecklists(undefined), [])
})

test('detailTask trả kèm checklist', () => {
  const t = detailTask({
    id: '1',
    checklists: [{ id: 'C', name: 'x', items: [] }]
  })
  assert.equal(t.checklists.length, 1)
})

test('findChecklistOfItem tìm checklist chứa mục, báo lỗi khi không có', () => {
  const lists = [
    { id: 'A', items: [{ id: 'I1' }] },
    { id: 'B', items: [{ id: 'I2' }] }
  ]
  assert.equal(findChecklistOfItem(lists, 'I2').checklistId, 'B')
  assert.equal(findChecklistOfItem(lists, 'I1').item.id, 'I1')
  assert.throws(() => findChecklistOfItem(lists, 'X'))
})

test('toCommentText chặn thẻ HTML như web và đổi xuống dòng', () => {
  assert.equal(toCommentText('<b>a</b>'), '&lt;b&gt;a&lt;/b&gt;')
  assert.equal(toCommentText('  dòng 1\r\ndòng 2 '), 'dòng 1\ndòng 2')
})
