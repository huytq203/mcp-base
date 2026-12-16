import { readFile, stat } from 'node:fs/promises'
import { basename, isAbsolute } from 'node:path'

export interface Attachment {
  filename: string
  data: Buffer
}

/** Giới hạn của ô bình luận trên web Wework. */
export const MAX_FILES = 5
export const MAX_BYTES = 50 * 1024 * 1024

export async function loadAttachments(
  paths: string[],
  { maxFiles = MAX_FILES, maxBytes = MAX_BYTES } = {}
): Promise<Attachment[]> {
  if (paths.length > maxFiles)
    throw new Error(`Base cho đính tối đa ${maxFiles} tệp mỗi bình luận.`)
  const files: Attachment[] = []
  for (const path of paths) {
    if (!isAbsolute(path))
      throw new Error(`Cần đường dẫn tuyệt đối tới tệp: "${path}".`)
    const info = await stat(path).catch(() => null)
    if (!info?.isFile()) throw new Error(`Không tìm thấy tệp "${path}".`)
    if (info.size > maxBytes)
      throw new Error(
        `Tệp "${basename(path)}" vượt giới hạn ${Math.round(maxBytes / 1024 / 1024)} MB của Base.`
      )
    files.push({ filename: basename(path), data: await readFile(path) })
  }
  return files
}
