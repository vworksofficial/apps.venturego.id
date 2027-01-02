/**
 * Hukum Postel: terima berbagai cara orang mengetik, simpan dalam satu format rapi.
 * Modul murni, aman di klien dan server. Validasi server tetap berlaku.
 */

const UNITS: Record<string, number> = {
  rb: 1_000,
  ribu: 1_000,
  k: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
  miliar: 1_000_000_000,
  milyar: 1_000_000_000,
}

const MAX_RUPIAH = 1_000_000_000_000

export const groupThousands = (digits: string | number) =>
  String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/**
 * "Rp 1.250.000", "1,250,000", "1.250.000,00", "1,5jt", "500 rb" → angka rupiah.
 * Mengembalikan null bila tidak terbaca ATAU bermakna ganda ("1.25", "2M"), supaya nominal tidak
 * pernah ditebak. Pemanggil menampilkan pesan, bukan menyimpan angka.
 */
export function parseRupiahLoose(raw: string): number | null {
  const text = raw
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^(rp\.?|idr)/, '')
  const match = text.match(/^([\d.,]+)([a-z]*)$/)
  if (!match) return null
  const [, number, unit] = match

  let value: number
  if (unit) {
    const multiplier = UNITS[unit]
    if (!multiplier) return null
    if (/^\d{1,3}(\.\d{3})+$/.test(number)) value = Number(number.replace(/\./g, '')) * multiplier
    else if (/^\d+([.,]\d{1,3})?$/.test(number))
      value = Math.round(Number(number.replace(',', '.')) * multiplier)
    else return null
  } else if (/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(number)) {
    value = Number(number.replace(/,\d{1,2}$/, '').replace(/\./g, ''))
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(number)) {
    value = Number(number.replace(/\.\d{1,2}$/, '').replace(/,/g, ''))
  } else return null

  return value <= MAX_RUPIAH ? value : null
}

/**
 * Teks yang ditampilkan selama mengetik. Bila isi sebelumnya sudah rapi dan hanya angkanya yang
 * berubah, titik ribuan dipasang ulang (menghapus satu angka dari "1.250.000" → "125.000").
 * Bila orang mengetik tanda atau satuan sendiri ("1,5jt"), teksnya dibiarkan.
 */
export function nextRupiahDraft(previous: string, next: string): string {
  const separators = (value: string) => value.replace(/\d/g, '').length
  const wasTidy = previous === groupThousands(previous.replace(/\D/g, ''))
  const onlyDigitsChanged = /^[\d.]*$/.test(next) && separators(next) <= separators(previous)
  if (!wasTidy || !onlyDigitsChanged) return next
  return groupThousands(next.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))
}

/** "0812-3456-7890", "+62 812…", "812…", "62 0812…" → "62812…". Kosong tetap kosong. */
export function normalizePhoneId(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('620')) return `62${digits.slice(3)}`
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8') && !raw.trim().startsWith('+')) return `62${digits}`
  return digits
}
