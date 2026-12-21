import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toFormContent } from '../dist/content.js'
import { parseDeadline } from '../dist/deadline.js'
import { formatTime, matchStatus, summarizeTask } from '../dist/format.js'

test('parseDeadline nhận dd/MM/yyyy, mặc định 23:59', () => {
  assert.deepEqual(parseDeadline('5/1/2027'), {
    date: '05/01/2027',
    time: '23:59'
  })
  assert.deepEqual(parseDeadline('20/12/2026 17:30'), {
    date: '20/12/2026',
    time: '17:30'
  })
})

test('parseDeadline nhận ISO', () => {
  assert.deepEqual(parseDeadline('2026-12-20'), {
    date: '20/12/2026',
    time: '23:59'
  })
  assert.deepEqual(parseDeadline('2026-12-20T08:05'), {
    date: '20/12/2026',
    time: '08:05'
  })
})

test('parseDeadline từ chối ngày sai', () => {
  assert.throws(() => parseDeadline('31/02/2026'))
  assert.throws(() => parseDeadline('20/12/2026 24:00'))
  assert.throws(() => parseDeadline('mai'))
})

test('toFormContent không bọc đôi <p> khi gửi lại mô tả', () => {
  assert.equal(toFormContent('<p>a</p><p>b</p>'), 'a<br>b')
  assert.equal(toFormContent('Dòng 1\nDòng 2'), 'Dòng 1<br>Dòng 2')
  assert.equal(toFormContent('<p></p>'), '')
  assert.equal(
    toFormContent('<p><b>X</b></p><ol><li>y</li></ol>'),
    '<b>X</b><br><ol><li>y</li></ol>'
  )
})

test('formatTime theo giờ Việt Nam, 0 là không đặt', () => {
  assert.equal(formatTime(1797324332), '15/12/2026 15:45')
  assert.equal(formatTime('0'), null)
})

test('summarizeTask: trạng thái xong và nhóm chưa phân loại', () => {
  const t = summarizeTask({
    id: '1',
    name: 'x',
    status: '0',
    completed_time: 1797324332,
    tasklist_id: '0',
    has_deadline: '0',
    deadline: '123'
  })
  assert.equal(t.done, true)
  assert.equal(t.tasklist.name, 'Chưa phân loại')
  assert.equal(t.deadline, null)
})

test('summarizeTask: phân loại todo / review / done theo trường review', () => {
  assert.equal(
    summarizeTask({ id: '1', status: '0', review: '0' }).status,
    'todo'
  )
  assert.equal(
    summarizeTask({ id: '1', status: '0', review: '1' }).status,
    'review'
  )
  assert.equal(
    summarizeTask({ id: '1', status: '1', review: '1' }).status,
    'done'
  )
  assert.equal(
    summarizeTask({ id: '1', completed_time: 1797324332 }).status,
    'done'
  )
})

test('matchStatus: lọc theo danh sách, mặc định ẩn task xong', () => {
  assert.equal(matchStatus('review', ['todo'], false), false)
  assert.equal(matchStatus('todo', ['todo'], false), true)
  assert.equal(matchStatus('done', ['done'], false), true)
  assert.equal(matchStatus('done', undefined, false), false)
  assert.equal(matchStatus('done', undefined, true), true)
  assert.equal(matchStatus('review', [], false), true)
})
