export const VKB_CATEGORIES = [
  'Angsuran',
  'Pencairan',
  'Investasi',
  'Penarikan Investasi',
  'Bagi Hasil Investasi',
  'Bagi Hasil Siswa',
  'Operation Cost',
  'Biaya Transfer',
  'Interest on Account',
  'Tax',
  'Marketing',
  'Titipan Transfer',
  'Gaji & Jasa Pengurus',
  'Aset Tetap',
  'Modal Pemilik',
  'Dividen Pemilik',
  'Lainnya',
] as const

/** Rekening utama: buku `vkbLedger` (dua arah dengan tab `Mutasi`). */
export const VKB_MAIN_ACCOUNT = {
  id: 'bri-1566',
  last4: '1566',
  name: 'BRI ··1566',
  purpose: 'VentureGo & VSV',
} as const

/** Rekening lain: buku `vkbLedgerLain`, dipisah per `accountId`. */
export const VKB_OTHER_ACCOUNTS = [
  { id: 'bri-6562', last4: '6562', name: 'BRI ··6562', purpose: 'Proyek lain & titipan' },
] as const

export const VKB_ACCOUNTS = [VKB_MAIN_ACCOUNT, ...VKB_OTHER_ACCOUNTS]

export const VKB_TRANSFER_CATEGORY = 'Pindah Antar Rekening'
export const VKB_HELD_CATEGORY = 'Titipan Transfer'
export const VKB_OPENING_CATEGORY = 'Saldo Awal'
export const VKB_UNSORTED_CATEGORY = 'Belum Dikategorikan'

/** Kategori yang boleh dipilih untuk rekening di luar rekening utama. */
export const VKB_OTHER_CATEGORIES = [
  VKB_UNSORTED_CATEGORY,
  VKB_HELD_CATEGORY,
  'Pembayaran Karyawan',
  'Pendapatan Proyek',
  'Gaji & Jasa Pengurus',
  'Aset Tetap',
  'Modal Pemilik',
  'Dividen Pemilik',
  'Operation Cost',
  'Biaya Transfer',
  'Interest on Account',
  'Tax',
  VKB_TRANSFER_CATEGORY,
  VKB_OPENING_CATEGORY,
  'Lainnya',
] as const

export const VKB_ALL_CATEGORIES: readonly string[] = [
  ...new Set<string>([...VKB_CATEGORIES, ...VKB_OTHER_CATEGORIES]),
]

export type VkbCategory = (typeof VKB_CATEGORIES)[number]

export type VkbLedgerSource =
  | 'GSHEET_MIGRATION'
  | 'AUTO_INSTALLMENT'
  | 'ADMIN_MANUAL'
  | 'BANK_IMPORT'

export type VkbLedgerRecord = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  category: string
  debit: number
  credit: number
  paidBy: string
  notes: string
  proofRef: string
  source: VkbLedgerSource
  sourceKey: string
  applicationDocId: string | null
  paymentId: string | null
  /** Kosong = rekening utama. */
  accountId?: string
  /** Sama di kedua sisi satu pemindahan antar rekening. */
  transferGroupId?: string | null
  sheetRowNumber?: number | null
  voidedAt: string | null
  voidedBy: string | null
  voidReason: string | null
  createdAt: string | null
  createdBy: string | null
}

export type VkbLedgerRowWithBalance = VkbLedgerRecord & {
  runningBalance: number
}

export type VkbSnapshotRow = {
  label: string
  value2026?: number | null
  value2025?: number | null
  value2024?: number | null
  note?: string
}

export type VkbBalanceSheetSnapshot = {
  id: string
  title: string
  updatedAt: string | null
  rows: Array<{
    aktivaLabel: string
    aktiva2026: number | null
    aktiva2025: number | null
    aktiva2024: number | null
    aktivaNote: string
    pasivaLabel: string
    pasiva2026: number | null
    pasiva2025: number | null
    pasiva2024: number | null
    pasivaNote: string
  }>
}

export type VkbCategorySummary = {
  category: string
  count: number
  totalDebit: number
  totalCredit: number
  net: number
}

export type VkbInvestorSummary = {
  key: string
  name: string
  count: number
  totalIn: number
  totalOut: number
  netBalance: number
}

export function getVkbMutasiLabel(applicantName: string, product?: string): string {
  const clean = applicantName.trim() || 'Siswa'
  if (product === 'ALUMNI_FINANCING') {
    if (/\b(usaha|tanah)\s*$/i.test(clean)) return `Angsuran ${clean}`
    return `Angsuran ${clean} Usaha`
  }
  return `Angsuran ${clean}`
}

export function normalizeVkbCategory(raw: string | undefined | null): string {
  const value = (raw ?? '').trim()
  if (!value) return 'Lainnya'
  const lower = value.toLowerCase()
  for (const known of VKB_ALL_CATEGORIES) {
    if (known.toLowerCase() === lower) return known
  }
  if (lower.includes('angsuran')) return 'Angsuran'
  if (lower.includes('pencairan')) return 'Pencairan'
  if (lower.includes('penarikan') && lower.includes('investasi')) return 'Penarikan Investasi'
  if (lower.includes('bagi hasil') && lower.includes('siswa')) return 'Bagi Hasil Siswa'
  if (lower.includes('bagi hasil')) return 'Bagi Hasil Investasi'
  if (lower.includes('investasi')) return 'Investasi'
  if (lower.includes('operat') || lower.includes('operasion')) return 'Operation Cost'
  if (lower.includes('biaya transfer')) return 'Biaya Transfer'
  if (lower.includes('interest')) return 'Interest on Account'
  if (lower === 'tax' || lower.includes('pajak')) return 'Tax'
  if (lower.includes('market')) return 'Marketing'
  return value
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function computeVkbRunningBalances(entries: VkbLedgerRecord[]): {
  rows: VkbLedgerRowWithBalance[]
  totalDebit: number
  totalCredit: number
  endingBalance: number
} {
  // Sort chronologically (oldest first) for running balance accuracy
  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    const aKey = a.sourceKey || a.createdAt || a.id
    const bKey = b.sourceKey || b.createdAt || b.id
    return aKey.localeCompare(bKey, undefined, { numeric: true })
  })

  let balance = 0
  let totalDebit = 0
  let totalCredit = 0

  const rows: VkbLedgerRowWithBalance[] = sorted.map((entry) => {
    if (!entry.voidedAt) {
      totalDebit += entry.debit
      totalCredit += entry.credit
      balance += entry.debit - entry.credit
    }
    return {
      ...entry,
      runningBalance: balance,
    }
  })

  return {
    rows,
    totalDebit,
    totalCredit,
    endingBalance: balance,
  }
}

export function computeVkbCategorySummaries(entries: VkbLedgerRecord[]): VkbCategorySummary[] {
  const map = new Map<string, VkbCategorySummary>()
  for (const entry of entries) {
    if (entry.voidedAt) continue
    const cat = entry.category || 'Lainnya'
    const current = map.get(cat) ?? {
      category: cat,
      count: 0,
      totalDebit: 0,
      totalCredit: 0,
      net: 0,
    }
    current.count += 1
    current.totalDebit += entry.debit
    current.totalCredit += entry.credit
    current.net += entry.debit - entry.credit
    map.set(cat, current)
  }
  return [...map.values()].sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
}

export function computeVkbInvestorSummaries(entries: VkbLedgerRecord[]): VkbInvestorSummary[] {
  const map = new Map<string, VkbInvestorSummary>()
  for (const entry of entries) {
    if (entry.voidedAt) continue
    const cat = entry.category.toLowerCase()
    const isInvestorFlow =
      cat === 'investasi' || cat === 'penarikan investasi' || cat === 'bagi hasil investasi'
    if (!isInvestorFlow) continue

    const desc = entry.description.trim()
    if (!desc) continue

    // Normalize common investor description prefixes into grouping keys
    const cleaned = desc
      .replace(/^(bagi hasil|penarikan|investasi)\s+/i, '')
      .replace(/\s+(bulan|periode|top up|ke-?\d+).*$/i, '')
      .trim()
    const name = cleaned || desc
    const key = name.toLowerCase()

    const current = map.get(key) ?? {
      key,
      name,
      count: 0,
      totalIn: 0,
      totalOut: 0,
      netBalance: 0,
    }
    current.count += 1
    if (cat === 'investasi') {
      current.totalIn += entry.debit
      current.totalOut += entry.credit
    } else if (cat === 'penarikan investasi') {
      current.totalOut += entry.credit
    }
    current.netBalance = current.totalIn - current.totalOut
    map.set(key, current)
  }
  return [...map.values()].sort((a, b) => b.totalIn - a.totalIn)
}

export type VkbIncomeStatement = {
  year: string
  txCount: number
  angsuran: number
  totalPendapatan: number
  pencairan: number
  totalBebanPokok: number
  labaKotor: number
  operationCost: number
  bagiHasilInvestasi: number
  marketing: number
  biayaTransfer: number
  tax: number
  bebanLainOperasional: number
  totalBebanOperasional: number
  labaOperasional: number
  interestOnAccount: number
  pendapatanLainnya: number
  totalPendapatanLain: number
  bagiHasilSiswa: number
  totalBebanLain: number
  labaBersih: number
  investasiMasuk: number
  penarikanInvestasi: number
  arusPendanaanBersih: number
  /** Titipan, pindah antar rekening, saldo awal, dan yang belum dikategorikan. */
  arusNonLabaRugi: number
  pembayaranKaryawan: number
  pendapatanProyek: number
  belumDikategorikan: number
  arusKasBersih: number
}

export function computeVkbIncomeStatement(
  entries: VkbLedgerRecord[],
  yearFilter: string,
): VkbIncomeStatement {
  let txCount = 0
  let angsuran = 0
  let pencairan = 0
  let operationCost = 0
  let bagiHasilInvestasi = 0
  let marketing = 0
  let biayaTransfer = 0
  let tax = 0
  let bebanLainOperasional = 0
  let interestOnAccount = 0
  let pendapatanLainnya = 0
  let bagiHasilSiswa = 0
  let investasiMasuk = 0
  let penarikanInvestasi = 0
  let arusNonLabaRugi = 0
  let pembayaranKaryawan = 0
  let pendapatanProyek = 0
  let belumDikategorikan = 0

  for (const entry of entries) {
    if (entry.voidedAt) continue
    if (yearFilter !== 'ALL' && !entry.date.startsWith(yearFilter)) continue
    txCount += 1
    const cat = normalizeVkbCategory(entry.category)
    switch (cat) {
      case 'Angsuran':
        angsuran += entry.debit
        pendapatanLainnya += 0
        if (entry.credit > 0) bebanLainOperasional += entry.credit
        break
      case 'Pencairan':
        pencairan += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Operation Cost':
      case 'Gaji & Jasa Pengurus':
        operationCost += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Bagi Hasil Investasi':
        bagiHasilInvestasi += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Marketing':
        marketing += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Biaya Transfer':
        biayaTransfer += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Tax':
        tax += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Interest on Account':
        interestOnAccount += entry.debit
        if (entry.credit > 0) bebanLainOperasional += entry.credit
        break
      case 'Bagi Hasil Siswa':
        bagiHasilSiswa += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Investasi':
        investasiMasuk += entry.debit
        if (entry.credit > 0) penarikanInvestasi += entry.credit
        break
      case 'Penarikan Investasi':
        penarikanInvestasi += entry.credit
        if (entry.debit > 0) investasiMasuk += entry.debit
        break
      case VKB_UNSORTED_CATEGORY:
        belumDikategorikan += 1
        arusNonLabaRugi += entry.debit - entry.credit
        break
      case VKB_TRANSFER_CATEGORY:
      case VKB_HELD_CATEGORY:
      case VKB_OPENING_CATEGORY:
      case 'Aset Tetap':
      case 'Modal Pemilik':
      case 'Dividen Pemilik':
        arusNonLabaRugi += entry.debit - entry.credit
        break
      case 'Pembayaran Karyawan':
        pembayaranKaryawan += entry.credit
        if (entry.debit > 0) pendapatanLainnya += entry.debit
        break
      case 'Pendapatan Proyek':
        pendapatanProyek += entry.debit
        if (entry.credit > 0) bebanLainOperasional += entry.credit
        break
      default:
        pendapatanLainnya += entry.debit
        bebanLainOperasional += entry.credit
        break
    }
  }

  const totalPendapatan = angsuran + pendapatanProyek
  const totalBebanPokok = pencairan
  const labaKotor = totalPendapatan - totalBebanPokok
  const totalBebanOperasional =
    operationCost +
    pembayaranKaryawan +
    bagiHasilInvestasi +
    marketing +
    biayaTransfer +
    tax +
    bebanLainOperasional
  const labaOperasional = labaKotor - totalBebanOperasional
  const totalPendapatanLain = interestOnAccount + pendapatanLainnya
  const totalBebanLain = bagiHasilSiswa
  const labaBersih = labaOperasional + totalPendapatanLain - totalBebanLain
  const arusPendanaanBersih = investasiMasuk - penarikanInvestasi
  const arusKasBersih = labaBersih + arusPendanaanBersih + arusNonLabaRugi

  return {
    year: yearFilter,
    txCount,
    angsuran,
    totalPendapatan,
    pencairan,
    totalBebanPokok,
    labaKotor,
    operationCost,
    bagiHasilInvestasi,
    marketing,
    biayaTransfer,
    tax,
    bebanLainOperasional,
    totalBebanOperasional,
    labaOperasional,
    interestOnAccount,
    pendapatanLainnya,
    totalPendapatanLain,
    bagiHasilSiswa,
    totalBebanLain,
    labaBersih,
    investasiMasuk,
    penarikanInvestasi,
    arusPendanaanBersih,
    arusNonLabaRugi,
    pembayaranKaryawan,
    pendapatanProyek,
    belumDikategorikan,
    arusKasBersih,
  }
}

export type VkbBankBalance = { balance: number; date: string }

export type VkbOtherAccounts = {
  ledger: VkbLedgerRecord[]
  bankBalances: Record<string, VkbBankBalance>
  /** Modal dan kewajiban per siswa dari tab Asset GSheet, untuk siswa di luar aplikasi. */
  sheetContracts: { label: string; cost: number; total: number }[]
  /** Benar bila isinya data contoh (hanya di versi uji coba). */
  sample: boolean
}

export const vkbAccountOf = (entry: VkbLedgerRecord) =>
  VKB_ACCOUNTS.find((account) => account.id === entry.accountId) ?? VKB_MAIN_ACCOUNT

/** Saldo sampai dan termasuk `until`; tanpa `until` berarti seluruh mutasi. */
export function computeVkbBalance(entries: VkbLedgerRecord[], until = ''): number {
  let balance = 0
  for (const entry of entries) {
    if (entry.voidedAt || (until && entry.date > until)) continue
    balance += entry.debit - entry.credit
  }
  return Math.round(balance * 100) / 100
}

export function computeVkbCategoryNet(entries: VkbLedgerRecord[], category: string): number {
  return computeVkbBalance(entries.filter((entry) => entry.category === category))
}

export type VkbAccountPeriod = {
  opening: number
  moneyIn: number
  moneyOut: number
  transferIn: number
  transferOut: number
  closing: number
}

export function computeVkbAccountPeriod(
  entries: VkbLedgerRecord[],
  from: string,
  to: string,
): VkbAccountPeriod {
  const result = { opening: 0, moneyIn: 0, moneyOut: 0, transferIn: 0, transferOut: 0 }
  for (const entry of entries) {
    if (entry.voidedAt || (to && entry.date > to)) continue
    if ((from && entry.date < from) || entry.category === VKB_OPENING_CATEGORY) {
      result.opening += entry.debit - entry.credit
    } else if (entry.category === VKB_TRANSFER_CATEGORY) {
      result.transferIn += entry.debit
      result.transferOut += entry.credit
    } else {
      result.moneyIn += entry.debit
      result.moneyOut += entry.credit
    }
  }
  return {
    ...result,
    closing:
      result.opening + result.moneyIn - result.moneyOut + result.transferIn - result.transferOut,
  }
}

export function getDefaultPeriodRange(todayIso: string): { from: string; to: string } {
  const parsed = isValidIsoDate(todayIso) ? new Date(`${todayIso}T00:00:00Z`) : new Date()
  const year = parsed.getUTCFullYear()
  const month = parsed.getUTCMonth() // 0-indexed
  const day = parsed.getUTCDate()

  // Default matches Catatan Panut pattern: 25th of previous cycle to 24th of current cycle
  const endDate =
    day >= 25 ? new Date(Date.UTC(year, month + 1, 24)) : new Date(Date.UTC(year, month, 24))
  const startDate = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() - 1, 25))
  return {
    from: startDate.toISOString().slice(0, 10),
    to: endDate.toISOString().slice(0, 10),
  }
}

export function buildVkbCsv(rows: VkbLedgerRowWithBalance[]): string {
  const escapeCsv = (value: string | number) => {
    const str = String(value ?? '')
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }
  const header = [
    'Tanggal',
    'Rekening',
    'Uraian Transaksi',
    'Kategori',
    'Debit (Masuk)',
    'Kredit (Keluar)',
    'Saldo Berjalan',
    'Dibayar Oleh',
    'Catatan',
    'Sumber',
    'Status',
  ]
  const lines = rows.map((row) =>
    [
      row.date,
      vkbAccountOf(row).last4,
      row.description,
      row.category,
      row.debit,
      row.credit,
      row.runningBalance,
      row.paidBy,
      row.notes,
      row.source,
      row.voidedAt ? `BATAL (${row.voidReason || ''})` : 'AKTIF',
    ]
      .map(escapeCsv)
      .join(','),
  )
  return [header.join(','), ...lines].join('\r\n')
}
