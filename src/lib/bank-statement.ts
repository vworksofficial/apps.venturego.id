/**
 * Membaca mutasi rekening yang ditempel atau diunggah (CSV, salinan Excel, atau teks PDF).
 * Di mutasi bank, "Debet" berarti uang keluar dan "Kredit" uang masuk, kebalikan dari
 * istilah di buku PT VKB. Karena itu hasilnya memakai `moneyIn` dan `moneyOut`.
 */
export type BankStatementRow = {
  date: string
  description: string
  moneyIn: number
  moneyOut: number
  balance: number | null
}

export type BankStatement = {
  rows: BankStatementRow[]
  /** Baris yang tampak seperti transaksi tetapi tidak terbaca. */
  skipped: string[]
  /** Saldo sebelum transaksi pertama, bila kolom saldo ada. */
  opening: number | null
  closing: number | null
  /** Jumlah baris yang saldonya tidak nyambung dengan baris sebelumnya. */
  breaks: number
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des']
const MONTH_ALIAS: Record<string, string> = {
  may: 'mei',
  aug: 'agu',
  ags: 'agu',
  oct: 'okt',
  dec: 'des',
}

const round = (value: number) => Math.round(value * 100) / 100

export function parseBankAmount(raw: string): number | null {
  const text = raw.replace(/rp\.?|idr|\s/gi, '')
  if (!text || text === '-') return 0
  const match = text.match(/^(\(|[-+])?([\d.,]+)\)?$/)
  if (!match || !/\d/.test(match[2])) return null
  const decimal = match[2].match(/^(.*)[.,](\d{1,2})$/)
  const whole = (decimal ? decimal[1] : match[2]).replace(/[.,]/g, '')
  const value = Number(`${whole || '0'}.${decimal?.[2] ?? '0'}`)
  if (!Number.isFinite(value)) return null
  return round(match[1] === '(' || match[1] === '-' ? -value : value)
}

const toIso = (year: number, month: number, day: number): string => {
  const full = year < 100 ? 2000 + year : year
  const date = new Date(Date.UTC(full, month - 1, day))
  const valid =
    date.getUTCFullYear() === full && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return valid ? date.toISOString().slice(0, 10) : ''
}

export function parseBankDate(raw: string, monthFirst = false): string {
  const text = raw.trim()
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)
  if (match) return toIso(Number(match[1]), Number(match[2]), Number(match[3]))
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/)
  if (match) {
    const [first, second] = [Number(match[1]), Number(match[2])]
    return monthFirst
      ? toIso(Number(match[3]), first, second)
      : toIso(Number(match[3]), second, first)
  }
  match = text.match(/^(\d{1,2})[-\s]([a-z]{3})[a-z]*[-\s,]+(\d{4}|\d{2})(?!\d)/i)
  if (match) {
    const key = match[2].toLowerCase()
    const month = MONTHS.indexOf(MONTH_ALIAS[key] ?? key)
    if (month >= 0) return toIso(Number(match[3]), month + 1, Number(match[1]))
  }
  return ''
}

const splitTable = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (char === delimiter || char === '\n') {
      row.push(cell.trim())
      cell = ''
      if (char === '\n') {
        rows.push(row)
        row = []
      }
    } else cell += char
  }
  row.push(cell.trim())
  rows.push(row)
  return rows.filter((cells) => cells.some(Boolean))
}

type Columns = { date: number; text: number; out: number; in: number; balance: number }

const findColumns = (cells: string[]): Columns | null => {
  const find = (pattern: RegExp) => cells.findIndex((cell) => pattern.test(cell))
  const columns = {
    date: find(/tanggal|^tgl|date/i),
    text: find(/uraian|keterangan|deskripsi|description|remark|narasi/i),
    out: find(/debet|debit|keluar/i),
    in: find(/kredit|credit|masuk/i),
    balance: find(/saldo|balance/i),
  }
  if (columns.date < 0 || columns.out < 0 || columns.in < 0 || columns.out === columns.in)
    return null
  return columns
}

type RawRow = { date: string; text: string; out: string; in: string; balance: string }

const LINE =
  /^(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})(?:\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?)?\s+(.*?)\s*([\d.,]+[.,]\d{2})\s+([\d.,]+[.,]\d{2})\s+(-?[\d.,]+[.,]\d{2})$/

const readRaw = (text: string): { raw: RawRow[]; skipped: string[] } | null => {
  for (const delimiter of ['\t', ';', ',']) {
    const table = splitTable(text, delimiter)
    const header = table.findIndex((cells) => findColumns(cells))
    if (header < 0) continue
    const columns = findColumns(table[header])!
    const at = (cells: string[], index: number) => (index < 0 ? '' : (cells[index] ?? ''))
    return {
      raw: table.slice(header + 1).map((cells) => ({
        date: at(cells, columns.date),
        text: at(cells, columns.text),
        out: at(cells, columns.out),
        in: at(cells, columns.in),
        balance: at(cells, columns.balance),
      })),
      skipped: [],
    }
  }
  // Teks yang disalin dari PDF: kolomnya hanya dipisah spasi, urutannya debet, kredit, saldo.
  const raw: RawRow[] = []
  const skipped: string[] = []
  for (const line of text.split('\n').map((value) => value.trim())) {
    const match = line.match(LINE)
    if (match) {
      raw.push({ date: match[1], text: match[2], out: match[3], in: match[4], balance: match[5] })
    } else if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\s/.test(line)) skipped.push(line)
  }
  return raw.length > 0 ? { raw, skipped } : null
}

const countBreaks = (rows: BankStatementRow[]) => {
  let breaks = 0
  for (let i = 1; i < rows.length; i++) {
    const [before, row] = [rows[i - 1].balance, rows[i]]
    if (before === null || row.balance === null) continue
    if (Math.abs(before + row.moneyIn - row.moneyOut - row.balance) > 0.05) breaks++
  }
  return breaks
}

const flip = (rows: BankStatementRow[]) =>
  rows.map((row) => ({ ...row, moneyIn: row.moneyOut, moneyOut: row.moneyIn }))

export function parseBankStatement(input: string): BankStatement | null {
  const source = readRaw(input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'))
  if (!source) return null
  const monthFirst =
    source.raw.some((row) => /^\d{1,2}[-/.](1[3-9]|[23]\d)[-/.]/.test(row.date)) &&
    !source.raw.some((row) => /^(1[3-9]|[23]\d)[-/.]\d{1,2}[-/.]/.test(row.date))

  const skipped = [...source.skipped]
  let rows: BankStatementRow[] = []
  for (const raw of source.raw) {
    const date = parseBankDate(raw.date, monthFirst)
    const out = parseBankAmount(raw.out)
    const into = parseBankAmount(raw.in)
    const balance = raw.balance ? parseBankAmount(raw.balance) : null
    if (!date || out === null || into === null || (raw.balance && balance === null)) {
      // Baris total atau catatan kaki tidak bertanggal, jadi cukup dilewati.
      if (raw.date && /\d/.test(raw.date)) skipped.push(Object.values(raw).join(' '))
      continue
    }
    if (out === 0 && into === 0) continue
    rows.push({
      date,
      description: raw.text.replace(/\s+/g, ' ').slice(0, 240),
      moneyIn: Math.abs(into),
      moneyOut: Math.abs(out),
      balance,
    })
  }
  if (rows.length === 0) return { rows, skipped, opening: null, closing: null, breaks: 0 }

  // Pilih urutan dan arah yang membuat kolom saldo nyambung; tanpa saldo, pakai aturan bank.
  const reversed = [...rows].reverse()
  const newestFirst = rows[0].date > rows[rows.length - 1].date
  const sameDay = rows[0].date === rows[rows.length - 1].date
  const ordered = newestFirst ? [reversed] : sameDay ? [rows, reversed] : [rows]
  const candidates = ordered.flatMap((option) => [option, flip(option)])
  rows = candidates.reduce((best, option) =>
    countBreaks(option) < countBreaks(best) ? option : best,
  )

  const [first, last] = [rows[0], rows[rows.length - 1]]
  return {
    rows,
    skipped,
    opening: first.balance === null ? null : round(first.balance - first.moneyIn + first.moneyOut),
    closing: last.balance,
    breaks: countBreaks(rows),
  }
}

/** Tebakan awal; yang tidak jelas dibiarkan belum dikategorikan supaya tidak jadi pendapatan. */
export function suggestBankCategory(description: string, moneyIn: number): string {
  const text = description.toLowerCase()
  if (/\b(pajak|tax|pph)\b/.test(text)) return 'Tax'
  if (/\b(bunga|interest|jasa giro)\b/.test(text))
    return moneyIn > 0 ? 'Interest on Account' : 'Biaya Transfer'
  if (moneyIn > 0) return /\btitip/.test(text) ? 'Titipan Transfer' : 'Belum Dikategorikan'
  if (/\b(gaji|payroll|karyawan|thr)\b/.test(text)) return 'Pembayaran Karyawan'
  if (/\b(biaya|adm|admin|administrasi|fee)\b/.test(text)) return 'Biaya Transfer'
  if (/\btitip/.test(text)) return 'Titipan Transfer'
  return 'Belum Dikategorikan'
}
