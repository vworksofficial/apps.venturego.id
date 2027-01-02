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
  taxId = '',
  printedAt,
  logoUrl,
  fontCss = '',
}: {
  /** Tahun laporan lalu tahun pembanding. */
  reports: AnnualReport[]
  /** Hal yang belum beres. Bila ada, seluruh dokumen ditandai draf. */
  issues: string[]
  director: string
  commissioner: string
  taxId?: string
  printedAt: string
  logoUrl: string
  /** Aturan @font-face milik aplikasi, supaya dokumen memakai huruf yang sama. */
  fontCss?: string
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
  const signer = (role: string, name: string) =>
    `<div><p>${role}</p><p class="name">${escapeHtml(name.trim()) || '&nbsp;'}</p></div>`
  const signatures = `<div class="sign"><p>Wonosobo, ${annualDate(printedAt)}</p>
    <div>${signer('Direktur', director)}${signer('Komisaris', commissioner)}</div></div>`
  const pageCount = draft ? 6 : 5
  const page = (number: number, title: string, when: string, body: string) => `<section>
    <div class="strip"></div>
    <header>
      <img alt="VentureGo" src="${escapeHtml(logoUrl)}">
      <p class="company">PT Vworks Kolaborasi Bersama</p>
    </header>
    <main>
      <div class="title"><div><h1>${title}</h1><p>${when}</p></div>
      ${draft ? '<span class="draft">DRAF · belum untuk diserahkan</span>' : ''}</div>
      ${body}
    </main>
    <footer>
      <div><b>Alamat</b>Perum Bumi Dieng Indah 2, Blok G5 No. 2 &amp; 3, RW 4, Andongsili, Kec. Mojotengah, Kab. Wonosobo, Jawa Tengah 56351</div>
      <div><b>Kontak</b>WhatsApp 0812-9227-1274<br>vworksofficial@gmail.com<br>venturego.id</div>
      <div>${taxId.trim() ? `<b>NPWP</b>${escapeHtml(taxId.trim())}<br>` : ''}Halaman ${number} dari ${pageCount}</div>
    </footer>
  </section>`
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
${fontCss}
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font:9.5pt/1.5 'Inter Variable',Arial,sans-serif;color:#0b1533;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section{width:210mm;min-height:296.5mm;display:flex;flex-direction:column;break-after:page}
section:last-child{break-after:auto}
.strip{height:2mm;background:linear-gradient(90deg,#1f55e6 0 94%,#ff5a3c 94%)}
header{display:flex;align-items:center;justify-content:space-between;margin:9mm 18mm 0;padding-bottom:5mm;border-bottom:.5pt solid #e2e6ef}
header img{height:8.5mm;width:auto}
h1,.company{font-family:var(--judul),'Inter Variable',Arial,sans-serif;font-weight:600}
.company{font-size:10.5pt}
main{flex:1;padding:8mm 18mm 6mm}
.title{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm;margin-bottom:6mm}
h1{font-size:16pt;line-height:1.25;letter-spacing:-.01em}
.title p{color:#5d6680;margin-top:1mm}
.draft{flex:none;padding:1mm 3.5mm;border-radius:5mm;background:#fdeceb;color:#c42b1c;font-weight:600;font-size:8pt}
table{width:100%;border-collapse:collapse;margin-bottom:5mm}tr{break-inside:avoid}
th{text-align:left;font-size:8.5pt;font-weight:600;color:#5d6680;border-bottom:.75pt solid #c3c9d6;padding:1.3mm 2.5mm}
td{padding:1.3mm 2.5mm;vertical-align:top;border-bottom:.5pt solid #e9edf5}
th:not(:first-child),td:not(:first-child){text-align:right;white-space:nowrap;width:38mm;font-variant-numeric:tabular-nums}
.total td{font-weight:600;background:#f3f5fa}
.head td{font-weight:700;background:#eaf0fe;border-bottom:0}
h2{font-size:9.5pt;font-weight:600;margin-top:3.5mm}h2+p,li{color:#3b4560}li{margin:0 0 2mm 5mm}
.sign{break-inside:avoid;margin-top:8mm}.sign>div{display:flex;justify-content:space-between;margin-top:3mm}
.sign>div>div{width:68mm}.name{margin-top:21mm;border-top:.75pt solid #0b1533;padding-top:1.5mm;font-weight:600}
footer{display:grid;grid-template-columns:1fr auto auto;gap:10mm;margin:0 18mm;padding:4mm 0 8mm;border-top:.5pt solid #e2e6ef;font-size:7.5pt;line-height:1.5;color:#5d6680}
footer b{display:block;color:#0b1533;font-weight:600}footer div:last-child{text-align:right}
</style></head><body>
${page(1, 'Laporan Laba Rugi', period, table(PROFIT_LINES) + signatures)}
${page(2, 'Laporan Posisi Keuangan (Neraca)', `Per ${annualDate(report.asOf)}`, table(ASSET_LINES, 'Aset') + table(CLAIM_LINES, 'Kewajiban dan ekuitas') + signatures)}
${page(3, 'Laporan Perubahan Ekuitas', period, table(EQUITY_LINES) + signatures)}
${page(4, 'Laporan Arus Kas', period, table(CASH_FLOW_LINES) + signatures)}
${page(
  5,
  'Catatan atas Laporan Keuangan',
  `${period}. Disajikan dalam Rupiah, belum diaudit.`,
  notes.map(([title, text], index) => `<h2>${index + 1}. ${title}</h2><p>${text}</p>`).join('') +
    signatures,
)}
${
  draft
    ? page(
        6,
        'Lembar Pemeriksaan',
        'Bukan bagian dari laporan. Selesaikan dulu sebelum laporan ditandatangani.',
        `<ol>${issues.map((issue) => `<li>${escapeHtml(issue)}</li>`).join('')}</ol>`,
      )
    : ''
}
</body></html>`
}
