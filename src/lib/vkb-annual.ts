/**
 * Laba rugi dan neraca tahunan dari buku mutasi.
 *
 * Setiap baris kas punya tepat satu lawan akun, sehingga neraca selalu seimbang. Pencairan
 * menjadi piutang, bukan beban. Setiap angsuran dipecah menurut kontraknya: bagian modal
 * mengurangi piutang dan hanya bagian margin yang menjadi pendapatan. Jadi laba baru diakui
 * ketika uangnya benar-benar diterima.
 */
export type AnnualEntry = {
  date: string
  description: string
  category: string
  debit: number
  credit: number
  paidBy: string
  applicationDocId: string | null
  voidedAt: string | null
}

/** `cost` = dana yang dikeluarkan untuk siswa; `total` = seluruh kewajiban siswa. */
export type AnnualContract = {
  id: string
  label: string
  name: string
  cost: number
  total: number
}

export const INCOME_KEYS = ['margin', 'proyek', 'bunga', 'pendapatanLain'] as const
export const EXPENSE_KEYS = [
  'operasional',
  'pengurus',
  'karyawan',
  'bagiHasilInvestor',
  'bagiHasilSiswa',
  'marketing',
  'biayaTransfer',
  'penyusutan',
  'bebanLain',
] as const
type ProfitKey = (typeof INCOME_KEYS)[number] | (typeof EXPENSE_KEYS)[number] | 'pajak'

/** Uang masuk (+) dan keluar (-) selama tahun laporan. Jumlahnya sama dengan perubahan kas. */
export const CASH_FLOW_KEYS = [
  'angsuran',
  'pencairan',
  'pendapatanLain',
  'beban',
  'bagiHasilInvestor',
  'pajak',
  'titipan',
  'belumJelas',
  'asetTetap',
  'investorMasuk',
  'investorKeluar',
  'modalPemilik',
  'dividen',
  'antarRekening',
] as const
type CashFlowKey = (typeof CASH_FLOW_KEYS)[number]

const CASH_FLOW_BY_CATEGORY: Record<string, CashFlowKey> = {
  Angsuran: 'angsuran',
  Pencairan: 'pencairan',
  'Bagi Hasil Investasi': 'bagiHasilInvestor',
  Tax: 'pajak',
  'Titipan Transfer': 'titipan',
  'Belum Dikategorikan': 'belumJelas',
  'Aset Tetap': 'asetTetap',
  Investasi: 'investorMasuk',
  'Penarikan Investasi': 'investorKeluar',
  'Modal Pemilik': 'modalPemilik',
  'Saldo Awal': 'modalPemilik',
  'Dividen Pemilik': 'dividen',
  'Pindah Antar Rekening': 'antarRekening',
}

export type AnnualReport = {
  year: number
  asOf: string
  lines: Record<ProfitKey, number>
  revenue: number
  expense: number
  profitBeforeTax: number
  profit: number
  cash: number
  cashBefore: number
  cashFlow: Record<CashFlowKey, number>
  receivable: number
  fixedAssets: number
  held: number
  unsplit: number
  unsorted: number
  otherAccount: number
  investorFunds: number
  ownerCapital: number
  retainedBefore: number
  dividends: number
  retained: number
  assets: number
  liabilities: number
  equity: number
  /** Angsuran yang kontraknya tidak ditemukan, per uraian. */
  unmatched: { label: string; amount: number }[]
  /** Angsuran yang dicocokkan hanya dari kemiripan nama; perlu dilihat orang. */
  guessed: { label: string; contract: string }[]
  /** Margin di sisa tagihan siswa; belum menjadi laba. */
  marginOutstanding: number
}

const DEPRECIATION_MONTHS = 48
const EXPENSE_BY_CATEGORY: Record<string, ProfitKey> = {
  'Operation Cost': 'operasional',
  'Gaji & Jasa Pengurus': 'pengurus',
  'Pembayaran Karyawan': 'karyawan',
  'Bagi Hasil Investasi': 'bagiHasilInvestor',
  'Bagi Hasil Siswa': 'bagiHasilSiswa',
  Marketing: 'marketing',
  'Biaya Transfer': 'biayaTransfer',
  Tax: 'pajak',
}
const INCOME_BY_CATEGORY: Record<string, ProfitKey> = {
  'Pendapatan Proyek': 'proyek',
  'Interest on Account': 'bunga',
}

const keyOf = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

/** Sama orangnya meski nama belakang disingkat ("Budi S") atau "kh" ditulis "h". */
const isSimilarLabel = (a: string, b: string) => {
  const words = (text: string) => text.replaceAll('kh', 'h').split(' ')
  const covers = (short: string[], long: string[]) =>
    short.length >= 3 &&
    short.length <= long.length &&
    short.every((word, index) =>
      index === short.length - 1 && word.length <= 2
        ? long[index].startsWith(word)
        : long[index] === word,
    )
  return covers(words(a), words(b)) || covers(words(b), words(a))
}

/**
 * Kontrak dari tab Asset diutamakan karena itulah acuan pembukuan; data aplikasi hanya dipakai
 * untuk siswa yang tidak ada di sana. Bila satu nama punya beberapa akad di aplikasi, tiap akad
 * memakai nilainya sendiri dan angsuran tanpa tautan akad mengikuti tab Asset.
 */
export function mergeContracts(
  fromApp: AnnualContract[],
  sheetRows: { label: string; cost: number; total: number }[],
): AnnualContract[] {
  const byLabel = new Map(sheetRows.map((row) => [keyOf(row.label), row]))
  const used = new Set<string>()
  const merged = fromApp.map((contract) => {
    const label = keyOf(contract.label)
    const row = byLabel.get(label)
    if (!row || fromApp.filter((item) => keyOf(item.label) === label).length > 1) return contract
    used.add(label)
    return { ...contract, cost: row.cost, total: row.total }
  })
  return [
    ...merged,
    ...sheetRows
      .filter((row) => !used.has(keyOf(row.label)))
      .map((row) => ({
        ...row,
        id: `sheet:${row.label}`,
        name: row.label.replace(/^angsuran\s+/i, ''),
      })),
  ]
}

const marginRatio = (contract: AnnualContract) =>
  contract.total > 0 && contract.cost > 0 && contract.cost <= contract.total
    ? (contract.total - contract.cost) / contract.total
    : null

/** Mencari kontrak satu angsuran; `null` bila tidak ada atau lebih dari satu yang cocok. */
export function createContractFinder(contracts: AnnualContract[]) {
  const usable = contracts.filter((contract) => marginRatio(contract) !== null)
  const byId = new Map(usable.map((contract) => [contract.id, contract]))
  const only = (found: AnnualContract[]) => {
    if (found.length === 0) return null
    const ratio = marginRatio(found[0])!
    return found.every((item) => Math.abs(marginRatio(item)! - ratio) < 1e-6) ? found[0] : null
  }
  return (entry: AnnualEntry): AnnualContract | null => {
    const direct = entry.applicationDocId ? byId.get(entry.applicationDocId) : undefined
    if (direct) return direct
    const label = keyOf(entry.description)
    const exact = usable.filter((contract) => keyOf(contract.label) === label)
    if (exact.length > 0) {
      return only(exact) ?? exact.find((contract) => contract.id.startsWith('sheet:')) ?? null
    }
    // Angsuran usaha alumni dan angsuran keberangkatan orang yang sama adalah dua kontrak.
    const isBusiness = /\b(usaha|tanah)$/.test(label)
    const peers = usable.filter(
      (contract) => /\b(usaha|tanah)$/.test(keyOf(contract.label)) === isBusiness,
    )
    const payer = keyOf(entry.paidBy)
    const byPayer = payer ? peers.filter((contract) => keyOf(contract.name) === payer) : []
    if (byPayer.length > 0) return only(byPayer)
    if (!label.startsWith('angsuran ') || label.length < 13) return null
    return only(
      peers.filter((contract) => {
        const other = keyOf(contract.label)
        return (
          other.startsWith(`${label} `) ||
          label.startsWith(`${other} `) ||
          isSimilarLabel(label, other)
        )
      }),
    )
  }
}

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1

export function computeAnnualReport(
  entries: AnnualEntry[],
  contracts: AnnualContract[],
  year: number,
  todayIso: string,
): AnnualReport {
  const yearEnd = `${year}-12-31`
  const asOf = todayIso < yearEnd ? todayIso : yearEnd
  const yearStart = `${year}-01-01`
  const find = createContractFinder(contracts)

  const lines = Object.fromEntries(
    [...INCOME_KEYS, ...EXPENSE_KEYS, 'pajak'].map((key) => [key, 0]),
  ) as Record<ProfitKey, number>
  let profitBefore = 0
  const isIncome = (key: ProfitKey) => (INCOME_KEYS as readonly string[]).includes(key)
  const post = (date: string, key: ProfitKey, amount: number) => {
    if (date >= yearStart) lines[key] += amount
    else profitBefore += isIncome(key) ? amount : -amount
  }

  let cash = 0
  let cashBefore = 0
  const cashFlow = Object.fromEntries(CASH_FLOW_KEYS.map((key) => [key, 0])) as Record<
    CashFlowKey,
    number
  >
  let receivable = 0
  let fixedAssets = 0
  let held = 0
  let unsplit = 0
  let unsorted = 0
  let otherAccount = 0
  let investorFunds = 0
  let ownerCapital = 0
  let dividendsBefore = 0
  let dividends = 0
  const unmatched = new Map<string, number>()
  const paid = new Map<AnnualContract, number>()
  const guessed = new Map<string, string>()

  for (const entry of entries) {
    if (entry.voidedAt || entry.date > asOf) continue
    const { date, category, debit, credit } = entry
    const net = debit - credit
    cash += net
    if (date < yearStart) cashBefore += net
    else {
      const key = CASH_FLOW_BY_CATEGORY[category]
      if (key) cashFlow[key] += net
      else if (INCOME_BY_CATEGORY[category]) cashFlow.pendapatanLain += net
      else if (EXPENSE_BY_CATEGORY[category]) cashFlow.beban += net
      else {
        cashFlow.pendapatanLain += debit
        cashFlow.beban -= credit
      }
    }
    switch (category) {
      case 'Angsuran': {
        const contract = find(entry)
        if (contract) {
          const label = keyOf(entry.description)
          if (
            entry.applicationDocId !== contract.id &&
            label !== keyOf(contract.label) &&
            keyOf(entry.paidBy) !== keyOf(contract.name)
          ) {
            guessed.set(entry.description.trim(), contract.label)
          }
          const margin = net * marginRatio(contract)!
          post(date, 'margin', margin)
          receivable -= net - margin
          paid.set(contract, (paid.get(contract) ?? 0) + net)
        } else {
          unsplit += net
          const label = entry.description.trim() || entry.paidBy.trim() || 'Tanpa uraian'
          unmatched.set(label, (unmatched.get(label) ?? 0) + net)
        }
        break
      }
      case 'Pencairan':
        receivable -= net
        break
      case 'Investasi':
      case 'Penarikan Investasi':
        investorFunds += net
        break
      case 'Modal Pemilik':
      case 'Saldo Awal':
        ownerCapital += net
        break
      case 'Dividen Pemilik':
        if (date >= yearStart) dividends -= net
        else dividendsBefore -= net
        break
      case 'Titipan Transfer':
        held += net
        break
      case 'Pindah Antar Rekening':
        otherAccount += net
        break
      case 'Belum Dikategorikan':
        unsorted += net
        break
      case 'Aset Tetap': {
        if (debit > 0) post(date, 'pendapatanLain', debit)
        if (credit <= 0) break
        // Garis lurus 4 tahun, mulai bulan pembelian.
        const start = monthIndex(date)
        const depreciated = (until: string) =>
          (credit * Math.min(DEPRECIATION_MONTHS, Math.max(0, monthIndex(until) - start + 1))) /
          DEPRECIATION_MONTHS
        const before = depreciated(`${year - 1}-12-31`)
        const total = depreciated(asOf)
        post(`${year - 1}-12-31`, 'penyusutan', before)
        post(asOf, 'penyusutan', total - before)
        fixedAssets += credit - total
        break
      }
      default: {
        const income = INCOME_BY_CATEGORY[category]
        const expense = EXPENSE_BY_CATEGORY[category]
        if (income) post(date, income, net)
        else if (expense) post(date, expense, -net)
        else {
          if (debit) post(date, 'pendapatanLain', debit)
          if (credit) post(date, 'bebanLain', credit)
        }
      }
    }
  }

  const sum = (keys: readonly ProfitKey[]) => keys.reduce((total, key) => total + lines[key], 0)
  const revenue = sum(INCOME_KEYS)
  const expense = sum(EXPENSE_KEYS)
  const profitBeforeTax = revenue - expense
  const profit = profitBeforeTax - lines.pajak
  const retainedBefore = profitBefore - dividendsBefore
  const retained = retainedBefore + profit - dividends
  let marginOutstanding = 0
  for (const [contract, amount] of paid) {
    marginOutstanding += Math.max(0, contract.total - amount) * marginRatio(contract)!
  }

  return {
    year,
    asOf,
    lines,
    revenue,
    expense,
    profitBeforeTax,
    profit,
    cash,
    cashBefore,
    cashFlow,
    receivable,
    fixedAssets,
    held,
    unsplit,
    unsorted,
    otherAccount,
    investorFunds,
    ownerCapital,
    retainedBefore,
    dividends,
    retained,
    assets: cash + receivable + fixedAssets,
    liabilities: held + unsplit + unsorted + otherAccount + investorFunds,
    equity: ownerCapital + retained,
    unmatched: [...unmatched]
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => b.amount - a.amount),
    guessed: [...guessed].map(([label, contract]) => ({ label, contract })),
    marginOutstanding,
  }
}

export const TAX_SCHEMES = {
  reduced: 'Tarif umum dengan fasilitas omzet s.d. Rp4,8 miliar (11% dari laba)',
  normal: 'Tarif umum penuh (22% dari laba)',
  final: 'PPh final UMKM (0,5% dari omzet), bila masih berhak',
} as const
export type TaxScheme = keyof typeof TAX_SCHEMES

/** PT terdaftar pajak tahun 2023: PPh final 0,5% hanya untuk tiga tahun pajak, 2023-2025. */
export const LAST_FINAL_TAX_YEAR = 2025
/** Cadangan wajib: 20% dari modal disetor menurut akta (Rp12.500.000). */
export const REQUIRED_RESERVE = 2_500_000
export const PAID_UP_CAPITAL = 12_500_000

export type AccountCheck = {
  name: string
  count: number
  /** Saldo buku pada tanggal saldo bank. */
  book: number
  bank: { balance: number; date: string } | null
}

/** Hal yang harus beres sebelum laporan ditandatangani. Kosong = laporan boleh dipakai. */
export function findAnnualIssues(
  report: AnnualReport,
  accounts: AccountCheck[],
  wholeCompany: boolean,
  assetLoaded = true,
): string[] {
  const rupiah = (amount: number) =>
    `${amount < 0 ? '-' : ''}Rp${Math.abs(Math.round(amount)).toLocaleString('id-ID')}`
  const issues: string[] = []
  if (!wholeCompany) issues.push('Laporan ini hanya satu rekening. Pilih Semua rekening.')
  if (!assetLoaded) {
    issues.push('Nilai akad dari tab Asset belum dimuat. Tekan Sinkron GSheet di menu Mutasi.')
  }
  if (report.asOf < `${report.year}-12-31`) {
    issues.push(`Tahun buku ${report.year} belum berakhir.`)
  }
  if (Math.abs(report.unsplit) >= 1) {
    const names = report.unmatched.map((item) => `${item.label} ${rupiah(item.amount)}`)
    issues.push(
      `Angsuran ${rupiah(report.unsplit)} belum terbagi menjadi modal dan margin: ${names.join('; ')}.`,
    )
  }
  if (Math.abs(report.unsorted) >= 1) {
    issues.push(`Transaksi ${rupiah(report.unsorted)} belum dikategorikan.`)
  }
  if (report.receivable < -1) issues.push('Piutang siswa minus. Ada pencairan yang belum dicatat.')
  for (const { name, count, book, bank } of accounts) {
    if (count === 0) issues.push(`Mutasi ${name} belum dimasukkan.`)
    else if (!bank) issues.push(`Saldo bank ${name} belum diisi, jadi kas belum bisa dicocokkan.`)
    else if (Math.abs(book - bank.balance) >= 1) {
      issues.push(
        `Saldo ${name} berbeda ${rupiah(book - bank.balance)}: buku ${rupiah(book)}, bank ${rupiah(bank.balance)}.`,
      )
    }
  }
  if (report.ownerCapital < PAID_UP_CAPITAL) {
    issues.push(
      `Modal disetor menurut akta ${rupiah(PAID_UP_CAPITAL)}, tetapi yang tercatat ${rupiah(report.ownerCapital)}.`,
    )
  }
  return issues
}

export const taxSchemesFor = (year: number): TaxScheme[] =>
  year <= LAST_FINAL_TAX_YEAR ? ['final', 'reduced', 'normal'] : ['reduced', 'normal']

/** Simulasi pembagian laba; tidak mencatat apa pun. */
export function simulateDistribution(
  report: AnnualReport,
  scheme: TaxScheme,
  percent: number,
  reserve = 0,
) {
  const turnover = report.lines.margin + report.lines.proyek
  const base = Math.max(0, report.profitBeforeTax)
  const estimated =
    scheme === 'final' ? turnover * 0.005 : base * (scheme === 'normal' ? 0.22 : 0.11)
  const taxDue = Math.max(0, estimated - report.lines.pajak)
  const distributable = Math.max(0, report.retained - taxDue - reserve)
  // Titipan dan uang yang belum jelas bukan milik perusahaan.
  const freeCash = Math.max(
    0,
    report.cash - Math.max(0, report.held) - Math.max(0, report.unsplit + report.unsorted) - taxDue,
  )
  const wanted = (distributable * Math.min(100, Math.max(0, percent))) / 100
  const payout = Math.min(wanted, freeCash)
  return {
    taxDue,
    distributable,
    freeCash,
    payout,
    limitedByCash: wanted > freeCash,
    retainedAfter: report.retained - taxDue - payout,
    dividendTax: payout * 0.1,
  }
}
