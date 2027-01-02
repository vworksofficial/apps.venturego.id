import type { AnnualReport } from './vkb-annual'

/**
 * Dokumen laporan keuangan tahunan untuk RUPS dan notaris: laba rugi, neraca, perubahan ekuitas,
 * arus kas, dan catatan, selalu dengan pembanding tahun sebelumnya.
 */
export type StatementLine = {
  label: string
  value: (report: AnnualReport) => number
  kind?: 'head' | 'total'
  /** Disembunyikan bila nol di kedua tahun. */
  optional?: boolean
}

export const PROFIT_LINES: StatementLine[] = [
  { label: 'Margin jasa dari angsuran siswa', value: (r) => r.lines.margin },
  { label: 'Pendapatan proyek lain', value: (r) => r.lines.proyek, optional: true },
  { label: 'Bunga rekening', value: (r) => r.lines.bunga, optional: true },
  { label: 'Pendapatan lain', value: (r) => r.lines.pendapatanLain, optional: true },
  { label: 'Jumlah pendapatan', value: (r) => r.revenue, kind: 'total' },
  { label: 'Biaya operasional', value: (r) => -r.lines.operasional },
  { label: 'Gaji dan jasa pengurus', value: (r) => -r.lines.pengurus, optional: true },
  { label: 'Pembayaran karyawan', value: (r) => -r.lines.karyawan, optional: true },
  { label: 'Bagi hasil investor', value: (r) => -r.lines.bagiHasilInvestor },
  { label: 'Bagi hasil siswa', value: (r) => -r.lines.bagiHasilSiswa, optional: true },
  { label: 'Marketing', value: (r) => -r.lines.marketing, optional: true },
  { label: 'Biaya transfer bank', value: (r) => -r.lines.biayaTransfer, optional: true },
  { label: 'Penyusutan aset tetap', value: (r) => -r.lines.penyusutan, optional: true },
  { label: 'Beban lain', value: (r) => -r.lines.bebanLain, optional: true },
  { label: 'Jumlah beban', value: (r) => -r.expense, kind: 'total' },
  { label: 'Laba sebelum pajak', value: (r) => r.profitBeforeTax, kind: 'total' },
  { label: 'Pajak yang sudah dibayar', value: (r) => -r.lines.pajak },
  { label: 'Laba bersih', value: (r) => r.profit, kind: 'head' },
]

export const ASSET_LINES: StatementLine[] = [
  { label: 'Kas dan bank', value: (r) => r.cash },
  { label: 'Piutang siswa (modal yang belum kembali)', value: (r) => r.receivable },
  { label: 'Aset tetap setelah penyusutan', value: (r) => r.fixedAssets, optional: true },
  { label: 'Jumlah aset', value: (r) => r.assets, kind: 'head' },
]

export const CLAIM_LINES: StatementLine[] = [
  { label: 'Dana investor', value: (r) => r.investorFunds },
  { label: 'Titipan yang belum diteruskan', value: (r) => r.held, optional: true },
  { label: 'Angsuran yang belum terurai', value: (r) => r.unsplit, optional: true },
  { label: 'Transaksi belum dikategorikan', value: (r) => r.unsorted, optional: true },
  { label: 'Pindahan dari rekening lain', value: (r) => r.otherAccount, optional: true },
  { label: 'Jumlah kewajiban', value: (r) => r.liabilities, kind: 'total' },
  { label: 'Modal pemilik dan saldo awal', value: (r) => r.ownerCapital },
  { label: 'Laba ditahan awal tahun', value: (r) => r.retainedBefore },
  { label: 'Laba bersih tahun ini', value: (r) => r.profit },
  { label: 'Dividen tahun ini', value: (r) => -r.dividends, optional: true },
  { label: 'Jumlah ekuitas', value: (r) => r.equity, kind: 'total' },
  { label: 'Jumlah kewajiban dan ekuitas', value: (r) => r.liabilities + r.equity, kind: 'head' },
]

const EQUITY_LINES: StatementLine[] = [
  {
    label: 'Ekuitas awal tahun',
    value: (r) => r.equity - r.profit + r.dividends - r.cashFlow.modalPemilik,
  },
  { label: 'Setoran modal pemilik dan saldo awal', value: (r) => r.cashFlow.modalPemilik },
  { label: 'Laba bersih tahun berjalan', value: (r) => r.profit },
  { label: 'Dividen', value: (r) => -r.dividends },
  { label: 'Ekuitas akhir tahun', value: (r) => r.equity, kind: 'head' },
]

const operating = (r: AnnualReport) =>
  r.cashFlow.angsuran +
  r.cashFlow.pencairan +
  r.cashFlow.pendapatanLain +
  r.cashFlow.beban +
  r.cashFlow.bagiHasilInvestor +
  r.cashFlow.pajak +
  r.cashFlow.titipan +
  r.cashFlow.belumJelas
const financing = (r: AnnualReport) =>
  r.cashFlow.investorMasuk +
  r.cashFlow.investorKeluar +
  r.cashFlow.modalPemilik +
  r.cashFlow.dividen +
  r.cashFlow.antarRekening

export const CASH_FLOW_LINES: StatementLine[] = [
  { label: 'Angsuran yang diterima dari siswa', value: (r) => r.cashFlow.angsuran },
  { label: 'Dana yang dikeluarkan untuk siswa', value: (r) => r.cashFlow.pencairan },
  {
    label: 'Penerimaan proyek, bunga, dan lainnya',
    value: (r) => r.cashFlow.pendapatanLain,
    optional: true,
  },
  { label: 'Pembayaran beban usaha', value: (r) => r.cashFlow.beban },
  { label: 'Pembayaran bagi hasil investor', value: (r) => r.cashFlow.bagiHasilInvestor },
  { label: 'Pembayaran pajak', value: (r) => r.cashFlow.pajak },
  { label: 'Titipan, bersih', value: (r) => r.cashFlow.titipan, optional: true },
  { label: 'Transaksi belum dikategorikan', value: (r) => r.cashFlow.belumJelas, optional: true },
  { label: 'Arus kas dari aktivitas operasi', value: operating, kind: 'total' },
  { label: 'Pembelian dan penjualan aset tetap', value: (r) => r.cashFlow.asetTetap },
  { label: 'Arus kas dari aktivitas investasi', value: (r) => r.cashFlow.asetTetap, kind: 'total' },
  { label: 'Dana masuk dari investor', value: (r) => r.cashFlow.investorMasuk },
  { label: 'Pengembalian dana investor', value: (r) => r.cashFlow.investorKeluar },
  {
    label: 'Setoran modal pemilik dan saldo awal',
    value: (r) => r.cashFlow.modalPemilik,
    optional: true,
  },
  { label: 'Dividen yang dibayar', value: (r) => r.cashFlow.dividen, optional: true },
  { label: 'Pindahan antar rekening', value: (r) => r.cashFlow.antarRekening, optional: true },
  { label: 'Arus kas dari aktivitas pendanaan', value: financing, kind: 'total' },
  {
    label: 'Kenaikan (penurunan) kas',
    value: (r) => operating(r) + r.cashFlow.asetTetap + financing(r),
    kind: 'total',
  },
  { label: 'Kas awal tahun', value: (r) => r.cashBefore },
  { label: 'Kas akhir tahun', value: (r) => r.cash, kind: 'head' },
]

export const visibleLines = (lines: StatementLine[], reports: AnnualReport[]) =>
  lines.filter(
    (line) => !line.optional || reports.some((report) => Math.abs(line.value(report)) >= 1),
  )

export const annualMoney = (amount: number) => {
  const rounded = Math.round(amount)
  const text = `Rp${Math.abs(rounded).toLocaleString('id-ID')}`
  return rounded < 0 ? `(${text})` : text
}

export const annualDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

export function buildAnnualReportHtml({
  reports,
  issues,
  director,
  commissioner,
  printedAt,
}: {
  /** Tahun laporan lalu tahun pembanding. */
  reports: AnnualReport[]
  /** Hal yang belum beres. Bila ada, seluruh dokumen ditandai draf. */
  issues: string[]
  director: string
  commissioner: string
  printedAt: string
}) {
  const [report] = reports
  const draft = issues.length > 0
  const period = `Untuk tahun yang berakhir pada ${annualDate(report.asOf)}`
  const table = (lines: StatementLine[], caption = '') => `<table>
    <thead><tr><th>${caption}</th>${reports.map((r) => `<th>${r.year}</th>`).join('')}</tr></thead>
    <tbody>${visibleLines(lines, reports)
      .map(
        (line) =>
          `<tr class="${line.kind ?? ''}"><td>${line.label}</td>${reports
            .map((r) => `<td>${annualMoney(line.value(r))}</td>`)
            .join('')}</tr>`,
      )
      .join('')}</tbody></table>`
  const page = (title: string, when: string, body: string) => `<section>
    <header>
      ${draft ? '<p class="draft">DRAF · belum untuk diserahkan</p>' : ''}
      <p class="company">PT VWORKS KOLABORASI BERSAMA</p>
      <h1>${title}</h1>
      <p>${when}</p>
      <p class="unit">Disajikan dalam Rupiah, belum diaudit</p>
    </header>
    ${body}
  </section>`
  const signer = (role: string, name: string) =>
    `<div><p>${role}</p><p class="name">${escapeHtml(name.trim()) || '&nbsp;'}</p></div>`
  const notes = [
    [
      'Dasar penyusunan',
      'Laporan disusun dari mutasi rekening bank Perseroan. Pendapatan dan beban diakui ketika uang diterima atau dibayar. Uang yang dikeluarkan untuk siswa dicatat sebagai piutang, bukan beban.',
    ],
    [
      'Pengakuan margin',
      'Setiap angsuran siswa dibagi menurut kontraknya. Bagian modal mengurangi piutang, sedangkan bagian margin diakui sebagai pendapatan pada saat angsuran diterima.',
    ],
    [
      'Piutang siswa',
      `Sisa modal yang belum kembali sebesar ${annualMoney(report.receivable)}. Margin yang belum diterima tidak dicatat sebagai piutang. Cadangan kerugian piutang belum dibentuk.`,
    ],
    [
      'Dana investor',
      `Dana investor sebesar ${annualMoney(report.investorFunds)} dicatat sebagai kewajiban karena harus dikembalikan. Bagi hasil investor dicatat sebagai beban saat dibayar.`,
    ],
    ...(Math.abs(report.fixedAssets) >= 1
      ? [['Aset tetap', 'Aset tetap disusutkan dengan metode garis lurus selama empat tahun.']]
      : []),
    [
      'Pajak penghasilan',
      'Pajak dicatat sebesar yang sudah dibayar. Pajak yang masih terutang atas tahun buku ini belum dicatat.',
    ],
    [
      'Ekuitas',
      `Modal pemilik yang tercatat sebesar ${annualMoney(report.ownerCapital)} dan saldo laba (rugi) sebesar ${annualMoney(report.retained)}.`,
    ],
  ]

  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<title>${draft ? 'DRAF ' : ''}Laporan Keuangan PT VKB ${report.year}</title><style>
@page{size:A4 portrait;margin:18mm 20mm}
*{box-sizing:border-box;margin:0;padding:0}
body{font:10.5pt/1.5 Arial,Helvetica,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section{break-after:page}section:last-child{break-after:auto}
header{text-align:center;padding-bottom:5mm;margin-bottom:5mm;border-bottom:1.5pt solid #111}
.company{font-weight:700;font-size:13pt}h1{font-size:12pt;margin-top:1mm}
.unit{font-size:9pt;color:#555}
.draft{display:inline-block;margin-bottom:3mm;padding:1mm 4mm;border:1pt solid #b42318;color:#b42318;font-weight:700;font-size:9pt}
table{width:100%;border-collapse:collapse;margin-bottom:7mm}tr{break-inside:avoid}
th{text-align:left;border-bottom:1pt solid #111;padding:1.5mm 0}
td{padding:1.5mm 0;vertical-align:top}
th:not(:first-child),td:not(:first-child){text-align:right;white-space:nowrap;width:38mm;font-variant-numeric:tabular-nums}
.total td{font-weight:700;border-top:.5pt solid #111;padding-bottom:3mm}
.head td{font-weight:700;border-top:1pt solid #111;border-bottom:2.5pt double #111}
h2{font-size:10.5pt;margin-top:4mm}li{margin:0 0 2mm 5mm}
.sign{break-inside:avoid;margin-top:12mm}.sign>div{display:flex;justify-content:space-between;margin-top:5mm;text-align:center}
.sign>div>div{width:65mm}.name{margin-top:24mm;border-top:.75pt solid #111;padding-top:1mm;font-weight:700}
</style></head><body>
${page('LAPORAN LABA RUGI', period, table(PROFIT_LINES))}
${page('LAPORAN POSISI KEUANGAN (NERACA)', `Per ${annualDate(report.asOf)}`, table(ASSET_LINES, 'Aset') + table(CLAIM_LINES, 'Kewajiban dan ekuitas'))}
${page('LAPORAN PERUBAHAN EKUITAS', period, table(EQUITY_LINES))}
${page('LAPORAN ARUS KAS', period, table(CASH_FLOW_LINES))}
${page(
  'CATATAN ATAS LAPORAN KEUANGAN',
  period,
  `${notes.map(([title, text], index) => `<h2>${index + 1}. ${title}</h2><p>${text}</p>`).join('')}
  <div class="sign"><p>........................., ${annualDate(printedAt)}</p>
  <div>${signer('Direktur', director)}${signer('Komisaris', commissioner)}</div></div>`,
)}
${
  draft
    ? page(
        'LEMBAR PEMERIKSAAN',
        'Bukan bagian dari laporan. Selesaikan dulu sebelum laporan ditandatangani.',
        `<ol>${issues.map((issue) => `<li>${escapeHtml(issue)}</li>`).join('')}</ol>`,
      )
    : ''
}
</body></html>`
}
