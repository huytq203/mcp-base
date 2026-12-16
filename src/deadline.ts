export interface DeadlineParts {
  date: string
  time: string
}

const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * Nhận "dd/MM/yyyy", "dd/MM/yyyy HH:mm", "yyyy-MM-dd" hoặc "yyyy-MM-ddTHH:mm" (giờ Việt Nam)
 * và trả về đúng định dạng form Wework dùng: ngày "dd/MM/yyyy", giờ "HH:mm".
 * Thiếu giờ thì dùng `defaultTime` (thời hạn mặc định 23:59 như web).
 */
export function parseDeadline(
  input: string,
  defaultTime = '23:59'
): DeadlineParts {
  const s = input.trim()
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s)
  const fallback = defaultTime.split(':').map(Number) as [number, number]
  let d: number, m: number, y: number, hh: number, mm: number
  if (vn) {
    ;[d, m, y] = [Number(vn[1]), Number(vn[2]), Number(vn[3])]
    ;[hh, mm] = vn[4] ? [Number(vn[4]), Number(vn[5])] : fallback
  } else if (iso) {
    ;[y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    ;[hh, mm] = iso[4] ? [Number(iso[4]), Number(iso[5])] : fallback
  } else {
    throw new Error(
      `Thời hạn "${input}" không đúng định dạng. Dùng dd/MM/yyyy hoặc dd/MM/yyyy HH:mm.`
    )
  }
  const check = new Date(Date.UTC(y, m - 1, d))
  if (
    check.getUTCDate() !== d ||
    check.getUTCMonth() !== m - 1 ||
    hh > 23 ||
    mm > 59
  ) {
    throw new Error(`Thời hạn "${input}" không phải ngày giờ hợp lệ.`)
  }
  return { date: `${pad(d)}/${pad(m)}/${y}`, time: `${pad(hh)}:${pad(mm)}` }
}
