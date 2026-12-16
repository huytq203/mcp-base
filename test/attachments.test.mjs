import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadAttachments } from '../dist/attachments.js'
import { toMultipart } from '../dist/client.js'

const session = { code: 'c', sessionid: 's', otp: 'o' }

async function tempFiles(names) {
  const dir = await mkdtemp(join(tmpdir(), 'bw-att-'))
  return Promise.all(
    names.map(async (name) => {
      const path = join(dir, name)
      await writeFile(path, `nội dung ${name}`)
      return path
    })
  )
}

test('loadAttachments đọc tệp, giữ tên gốc và thứ tự', async () => {
  const paths = await tempFiles(['a.txt', 'ảnh.png'])
  const files = await loadAttachments(paths)
  assert.deepEqual(
    files.map((f) => f.filename),
    ['a.txt', 'ảnh.png']
  )
  assert.equal(files[0].data.toString(), 'nội dung a.txt')
})

test('loadAttachments chặn quá số tệp, tệp quá lớn, tệp không có, thư mục', async () => {
  const paths = await tempFiles(['1', '2', '3'])
  await assert.rejects(loadAttachments(paths, { maxFiles: 2 }))
  await assert.rejects(loadAttachments(paths.slice(0, 1), { maxBytes: 3 }))
  await assert.rejects(loadAttachments([paths[0] + '.khong-co']))
  await assert.rejects(loadAttachments([tmpdir()]))
  await assert.rejects(loadAttachments(['tuong-doi.txt']))
})

test('toMultipart đặt tệp vào file-0.. kèm dnd và khoá phiên', async () => {
  const form = toMultipart(session, { hid: 'h', skip: undefined, ok: true }, [
    { filename: 'a.txt', data: Buffer.from('a') },
    { filename: 'b.png', data: Buffer.from('b') }
  ])
  assert.equal(form.get('hid'), 'h')
  assert.equal(form.get('ok'), '1')
  assert.equal(form.has('skip'), false)
  assert.equal(form.get('dnd'), '2')
  assert.equal(form.get('file-0').name, 'a.txt')
  assert.equal(form.get('file-1').name, 'b.png')
  assert.equal(form.get('__sessionid'), 's')
})
