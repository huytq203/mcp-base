const HAS_TAG = /<[a-z][^>]*>/i

/**
 * Form tạo/sửa của Wework nhận mô tả dạng "dòng<br>dòng" rồi tự bọc mỗi dòng vào <p>.
 * Gửi lại nguyên HTML đã lưu sẽ bị bọc đôi (<p><p>…</p></p>), nên làm như web (`Task.ui.p2br`):
 * bỏ <p>, đổi </p> thành <br>. Văn bản thuần thì đổi xuống dòng thành <br>.
 */
export function toFormContent(input: string): string {
  const text = input.replace(/\r\n?/g, '\n')
  const withBreaks = HAS_TAG.test(text) ? text : text.replace(/\n/g, '<br>')
  return withBreaks
    .replace(/<p(\s[^>]*)?>/gi, '')
    .replace(/<\/p>/gi, '<br>')
    .replace(/(\s*<br\s*\/?>\s*)+$/i, '')
    .trim()
}

/** Bình luận Base là văn bản thuần: web đổi `<`, `>` thành entity trước khi gửi, làm y như vậy. */
export function toCommentText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .trim()
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
