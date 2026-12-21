import 'server-only'

import { terbilang } from './terbilang'
import { formatCapitalizedWords } from './text-format'
import {
  ALUMNI_BUSINESS_SECTOR_LABELS,
  buildMurabahahContractNumber,
  calculateAlumniMarginAmount,
  calculateMurabahahFinancials,
  type AlumniBusinessDetails,
  type AlumniBusinessSector,
  type ItemProcurementPlan,
  type MurabahahFinancialPlan,
} from './murabahah-financing'

export type MurabahahDocxInput = {
  application: Record<string, unknown>
  studentSequence: string
  documentDate: Date
  draft: boolean
}

export type MurabahahShariaTerm = {
  term: string
  definition: string
}

export const MURABAHAH_SHARIA_TERMS: MurabahahShariaTerm[] = [
  {
    term: 'Murabahah',
    definition:
      'Akad jual beli barang modal usaha antara PIHAK PERTAMA sebagai Penjual dan PIHAK KEDUA sebagai Pembeli, di mana harga perolehan barang riil (Tsamān) dan keuntungan yang disepakati (Margin/Ribh) dinyatakan secara terbuka sejak awal akad.',
  },
  {
    term: 'Tsamān (Harga Pokok)',
    definition:
      'Harga beli riil barang modal usaha yang dibayarkan kepada penjual/toko sesuai bukti nota atau kuitansi pembelian yang sah (paling banyak sebesar pagu wakalah), disalurkan penuh 100% tanpa potongan administrasi.',
  },
  {
    term: 'Margin (Ribh)',
    definition:
      'Keuntungan jual beli tetap yang disepakati secara terbuka antara PIHAK PERTAMA dan PIHAK KEDUA. Besarnya bersifat tetap dan tidak bertambah karena lamanya waktu atau keterlambatan pembayaran.',
  },
  {
    term: 'Harga Murabahah',
    definition:
      'Total harga jual yang menjadi kewajiban pembayaran PIHAK KEDUA kepada PIHAK PERTAMA, dihitung dengan rumus: Harga Pokok Barang riil sesuai nota (Tsamān) ditambah Keuntungan (Margin/Ribh) pada Berita Acara Ijab Kabul.',
  },
  {
    term: 'Wakalah (Perwakilan)',
    definition:
      'Pemberian kuasa dari PIHAK PERTAMA kepada PIHAK KEDUA sebagai wakil untuk membelanjakan dana pengadaan barang modal usaha kepada penjual/toko pihak ketiga secara amanah atas nama PIHAK PERTAMA.',
  },
  {
    term: 'Qabdh (Penguasaan Barang)',
    definition:
      'Penerimaan dan penguasaan barang modal secara sah setelah dibeli dari penjual yang berhak. Pada Tahap I (Wakalah), barang yang dibeli dimiliki dan dikuasai oleh PIHAK PERTAMA melalui PIHAK KEDUA sebagai wakil; setelah Berita Acara Ijab Kabul (Tahap II) ditandatangani, kepemilikan dan Qabdh beralih penuh kepada PIHAK KEDUA sebagai Pembeli.',
  },
  {
    term: 'Dayn (Utang Jual Beli)',
    definition:
      'Kewajiban pembayaran Harga Murabahah oleh PIHAK KEDUA kepada PIHAK PERTAMA yang timbul dari transaksi jual beli barang riil setelah Berita Acara Ijab Kabul sah ditandatangani, bukan pinjaman uang berbunga.',
  },
  {
    term: 'Taqsith',
    definition:
      'Pembayaran Harga Murabahah secara bertahap atau dicicil setiap bulan sesuai tenor dan jadwal yang ditetapkan pada Berita Acara Ijab Kabul.',
  },
  {
    term: 'Tsabit',
    definition:
      'Tetap dan tidak berubah: total Harga Murabahah yang telah dikunci pada Berita Acara Ijab Kabul tidak bertambah dengan alasan apa pun hingga lunas, termasuk akibat keterlambatan pembayaran.',
  },
  {
    term: 'Mu’sir',
    definition:
      'Pihak yang benar-benar mengalami kesulitan keuangan yang sah (seperti gagal panen, bencana alam, atau sakit berkepanjangan) sehingga tidak mampu membayar tepat waktu; berhak atas musyawarah penjadwalan ulang atau keringanan tanpa denda.',
  },
  {
    term: '’Ibra’',
    definition:
      'Pembebasan sebagian atau seluruh sisa kewajiban oleh PIHAK PERTAMA secara sukarela sebagai kebajikan (misalnya saat pelunasan dipercepat), tanpa menjadi syarat yang diperjanjikan dalam akad.',
  },
  {
    term: 'Penundukan Diri Sukarela',
    definition:
      'Persetujuan sadar dan sukarela dari PIHAK KEDUA (termasuk pihak beragama selain Islam sesuai Penjelasan Pasal 49 UU No. 3 Tahun 2006) untuk mengikatkan diri secara sah pada akad jual beli berprinsip syariah serta domisili hukum yang disepakati.',
  },
]

const RELIGION_LABELS: Record<string, string> = {
  ISLAM: 'Islam',
  PROTESTANT: 'Kristen Protestan',
  CATHOLIC: 'Katolik',
  HINDU: 'Hindu',
  BUDDHIST: 'Buddha',
  CONFUCIAN: 'Konghucu',
}

const APPENDIX_DOCUMENTS = [
  'Akta Kelahiran',
  'Kartu Keluarga',
  'Ijazah SD/MI',
  'Ijazah SMP/MTs/SLTP',
  'Ijazah SMA/MA/SLTA',
  'Dokumen lain (jika ada)',
]

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const rp = (amount: number) => Math.max(0, Math.round(amount || 0)).toLocaleString('id-ID')

const rpWords = (amount: number) =>
  `Rp${rp(amount)} (${terbilang(Math.max(0, Math.round(amount || 0))).toLowerCase()} rupiah)`

const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const formatLongDate = (date: Date, timeZone: 'Asia/Jakarta' | 'UTC'): string =>
  new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date)

const formatWeekday = (date: Date): string =>
  new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' }).format(date)

const getJakartaYmd = (date: Date): { year: number; month: number; day: number; iso: string } => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).formatToParts(date)
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear())
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate())
  return {
    year,
    month,
    day,
    iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  }
}

const formatIsoDate = (value: string): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return formatLongDate(date, 'UTC')
}

type RunSpec = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  color?: string
  size?: number
}

const runXml = ({ text, bold, italic, underline, color = '1a1a1a', size = 16 }: RunSpec) =>
  `<w:r><w:rPr><w:rFonts w:ascii="Raleway" w:cs="Raleway" w:eastAsia="Raleway" w:hAnsi="Raleway"/>${bold ? '<w:b/><w:bCs/>' : '<w:b w:val="0"/><w:bCs w:val="0"/>'}${italic ? '<w:i/><w:iCs/>' : '<w:i w:val="0"/><w:iCs w:val="0"/>'}${underline ? '<w:u w:val="single"/>' : '<w:u w:val="none"/>'}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl w:val="0"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`

const paraXml = (
  runs: RunSpec[],
  options: {
    align?: 'left' | 'center' | 'right' | 'both'
    before?: number
    after?: number
    line?: number
    keepNext?: boolean
    pageBreakBefore?: boolean
    style?: string
    topBorder?: string
    shd?: string
    indLeft?: number
    indHanging?: number
    indFirstLine?: number
    tabs?: number[]
    numId?: number
    ilvl?: number
  } = {},
) => {
  const {
    align = 'both',
    before = 0,
    after = 80,
    line = 276,
    keepNext,
    pageBreakBefore,
    style,
    topBorder,
    shd,
    indLeft,
    indHanging,
    indFirstLine,
    tabs,
    numId,
    ilvl,
  } = options
  const pStyle = style ? `<w:pStyle w:val="${style}"/>` : ''
  const keep = keepNext ? '<w:keepNext w:val="1"/>' : ''
  const pBreak = pageBreakBefore ? '<w:pageBreakBefore w:val="1"/>' : ''
  const numPr =
    numId !== undefined
      ? `<w:numPr><w:ilvl w:val="${ilvl ?? 0}"/><w:numId w:val="${numId}"/></w:numPr>`
      : ''
  const tabsXml =
    tabs && tabs.length > 0
      ? `<w:tabs>${tabs.map((pos) => `<w:tab w:val="left" w:leader="none" w:pos="${pos}"/>`).join('')}</w:tabs>`
      : ''
  const bdrXml =
    topBorder || shd
      ? `<w:pBdr>${topBorder ? `<w:top w:color="${topBorder}" w:space="0" w:sz="6" w:val="single"/>` : ''}${shd ? `<w:bottom w:color="${shd}" w:space="0" w:sz="6" w:val="single"/>` : ''}</w:pBdr>`
      : ''
  const shdXml = shd ? `<w:shd w:fill="${shd}" w:val="clear"/>` : ''
  const indAttrs = [
    indLeft !== undefined ? `w:left="${indLeft}"` : '',
    indHanging !== undefined ? `w:hanging="${indHanging}"` : '',
    indFirstLine !== undefined ? `w:firstLine="${indFirstLine}"` : '',
  ]
    .filter(Boolean)
    .join(' ')
  const indXml = indAttrs ? `<w:ind ${indAttrs}/>` : ''

  return `<w:p><w:pPr>${pStyle}${keep}${pBreak}${numPr}${tabsXml}${bdrXml}${shdXml}<w:spacing w:after="${after}" w:before="${before}" w:line="${line}" w:lineRule="auto"/>${indXml}<w:jc w:val="${align}"/></w:pPr>${runs.map(runXml).join('')}</w:p>`
}

const sectionBannerXml = (tag: string, title: string, pageBreakBefore = false) =>
  paraXml([{ text: tag, bold: true, color: 'ffffff', size: 20 }], {
    align: 'center',
    style: 'Heading1',
    keepNext: true,
    pageBreakBefore,
    before: pageBreakBefore ? 0 : 280,
    after: 160,
    topBorder: '1b936f',
    shd: '1b936f',
  }) +
  paraXml([{ text: title, bold: true, size: 16 }], {
    align: 'center',
    keepNext: true,
    before: 60,
    after: 200,
  })

const pasalHeaderXml = (number: number, title: string) =>
  paraXml([{ text: `Pasal ${number}`, bold: true, size: 20 }], {
    align: 'center',
    style: 'Heading2',
    keepNext: true,
    before: 280,
    after: 40,
    topBorder: '1b936f',
  }) +
  paraXml([{ text: title, bold: true, size: 16 }], {
    align: 'center',
    keepNext: true,
    before: 0,
    after: 150,
  })

const kvLineXml = (
  label: string,
  value: string,
  options?: { numId?: number; boldValue?: boolean },
) => {
  const isFirst = options?.numId !== undefined
  const tabPos = 4000
  return `<w:p><w:pPr>${
    isFirst ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${options.numId}"/></w:numPr>` : ''
  }<w:tabs>${isFirst ? '<w:tab w:val="left" w:leader="none" w:pos="720"/>' : ''}<w:tab w:val="left" w:leader="none" w:pos="${tabPos}"/></w:tabs><w:spacing w:after="30" w:before="0" w:line="276" w:lineRule="auto"/><w:ind w:left="${isFirst ? 720 : tabPos}" w:hanging="${isFirst ? 360 : 3280}"/><w:jc w:val="left"/></w:pPr>${runXml({ text: label })}<w:r><w:tab/></w:r>${runXml({ text: `: ${value}`, bold: options?.boldValue })}</w:p>`
}

const tableCellXml = (
  widthDxa: number,
  contentXml: string,
  options: {
    fill?: string
    vAlign?: 'top' | 'center'
    noBorders?: boolean
    marTop?: number
    marSide?: number
    colSpan?: number
  } = {},
) => {
  const borderXml = options.noBorders
    ? ['top', 'left', 'bottom', 'right'].map((s) => `<w:${s} w:val="nil"/>`).join('')
    : ['top', 'left', 'bottom', 'right']
        .map((s) => `<w:${s} w:color="000000" w:space="0" w:sz="8" w:val="single"/>`)
        .join('')
  const shdXml = options.fill ? `<w:shd w:fill="${options.fill}" w:val="clear"/>` : ''
  const spanXml = options.colSpan ? `<w:gridSpan w:val="${options.colSpan}"/>` : ''
  const marTop = options.marTop ?? 85
  const marSide = options.marSide ?? 125
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${spanXml}<w:tcBorders>${borderXml}</w:tcBorders>${shdXml}<w:tcMar><w:top w:w="${marTop}" w:type="dxa"/><w:left w:w="${marSide}" w:type="dxa"/><w:bottom w:w="${marTop}" w:type="dxa"/><w:right w:w="${marSide}" w:type="dxa"/></w:tcMar><w:vAlign w:val="${options.vAlign ?? 'center'}"/></w:tcPr>${contentXml}</w:tc>`
}

const fixedTableXml = (
  colWidths: number[],
  rowsXml: string[],
  options: { indentLeft?: number; noBorders?: boolean } = {},
) => {
  const totalW = colWidths.reduce((s, w) => s + w, 0)
  const bordersXml = options.noBorders
    ? ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
        .map((s) => `<w:${s} w:val="nil"/>`)
        .join('')
    : ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
        .map((s) => `<w:${s} w:color="000000" w:space="0" w:sz="4" w:val="single"/>`)
        .join('')
  const indXml = options.indentLeft ? `<w:tblInd w:w="${options.indentLeft}" w:type="dxa"/>` : ''
  const gridXml = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:jc w:val="left"/>${indXml}<w:tblBorders>${bordersXml}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${gridXml}</w:tblGrid>${rowsXml.join('')}</w:tbl>`
}

const draftNoticeBoxXml = () =>
  `<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="9638"/><w:tblBorders><w:top w:val="single" w:color="F0A040" w:sz="8"/><w:left w:val="single" w:color="F0A040" w:sz="8"/><w:bottom w:val="single" w:color="F0A040" w:sz="8"/><w:right w:val="single" w:color="F0A040" w:sz="8"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="9638"/></w:tblGrid><w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="9638"/><w:shd w:fill="FFF4E8" w:val="clear"/><w:tcMar><w:top w:type="dxa" w:w="90"/><w:left w:type="dxa" w:w="130"/><w:bottom w:type="dxa" w:w="90"/><w:right w:type="dxa" w:w="130"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>${paraXml(
    [
      { text: 'Draft untuk ditinjau PIHAK KEDUA.', bold: true, size: 14 },
      {
        text: ' Kirimkan draft ini minimal 1–2 hari kerja sebelum penandatanganan agar PIHAK KEDUA sempat membaca dan membandingkan ringkasan angka. Pastikan identitas KTP, rincian barang modal (jenis, jumlah, spesifikasi/merek, nama penjual/toko pihak ketiga), dan tempat tanda tangan sudah terisi lengkap.',
        size: 14,
      },
    ],
    { align: 'both', after: 0 },
  )}</w:tc></w:tr></w:tbl>`

const blankParas = (count: number) =>
  Array.from({ length: count }, () => '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>').join('')

const formatItemNarrative = (item: ItemProcurementPlan, draft: boolean): string => {
  const rawName = readText(item.itemName)
  const isLand = /\b(tanah|lahan|kavling|kebun|sawah|bidang|shm|shgb|skt|sertifikat)\b/i.test(
    `${rawName} ${readText(item.specification)}`,
  )
  const name = rawName
    ? formatCapitalizedWords(rawName)
    : draft
      ? '(wajib dilengkapi: nama/jenis objek)'
      : '—'
  const qty = readText(item.quantity) || (draft ? '(wajib dilengkapi: jumlah & satuan)' : '—')
  const spec =
    readText(item.specification) ||
    (draft ? '(wajib dilengkapi: spesifikasi/ukuran/alas hak)' : '—')
  const rawSupplier = readText(item.supplierName)
  const supplier = rawSupplier
    ? formatCapitalizedWords(rawSupplier)
    : draft
      ? isLand
        ? '(wajib dilengkapi: nama penjual/pemilik hak yang sah)'
        : '(wajib dilengkapi: nama toko/penjual pihak ketiga yang sah)'
      : '—'
  const proofPhrase = isLand
    ? 'berdasarkan AJB PPAT/bukti pengalihan hak yang sah dan kuitansi bermeterai'
    : 'berdasarkan nota/kuitansi pembelian riil'
  const sellerPhrase = isLand ? 'penjual/pemilik hak yang sah' : 'penjual/pihak ketiga yang sah'
  return `${name} sebanyak ${qty}, spesifikasi/ukuran: ${spec}, dibeli dari ${sellerPhrase}: ${supplier}, dengan pagu harga perolehan paling banyak Rp${rp(item.estimatedCost)} ${proofPhrase}.`
}

/**
 * Resolve & build complete OOXML body and numbering additions for Paket Gabungan
 * Akad Wakalah Pengadaan & Murabahah Modal Usaha, matched visually to VentureGo's
 * official Wakalah bil Ujrah & Jualah templates and aligned with Syariah & UU 3/2006.
 */
export function buildMurabahahDocumentParts(input: MurabahahDocxInput): {
  bodyContentXml: string
  documentNumber: string
  extraNumberingXml: string
} {
  const { application, studentSequence, documentDate, draft } = input
  const storedPlan = (application.financialPlan ?? {}) as Record<string, unknown>
  const personal = (application.personalDetails ?? {}) as Record<string, unknown>
  const business = (application.alumniBusinessDetails ?? {}) as Partial<AlumniBusinessDetails>

  const destinationCode = readText(application.destination) === 'TURKEY' ? 'TUR' : 'JPN'
  const seqNumber = Number(studentSequence) || 1
  const customContractNumber = readText(storedPlan.contractNumber)
  const documentNumber =
    customContractNumber || buildMurabahahContractNumber(seqNumber, destinationCode, documentDate)
  const displayContractNumber = draft ? `DRAFT — ${documentNumber}` : documentNumber

  const applicantName = formatCapitalizedWords(readText(application.applicantName)) || 'Pemohon'
  const birthPlace = formatCapitalizedWords(readText(personal.birthPlace))
  const birthDateRaw = readText(personal.birthDate)
  const birthDateFmt = formatIsoDate(birthDateRaw) ?? birthDateRaw
  const birthPlaceAndDate = [birthPlace, birthDateFmt].filter(Boolean).join(', ') || '-'
  const address =
    formatCapitalizedWords(
      readText(personal.idCardAddress) ||
        readText(personal.domicileAddress) ||
        readText(personal.address) ||
        readText(business.businessAddress),
    ) || '-'
  const religionKey = readText(personal.religion)
  const religion = RELIGION_LABELS[religionKey] ?? (religionKey || 'Islam')
  const isMuslim = !religionKey || religionKey === 'ISLAM'
  const ktpNumber = readText(personal.idCardNumber) || readText(application.idCardNumber) || '-'
  const phone = readText(application.phone) || '-'

  const storedPricingStatus = readText(storedPlan.pricingStatus).toUpperCase() || 'ESTIMATED'
  const rawPrincipal = Number(storedPlan.principal) || 0
  const rawDownPayment = Math.max(0, Number(storedPlan.downPaymentAmount) || 0)
  const rawTenor = Number(storedPlan.tenorMonths) || 12
  const rawMargin =
    storedPricingStatus === 'ESTIMATED'
      ? calculateAlumniMarginAmount(rawPrincipal, rawTenor)
      : Number(storedPlan.marginAmount) || calculateAlumniMarginAmount(rawPrincipal, rawTenor)

  // Pastikan tanggal angsuran pertama minimal bulan berikutnya setelah tanggal akad (hindari tgl 25 bulan berjalan)
  const docYmd = getJakartaYmd(documentDate)
  const minYear = docYmd.month === 12 ? docYmd.year + 1 : docYmd.year
  const minMonth = docYmd.month === 12 ? 1 : docYmd.month + 1
  const minIso = `${minYear}-${String(minMonth).padStart(2, '0')}-25`
  const storedFirstPay = readText(storedPlan.firstPaymentDate)
  const validFirstPaymentDate =
    storedFirstPay && /^\d{4}-\d{2}-\d{2}$/.test(storedFirstPay) && storedFirstPay >= minIso
      ? storedFirstPay
      : undefined

  const rawItems = Array.isArray(storedPlan.itemProcurementPlan)
    ? (storedPlan.itemProcurementPlan as ItemProcurementPlan[])
    : []

  // Paket Gabungan Murabahah: tidak ada pemotongan biaya administrasi 3%; dana wakalah = 100% pagu Tsamān.
  const calculated = calculateMurabahahFinancials({
    principal: rawPrincipal,
    downPaymentAmount: rawDownPayment,
    marginAmount: rawMargin,
    tenorMonths: rawTenor,
    adminFeePercentage: 0,
    startDate: docYmd.iso,
    firstPaymentDate: validFirstPaymentDate,
    itemProcurementPlan: rawItems,
  })

  const plan: MurabahahFinancialPlan = {
    ...calculated,
    ...(storedPricingStatus !== 'ESTIMATED' && typeof storedPlan.totalObligation === 'number'
      ? { totalObligation: storedPlan.totalObligation }
      : {}),
    ...(storedPricingStatus !== 'ESTIMATED' && typeof storedPlan.monthlyInstallment === 'number'
      ? { monthlyInstallment: storedPlan.monthlyInstallment }
      : {}),
  }

  const p = plan.principal
  const downPayment = Math.max(0, plan.downPaymentAmount ?? rawDownPayment)
  const totalAsset = plan.totalAssetCost ?? p + downPayment
  const hasDownPayment = downPayment > 0
  const margin = plan.marginAmount
  const total = plan.totalObligation
  const monthly = plan.monthlyInstallment
  const tenor = plan.tenorMonths
  const marginPctLabel =
    p > 0
      ? `${Number(((margin / p) * 100).toFixed(1)).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
      : '0%'
  const monthlyFlatRateLabel =
    p > 0 && tenor > 0
      ? `${Number((((margin / p) * 100) / tenor).toFixed(2)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
      : '0%'

  const items: ItemProcurementPlan[] =
    rawItems.length > 0
      ? rawItems
      : [
          {
            itemName: '',
            quantity: '',
            specification: '',
            supplierName: '',
            estimatedCost: p,
          },
        ]

  const isLandObject = items.some((item) =>
    /\b(tanah|lahan|kavling|kebun|sawah|bidang|shm|shgb|skt|sertifikat)\b/i.test(
      `${readText(item.itemName)} ${readText(item.specification)}`,
    ),
  )
  const proofDocShort = isLandObject ? 'bukti pengalihan hak yang sah' : 'nota/kuitansi'
  const proofDocSimple = isLandObject
    ? 'Akta Jual Beli (AJB) PPAT/bukti pengalihan hak yang sah dan kuitansi bermeterai'
    : 'nota/kuitansi pembelian riil'
  const proofDocFull = isLandObject
    ? 'Akta Jual Beli (AJB) di hadapan PPAT/Notaris atau bukti pengalihan hak atas tanah yang sah sesuai ketentuan hukum pertanahan beserta kuitansi bermeterai dan dokumen alas hak (SHM/SHGB/SKT)'
    : 'nota/kuitansi pembelian riil dari penjual pihak ketiga yang sah'
  const sellerColumnTitle = isLandObject
    ? 'Penjual / Pemilik Hak yang Sah'
    : 'Penjual / Supplier Pihak Ketiga'
  const sellerFormLabel = isLandObject
    ? 'Nama Penjual / Pemilik Hak (sesuai AJB/Bukti Sah)'
    : 'Nama Penjual / Toko (sesuai Nota)'
  const photoProofLabel = isLandObject
    ? 'foto lokasi/batas tanah serta salinan dokumen alas hak'
    : 'foto barang modal'

  const businessName =
    formatCapitalizedWords(readText(business.businessName)) || 'Usaha Mandiri Alumni'
  const businessSectorKey = readText(business.businessSector) as AlumniBusinessSector
  const businessSector =
    ALUMNI_BUSINESS_SECTOR_LABELS[businessSectorKey] ?? (businessSectorKey || '-')
  const businessLocation = [
    formatCapitalizedWords(readText(business.businessAddress)),
    formatCapitalizedWords(readText(business.businessCity)),
    formatCapitalizedWords(readText(business.businessProvince)),
  ]
    .filter(Boolean)
    .join(', ')

  const bankInfo = business.disbursementBank
  const disbursementAccountText =
    bankInfo && bankInfo.bankName && bankInfo.accountNumber
      ? `${bankInfo.bankName} No. Rek ${bankInfo.accountNumber} a.n. ${formatCapitalizedWords(bankInfo.accountHolderName) || applicantName}`
      : `rekening resmi atas nama ${applicantName}`

  const dayName = formatWeekday(documentDate)
  const dateLong = formatLongDate(documentDate, 'Asia/Jakarta')

  // Independent numIds: 4..10 for Pasals 1..7, and 12..18 for Pasals 8..14
  const pasalNumId = (pasal: number) => (pasal <= 7 ? pasal + 3 : pasal + 4)
  const clause = (numId: number, runs: RunSpec[]) =>
    paraXml(runs, {
      align: 'both',
      numId,
      ilvl: 0,
      indLeft: 740,
      indHanging: 380,
      after: 80,
    })
  const subClause = (numId: number, runs: RunSpec[]) =>
    paraXml(runs, {
      align: 'both',
      numId,
      ilvl: 1,
      indLeft: 1120,
      indHanging: 360,
      after: 60,
    })

  // ── Header Title & Opening ──
  const parts: string[] = []
  parts.push(
    paraXml([{ text: 'PERJANJIAN KERJASAMA', bold: true, underline: true, size: 32 }], {
      align: 'center',
      before: 100,
      after: 40,
    }),
  )
  parts.push(
    paraXml(
      [
        {
          text: 'Wakalah Pengadaan & Murabahah Modal Usaha',
          italic: true,
          color: '2fa27d',
          size: 22,
        },
      ],
      {
        align: 'center',
        before: 0,
        after: 40,
      },
    ),
  )
  parts.push(
    paraXml([{ text: `No. ${displayContractNumber}` }], {
      align: 'center',
      before: 0,
      after: 180,
    }),
  )
  if (draft) {
    parts.push(draftNoticeBoxXml())
    parts.push(paraXml([], { before: 0, after: 0, line: 120 }))
  }

  if (isMuslim) {
    parts.push(
      paraXml(
        [
          {
            text: '“...... hai orang-orang yang beriman, janganlah kalian saling memakan (mengambil) harta sesamamu dengan jalan batil kecuali dengan jalan perniagaan yang berlaku dengan sukarela diantaramu....”',
            italic: true,
          },
        ],
        { align: 'center', after: 20 },
      ),
    )
    parts.push(paraXml([{ text: '(QS. An-Nisa’ [4]: 29)' }], { align: 'center', after: 180 }))
    parts.push(
      paraXml(
        [
          {
            text: 'Dengan berlindung kepada Allah SWT dan senantiasa memohon rahmat-Nya, akad ini dibuat dan ditandatangani pada:',
          },
        ],
        { align: 'both', keepNext: true, after: 60 },
      ),
    )
  } else {
    parts.push(
      paraXml(
        [
          {
            text: 'Prinsip Perniagaan Usaha: Transaksi ini dilandasi keterbukaan harga, kerelaan bersama (’an taradhin), dan keadilan tanpa merugikan salah satu pihak.',
            italic: true,
          },
        ],
        { align: 'center', after: 160 },
      ),
    )
    parts.push(
      paraXml(
        [
          {
            text: 'Dengan memohon rahmat Tuhan Yang Maha Esa, perjanjian ini dibuat dan ditandatangani secara sadar dan sukarela pada:',
          },
        ],
        { align: 'both', keepNext: true, after: 60 },
      ),
    )
  }

  const openRows = [
    ['Hari', dayName],
    ['Tanggal', dateLong],
    [
      'Tempat / Cara',
      'Kantor PT Vworks Kolaborasi Bersama (Kabupaten Wonosobo, Jawa Tengah) atau penandatanganan jarak jauh secara elektronik sesuai domisili masing-masing pihak',
    ],
  ].map(
    ([lbl, val]) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        1500,
        paraXml([{ text: lbl, size: 16 }], { align: 'left', after: 0 }),
        { noBorders: true, vAlign: 'top', marTop: 20, marSide: 0 },
      )}${tableCellXml(260, paraXml([{ text: ':', size: 16 }], { align: 'left', after: 0 }), {
        noBorders: true,
        vAlign: 'top',
        marTop: 20,
        marSide: 0,
      })}${tableCellXml(
        7878,
        paraXml([{ text: val, bold: lbl !== 'Tempat / Cara', size: 16 }], {
          align: 'both',
          after: 0,
        }),
        { noBorders: true, vAlign: 'top', marTop: 20, marSide: 0 },
      )}</w:tr>`,
  )
  parts.push(fixedTableXml([1500, 260, 7878], openRows, { noBorders: true }))

  parts.push(
    paraXml([{ text: 'Kami yang bertanda tangan di bawah ini:' }], {
      align: 'both',
      before: 100,
      after: 80,
      keepNext: true,
    }),
  )

  // Party 1 — Single legal entity name & Director authority per Anggaran Dasar PT
  parts.push(
    kvLineXml('Nama Perusahaan', 'PT Vworks Kolaborasi Bersama', {
      numId: 11,
      boldValue: true,
    }),
  )
  parts.push(
    kvLineXml(
      'Alamat',
      'Perum Bumi Dieng Indah 2 blok G5 no. 2 & 3, RW 4, Andongsili, Kec. Mojotengah, Kabupaten Wonosobo, Jawa Tengah 56351',
    ),
  )
  parts.push(kvLineXml('Nama Penanggung Jawab', 'Adam Doni Mauladi, S.T.', { boldValue: true }))
  parts.push(
    kvLineXml(
      'Jabatan / Kewenangan',
      'Direktur PT Vworks Kolaborasi Bersama (sesuai Anggaran Dasar Perseroan)',
    ),
  )
  parts.push(kvLineXml('No. KTP', '3307100507990001'))
  parts.push(kvLineXml('Nomor HP', '082213072665'))
  parts.push(
    paraXml(
      [
        {
          text: 'Dalam hal ini bertindak dalam jabatannya selaku Direktur untuk dan atas nama ',
        },
        { text: 'PT Vworks Kolaborasi Bersama', bold: true },
        { text: ' (pengelola program ' },
        { text: 'Vworks Student Venture', italic: true },
        { text: ' / ' },
        { text: 'VentureGo', italic: true },
        { text: '), selanjutnya disebut ' },
        { text: 'PIHAK PERTAMA', bold: true },
        { text: '.' },
      ],
      { align: 'both', before: 80, after: 140 },
    ),
  )

  // Party 2
  parts.push(kvLineXml('Nama Pembeli', applicantName, { numId: 11, boldValue: true }))
  parts.push(kvLineXml('Tempat dan Tanggal Lahir', birthPlaceAndDate))
  parts.push(kvLineXml('Alamat', address))
  parts.push(kvLineXml('Agama', religion))
  parts.push(kvLineXml('No. KTP', ktpNumber))
  parts.push(kvLineXml('Nomor HP', phone))
  parts.push(
    paraXml(
      [
        {
          text: 'Dalam hal ini bertindak untuk dan atas nama diri sendiri selaku Pembeli, selanjutnya disebut ',
        },
        { text: 'PIHAK KEDUA', bold: true },
        { text: '.' },
      ],
      { align: 'both', before: 80, after: 140 },
    ),
  )

  parts.push(
    paraXml(
      [
        {
          text: 'Kedua pihak menerangkan bahwa telah membaca, memahami penjelasan struktur transaksi dua tahap serta ringkasan perbandingan angka jual beli barang modal, dan sepakat mengadakan perjanjian dengan syarat dan ketentuan berikut.',
        },
      ],
      { align: 'both', after: 120 },
    ),
  )

  // ── BAGIAN I: PENJELASAN ISTILAH SYARIAH ──
  parts.push(sectionBannerXml('BAGIAN I', 'PENJELASAN ISTILAH SYARIAH'))
  parts.push(
    paraXml(
      [
        { text: 'Sebagai bagian dari prinsip ' },
        { text: '’an taradhin', italic: true },
        { text: ' (kerelaan atas dasar pemahaman yang cukup), ' },
        { text: 'PIHAK KEDUA', bold: true },
        {
          text: ' (termasuk apabila beragama selain Islam) menyatakan telah diberi penjelasan, memahami prinsip syariah yang berlaku pada akad jual beli ini, dan menyetujui istilah-istilah berikut sebelum menandatangani:',
        },
      ],
      { align: 'both', keepNext: true, after: 140 },
    ),
  )

  const termRows = MURABAHAH_SHARIA_TERMS.map(
    (entry) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        2700,
        paraXml([{ text: entry.term, bold: true, italic: true, color: '1b7f62', size: 15 }], {
          align: 'left',
          after: 0,
        }),
        { fill: 'e6f4ee', vAlign: 'center' },
      )}${tableCellXml(
        6938,
        paraXml([{ text: entry.definition, size: 15 }], { align: 'both', after: 0 }),
        { vAlign: 'center' },
      )}</w:tr>`,
  )
  parts.push(fixedTableXml([2700, 6938], termRows))

  // ── BAGIAN II: ISI PERJANJIAN ──
  parts.push(sectionBannerXml('BAGIAN II', 'ISI PERJANJIAN'))
  parts.push(
    paraXml(
      [
        {
          text: 'Selanjutnya kedua pihak bersepakat melaksanakan kerjasama pengadaan dan jual beli barang modal usaha secara dua tahap (Akad Wakalah Pengadaan dan Berita Acara Ijab Kabul Murabahah) dengan ketentuan sebagai berikut:',
        },
      ],
      { align: 'both', after: 60 },
    ),
  )

  // Pasal 1 — Pengantar Paket Akad Gabungan
  const n1 = pasalNumId(1)
  parts.push(pasalHeaderXml(1, 'PENGANTAR PAKET AKAD (WAKALAH PENGADAAN DAN MURABAHAH)'))
  parts.push(
    clause(n1, [
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' dan ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' sepakat mengadakan Perjanjian Kerjasama Pengadaan dan Jual Beli Barang Modal Usaha berprinsip Syariah dalam dua tahap yang saling berhubungan namun terpisah hukumnya, yaitu ',
      },
      { text: 'Tahap I: Akad Wakalah Pengadaan Barang', bold: true },
      { text: ' dan ' },
      { text: 'Tahap II: Akad Jual Beli Murabahah melalui Berita Acara Ijab Kabul', bold: true },
      { text: '.' },
    ]),
  )
  parts.push(
    clause(n1, [
      { text: 'Pada Tahap I (' },
      { text: 'Wakalah', italic: true },
      { text: '), ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' mewakilkan kepada ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' untuk membelikan barang modal usaha riil dari penjual pihak ketiga yang sah untuk dan atas nama ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: '.' },
    ]),
  )
  parts.push(
    clause(n1, [
      { text: 'Pada Tahap II (' },
      { text: 'Murabahah', italic: true },
      { text: '), setelah barang modal usaha benar-benar dibeli dan dikuasai oleh ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' melalui wakilnya (' },
      { text: 'Qabdh', italic: true },
      { text: '), ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' menjual barang tersebut kepada ' },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' sebesar Harga Perolehan riil sesuai nota (' },
      { text: 'Tsamān', italic: true },
      { text: ') ditambah Keuntungan (' },
      { text: 'Margin/Ribh', italic: true },
      { text: ') yang disepakati, untuk dilunasi secara angsuran (' },
      { text: 'Taqsith', italic: true },
      { text: ').' },
    ]),
  )

  // Pasal 2 — Objek Barang Modal & Larangan Bay' al-'Inah
  const n2 = pasalNumId(2)
  parts.push(pasalHeaderXml(2, 'OBJEK BARANG MODAL USAHA DAN LARANGAN TRANSAKSI REKAYASA'))
  parts.push(
    clause(n2, [
      { text: 'Untuk keperluan pengembangan usaha ' },
      { text: `${businessName}`, bold: true },
      {
        text: ` (sektor ${businessSector}${businessLocation ? `, beralamat di ${businessLocation}` : ''}), `,
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' mengajukan pengadaan objek barang modal usaha sebagai berikut:' },
    ]),
  )
  for (const item of items) {
    parts.push(subClause(n2, [{ text: formatItemNarrative(item, draft) }]))
  }
  parts.push(
    clause(n2, [
      {
        text: `Objek pada ayat (1) wajib berupa barang atau aset riil yang dibeli dari ${isLandObject ? 'penjual/pemilik hak' : 'penjual/pemasok'} pihak ketiga yang independen dan dapat dibuktikan dengan ${proofDocFull}. `,
      },
      { text: 'Dilarang keras', bold: true },
      {
        text: ' menggunakan dana wakalah untuk membeli barang, tanah, atau aset yang sudah dimiliki sendiri oleh ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ', keluarga inti, maupun pihak terafiliasi secara rekayasa (' },
      { text: 'bay’ al-‘inah', bold: true, italic: true },
      { text: ').' },
    ]),
  )
  if (isLandObject) {
    parts.push(
      clause(n2, [
        {
          text: 'Khusus objek berupa tanah/lahan, proses peralihan hak wajib dilaksanakan sesuai ketentuan hukum pertanahan yang berlaku di Indonesia (termasuk pembuatan Akta Jual Beli di hadapan PPAT/Notaris atau bukti pengalihan hak yang sah lainnya) dan verifikasi status alas hak bebas sengketa sebelum ',
        },
        { text: 'Berita Acara Ijab Kabul (Lampiran D)', bold: true },
        { text: ' ditandatangani.' },
      ]),
    )
  }
  parts.push(
    clause(
      n2,
      hasDownPayment
        ? [
            { text: 'Pagu maksimal total harga perolehan objek (' },
            { text: 'Tsamān Objek Maksimal', italic: true },
            { text: ') adalah ' },
            { text: `paling banyak ${rpWords(totalAsset)}`, bold: true },
            { text: ', yang terdiri atas ' },
            {
              text: `Dana Partisipasi Pembeli / Uang Muka Titipan Pembelian dari PIHAK KEDUA sebesar ${rpWords(downPayment)}`,
              bold: true,
            },
            { text: ' (tidak dikenai margin) dan porsi pembiayaan ' },
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ` paling banyak ${rpWords(p)}.` },
            {
              text: ' Nilai akhir Harga Pokok Murabahah wajib mengikuti total nota/kuitansi pembelian riil dikurangi ',
            },
            { text: 'Dana Partisipasi Pembeli', italic: true },
            { text: ' pada ' },
            { text: 'Lampiran D (Berita Acara Ijab Kabul)', bold: true },
            { text: ', sesuai ketentuan Pasal 3.' },
          ]
        : [
            { text: 'Pagu maksimal pengadaan barang modal (' },
            { text: 'Tsamān Maksimal', italic: true },
            { text: ') yang disiapkan ' },
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ' adalah sebesar ' },
            { text: `${rpWords(p)}`, bold: true },
            {
              text: '. Nilai akhir Harga Pokok wajib mengikuti total nota/kuitansi pembelian riil yang diverifikasi pada ',
            },
            { text: 'Lampiran D (Berita Acara Ijab Kabul)', bold: true },
            { text: ', sesuai ketentuan Pasal 3.' },
          ],
    ),
  )

  // Pasal 3 — Wakalah Pengadaan, Tenggat Nota (fleksibel luar daerah), & Sisa Dana
  const n3 = pasalNumId(3)
  parts.push(pasalHeaderXml(3, 'WAKALAH PENGADAAN, BUKTI PEMBELIAN, DAN SISA DANA'))
  parts.push(
    clause(
      n3,
      hasDownPayment
        ? [
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ' menunjuk ' },
            { text: 'PIHAK KEDUA', bold: true },
            { text: ' sebagai wakil (' },
            { text: 'Wakalah', italic: true },
            {
              text: ') untuk membeli objek pada Pasal 2 seharga paling banyak ',
            },
            { text: rpWords(totalAsset), bold: true },
            { text: ' untuk dan atas nama ' },
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ' menggunakan penggabungan ' },
            {
              text: `dana wakalah dari PIHAK PERTAMA sebesar ${rpWords(p)} (100% tanpa potongan biaya administrasi)`,
              bold: true,
            },
            {
              text: ' yang ditransfer (diutamakan langsung ke rekening penjual pihak ketiga apabila memungkinkan, atau melalui ',
            },
            { text: disbursementAccountText },
            { text: ' selaku wakil) bersama ' },
            {
              text: `Dana Partisipasi Pembeli / Uang Muka Titipan Pembelian dari PIHAK KEDUA sebesar ${rpWords(downPayment)}`,
              bold: true,
            },
            {
              text: ' yang digabungkan sebelum transaksi jual beli dengan penjual dilakukan (bukan pelunasan utang atas transaksi lama yang telah terjadi).',
            },
          ]
        : [
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ' menunjuk ' },
            { text: 'PIHAK KEDUA', bold: true },
            { text: ' sebagai wakil (' },
            { text: 'Wakalah', italic: true },
            { text: ') untuk menerima dana pengadaan penuh 100% sebesar pagu maksimal ' },
            { text: rpWords(p), bold: true },
            {
              text: ' tanpa potongan biaya administrasi apa pun (diutamakan transfer langsung ke rekening penjual pihak ketiga apabila memungkinkan, atau melalui ',
            },
            { text: disbursementAccountText },
            {
              text: ' selaku wakil) guna membelanjakan barang modal pada Pasal 2 atas nama PIHAK PERTAMA.',
            },
          ],
    ),
  )
  parts.push(
    clause(n3, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ` wajib menyerahkan ${proofDocSimple} serta ${photoProofLabel} kepada `,
      },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' paling lambat ' },
      {
        text: isLandObject ? '30 (tiga puluh) hari kerja' : '7 (tujuh) hari kerja',
        bold: true,
      },
      {
        text: ' sejak dana pengadaan diterima, dan dapat diperpanjang atas persetujuan tertulis ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' menyesuaikan kondisi lokasi pengadaan atau proses pengurusan dokumen di luar daerah.',
      },
    ]),
  )
  parts.push(
    clause(
      n3,
      hasDownPayment
        ? [
            {
              text: `Apabila total harga pembelian riil pada nota lebih kecil dari total pagu pengadaan ${rpWords(totalAsset)}, `,
            },
            { text: 'PIHAK KEDUA', bold: true },
            {
              text: ` wajib terlebih dahulu mengembalikan selisih sisa dana kepada `,
            },
            { text: 'PIHAK PERTAMA', bold: true },
            { text: ` paling banyak sebesar dana wakalah ${rpWords(p)} paling lambat ` },
            { text: '5 (lima) hari kerja', bold: true },
            {
              text: ` bersamaan dengan penyerahan nota, sehingga Sisa Harga Pokok yang dibiayai PIHAK PERTAMA mengikuti (Total Nota Riil − Uang Muka ${rpWords(downPayment)}).`,
            },
          ]
        : [
            {
              text: 'Apabila total harga pembelian riil pada nota lebih kecil dari pagu dana wakalah yang ditransfer, ',
            },
            { text: 'PIHAK KEDUA', bold: true },
            {
              text: ' wajib mengembalikan seluruh selisih sisa dana kepada ',
            },
            { text: 'PIHAK PERTAMA', bold: true },
            {
              text: ' paling lambat ',
            },
            { text: '5 (lima) hari kerja', bold: true },
            { text: ' bersamaan dengan penyerahan nota, sehingga Harga Pokok (' },
            { text: 'Tsamān', italic: true },
            { text: ') disesuaikan mengikuti nominal nota riil.' },
          ],
    ),
  )
  parts.push(
    clause(n3, [
      {
        text: 'Apabila dalam batas waktu sebagaimana ayat (2) pembelian barang tidak terlaksana atau bukti nota yang sah tidak dapat diserahkan, ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' wajib mengembalikan seluruh dana wakalah yang diterima kepada ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' secara utuh paling lambat ' },
      { text: '5 (lima) hari kerja', bold: true },
      { text: ' setelah berakhirnya masa tenggang tanpa tambahan biaya.' },
    ]),
  )

  // Pasal 4 — Penguasaan Barang (Qabdh oleh PIHAK PERTAMA), Risiko Pra-BA, Ijab Kabul & Batal Tahap II
  const n4 = pasalNumId(4)
  parts.push(pasalHeaderXml(4, 'PENGUASAAN BARANG (QABDH), RISIKO PRA-AKAD, DAN IJAB KABUL'))
  parts.push(
    clause(n4, [
      {
        text: 'Selama dana masih berada dalam proses pembelian oleh wakil dan Berita Acara Ijab Kabul belum ditandatangani, akad jual beli ',
      },
      { text: 'Murabahah belum terjadi', bold: true },
      {
        text: '. Barang yang telah dibeli menggunakan dana wakalah berstatus milik dan berada dalam penguasaan (',
      },
      { text: 'Qabdh', italic: true },
      { text: ') ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' melalui ' },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' sebagai Wakil Pengadaan.' },
    ]),
  )
  parts.push(
    clause(
      n4,
      hasDownPayment
        ? [
            {
              text: 'Sebelum Berita Acara Ijab Kabul ditandatangani, segala risiko kerusakan atau kehilangan atas objek yang telah dibeli ditanggung oleh ',
            },
            { text: 'PIHAK PERTAMA', bold: true },
            {
              text: ' atas porsi yang dibiayainya, dan hak ',
            },
            { text: 'PIHAK KEDUA', bold: true },
            {
              text: ` atas Dana Partisipasi Pembeli sebesar ${rpWords(downPayment)} dilindungi serta dikembalikan penuh, kecuali apabila kerusakan atau kehilangan terbukti disebabkan oleh kelalaian, penyalahgunaan amanah, atau kesengajaan `,
            },
            { text: 'PIHAK KEDUA', bold: true },
            { text: ' selaku wakil.' },
          ]
        : [
            {
              text: 'Sebelum Berita Acara Ijab Kabul ditandatangani, segala risiko kerusakan atau kehilangan atas barang yang telah dibeli ditanggung oleh ',
            },
            { text: 'PIHAK PERTAMA', bold: true },
            {
              text: ' selaku pemilik barang, kecuali terbukti disebabkan oleh kelalaian, penyalahgunaan amanah, atau kesengajaan ',
            },
            { text: 'PIHAK KEDUA', bold: true },
            { text: ' selaku wakil.' },
          ],
    ),
  )
  parts.push(
    clause(n4, [
      { text: 'Akad Jual Beli Murabahah ', bold: true },
      { text: 'baru sah terjadi', bold: true },
      {
        text: ' setelah barang dibeli dari penjual pihak ketiga yang sah, nota pembelian & foto barang diverifikasi ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ', dan kedua pihak menandatangani ' },
      { text: 'Berita Acara Ijab Kabul Murabahah (Lampiran D)', bold: true },
      { text: '. Sejak saat itulah kepemilikan barang dan ' },
      { text: 'Qabdh', italic: true },
      { text: ' Pembeli serta kewajiban utang jual beli (' },
      { text: 'Dayn', italic: true },
      { text: ') beralih kepada ' },
      { text: 'PIHAK KEDUA', bold: true },
      { text: '.' },
    ]),
  )
  parts.push(
    clause(n4, [
      {
        text: 'Apabila setelah barang dibeli atau nota diserahkan ternyata Tahap II (Ijab Kabul Murabahah) batal atau tidak jadi ditandatangani:',
      },
    ]),
  )
  parts.push(
    subClause(n4, [
      {
        text: 'Jika pembatalan terjadi bukan karena kelalaian PIHAK KEDUA (misalnya barang cacat tersembunyi atau tidak sesuai pesanan dari penjual), PIHAK KEDUA menyerahkan barang/mengembalikan seluruh dana wakalah paling lambat 5 (lima) hari kerja tanpa tambahan margin atau penalti apa pun.',
      },
    ]),
  )
  parts.push(
    subClause(n4, [
      {
        text: 'Jika pembatalan terjadi karena penolakan sepihak atau kelalaian PIHAK KEDUA setelah barang dibeli, PIHAK KEDUA wajib menyerahkan barang/mengembalikan dana wakalah paling lambat 5 (lima) hari kerja serta mengganti kerugian riil yang nyata terjadi dan dapat dibuktikan kuitansinya oleh PIHAK PERTAMA, bukan berupa potensi margin/keuntungan yang hilang.',
      },
    ]),
  )
  if (hasDownPayment) {
    parts.push(
      clause(n4, [
        {
          text: `Apabila Ijab Kabul batal, uang muka PIHAK KEDUA sebesar ${rpWords(downPayment)} atau hak senilai itu atas objek dikembalikan penuh, dikurangi hanya kerugian riil yang terbukti akibat kelalaian PIHAK KEDUA.`,
        },
      ]),
    )
  }

  // Pasal 5 — Harga Jual (Margin Proporsional Pokok Riil + Transparansi)
  const n5 = pasalNumId(5)
  parts.push(pasalHeaderXml(5, 'HARGA JUAL (HARGA MURABAHAH) DAN KEUNTUNGAN'))
  parts.push(
    clause(
      n5,
      hasDownPayment
        ? [
            {
              text: 'Harga Jual & Sisa Kewajiban Angsuran Murabahah ditetapkan dengan rumus terbuka: ',
            },
            {
              text: `Pokok Dibiayai PIHAK PERTAMA (maks. ${rpWords(p)}, yakni Nilai ${proofDocShort} − Uang Muka ${rpWords(downPayment)}) + Margin`,
              bold: true,
            },
            { text: ', di mana ' },
            {
              text: `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya`,
              bold: true,
            },
            { text: ' (bersifat ' },
            { text: 'tsabit', italic: true },
            { text: ' hingga lunas).' },
          ]
        : [
            { text: 'Harga Jual Murabahah ditetapkan menggunakan rumus terbuka: ' },
            {
              text: `Pokok Dibiayai PIHAK PERTAMA (sesuai ${proofDocShort}, paling banyak ${rpWords(p)}) + Margin`,
              bold: true,
            },
            { text: ', di mana ' },
            {
              text: `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya`,
              bold: true,
            },
            { text: ' (bersifat ' },
            { text: 'tsabit', italic: true },
            { text: ' hingga lunas).' },
          ],
    ),
  )
  parts.push(
    clause(n5, [
      {
        text: 'Berikut adalah perhitungan pagu maksimal sebelum nota pembelian riil diverifikasi (apabila total nota lebih kecil dari pagu, total harga dan angsuran dihitung ulang pada Lampiran D):',
      },
    ]),
  )

  const summaryRows = (
    hasDownPayment
      ? [
          [
            'Pagu Total Harga Objek (Tsamān Objek Maks.)',
            `: Paling banyak ${rpWords(totalAsset)} (sesuai nota)`,
            false,
          ],
          [
            'Dikurangi: Dana Partisipasi Pembeli (Uang Muka)',
            `: ${rpWords(downPayment)} (tidak dikenai margin)`,
            false,
          ],
          ['Pagu Harga Pokok Dibiayai PIHAK PERTAMA', `: Paling banyak ${rpWords(p)}`, false],
          [
            `Keuntungan Penjual (Margin/Ribh) — ${marginPctLabel} dari porsi PIHAK PERTAMA`,
            `: ${rpWords(margin)}`,
            false,
          ],
          [
            'Perkiraan Total Kewajiban Angsuran pada Pagu Penuh',
            `: ${rpWords(total)} (final dikunci di Lampiran D)`,
            true,
          ],
        ]
      : [
          [
            'Pagu Maksimal Harga Pokok (Tsamān Maksimal)',
            `: Paling banyak ${rpWords(p)} (sesuai nota)`,
            false,
          ],
          [
            `Keuntungan Penjual (Margin/Ribh) — ${marginPctLabel} dari pagu`,
            `: ${rpWords(margin)}`,
            false,
          ],
          [
            'Perkiraan Total Harga Jual pada Pagu Penuh',
            `: ${rpWords(total)} (final dikunci di Lampiran D)`,
            true,
          ],
        ]
  ).map(
    ([lbl, val, isBold]) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        3550,
        paraXml([{ text: String(lbl), bold: true, size: 15 }], { align: 'left', after: 0 }),
        { fill: 'e6f4ee', vAlign: 'center', marTop: 70, marSide: 110 },
      )}${tableCellXml(
        5348,
        paraXml([{ text: String(val), bold: Boolean(isBold), size: 15 }], {
          align: 'left',
          after: 0,
        }),
        { fill: isBold ? 'e6f4ee' : undefined, vAlign: 'center', marTop: 70, marSide: 110 },
      )}</w:tr>`,
  )
  parts.push(fixedTableXml([3550, 5348], summaryRows, { indentLeft: 740 }))
  parts.push(paraXml([], { before: 0, after: 40, line: 120 }))
  parts.push(
    clause(n5, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: hasDownPayment
          ? ` telah dijelaskan secara jujur dan terbuka perbandingan antara porsi pembiayaan PIHAK PERTAMA paling banyak Rp${rp(p)} (dari total objek paling banyak Rp${rp(totalAsset)}) dengan perkiraan total kewajiban angsuran Rp${rp(total)} (selisih margin Rp${rp(margin)} atau setara rata-rata ${monthlyFlatRateLabel} flat per bulan dari porsi pembiayaan selama ${tenor} bulan, dengan angsuran bulanan yang membuat rata-rata modal terpakai lebih kecil dari porsi awal). PIHAK KEDUA menyatakan telah mempertimbangkan alternatif pendanaan lain dan menyetujui besaran margin tersebut secara sukarela.`
          : ` telah dijelaskan secara jujur dan terbuka perbandingan antara nilai pengadaan barang paling banyak Rp${rp(p)} dengan perkiraan total pembayaran Rp${rp(total)} (selisih margin Rp${rp(margin)} atau setara rata-rata ${monthlyFlatRateLabel} flat per bulan dari pagu selama ${tenor} bulan, dengan angsuran bulanan yang membuat rata-rata modal terpakai lebih kecil dari pagu awal). PIHAK KEDUA menyatakan telah mempertimbangkan alternatif pendanaan lain dan menyetujui besaran margin tersebut secara sukarela.`,
      },
    ]),
  )

  // Pasal 6 — Kewajiban Pembayaran, Jadwal Angsuran dari Ijab Kabul & Konfirmasi
  const n6 = pasalNumId(6)
  parts.push(pasalHeaderXml(6, 'KEWAJIBAN PEMBAYARAN, JADWAL ANGSURAN, DAN KONFIRMASI'))
  parts.push(
    clause(n6, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ` berkewajiban melunasi Total Harga Jual (Harga Murabahah) final sesuai Lampiran D melalui angsuran sebanyak `,
      },
      { text: `${tenor} (${terbilang(tenor).toLowerCase()}) kali`, bold: true },
      { text: ` (perkiraan pada pagu penuh sebesar ` },
      { text: `${rpWords(monthly)} per bulan`, bold: true },
      {
        text: `, dihitung ulang berdasarkan ${proofDocShort} pada Lampiran D), dibayarkan setiap tanggal 25 bulan berjalan dimulai pada bulan berikutnya setelah tanggal Berita Acara Ijab Kabul ditandatangani, sesuai Lampiran B.${['PERTANIAN', 'PETERNAKAN', 'PERIKANAN'].includes(businessSectorKey) ? ` Khusus sektor ${businessSector}, kedua pihak dapat menyepakati masa tenggang (grace period) sesuai siklus panen/produksi pada Lampiran D sebelum ditandatangani.` : ''}`,
      },
    ]),
  )
  parts.push(clause(n6, [{ text: 'Pembayaran angsuran dilaksanakan melalui rekening resmi:' }]))
  const bankRows = [
    ['Bank', ': BRI'],
    ['Nomor Rekening', ': 044301001341566'],
    ['Atas Nama', ': PT Vworks Kolaborasi Bersama'],
  ].map(
    ([lbl, val]) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        2600,
        paraXml([{ text: lbl, bold: true, size: 15 }], { align: 'left', after: 0 }),
        { fill: 'e6f4ee', vAlign: 'center', marTop: 70, marSide: 110 },
      )}${tableCellXml(
        6298,
        paraXml([{ text: val, bold: lbl === 'Nomor Rekening', size: 15 }], {
          align: 'left',
          after: 0,
        }),
        { vAlign: 'center', marTop: 70, marSide: 110 },
      )}</w:tr>`,
  )
  parts.push(fixedTableXml([2600, 6298], bankRows, { indentLeft: 740 }))
  parts.push(paraXml([], { before: 0, after: 40, line: 120 }))
  parts.push(
    clause(n6, [
      { text: 'Setiap pembayaran wajib disertai unggahan atau pengiriman bukti transfer. ' },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' wajib memberikan konfirmasi penerimaan atau kuitansi resmi, serta ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' berhak meminta rekap catatan angsuran dan sisa kewajiban kapan saja.',
      },
    ]),
  )
  parts.push(
    clause(n6, [
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' berhak melakukan pelunasan dipercepat tanpa penalti apa pun. ' },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' dapat memberikan ' },
      { text: '’ibra’', italic: true },
      {
        text: ' (potongan sukarela) atas sisa kewajiban sebagai kebajikan, tanpa menjadi hak yang diperjanjikan di awal akad.',
      },
    ]),
  )

  // Pasal 7 — Risiko Barang Pasca BA & Batasan Pengelolaan
  const n7 = pasalNumId(7)
  parts.push(pasalHeaderXml(7, 'RISIKO BARANG DAN TANGGUNG JAWAB USAHA'))
  parts.push(
    clause(n7, [
      {
        text: 'Sejak Berita Acara Ijab Kabul Murabahah (Lampiran D) ditandatangani dan kepemilikan serta penguasaan (',
      },
      { text: 'Qabdh', italic: true },
      { text: ') Pembeli beralih kepada ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ', segala risiko yang terjadi atas barang tersebut (kerusakan, kehilangan, atau penurunan nilai) sepenuhnya menjadi tanggung jawab ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: '. Sebelum BA ditandatangani, risiko berlaku sesuai Pasal 4 ayat (2).' },
    ]),
  )
  parts.push(
    clause(n7, [
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' tidak turut campur dalam keuntungan atau kerugian usaha ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: '; kewajiban membayar Harga Murabahah tetap berlaku sesuai jadwal tanpa tergantung pada laba atau rugi usaha.',
      },
    ]),
  )
  parts.push(clause(n7, [{ text: 'Hak dan batasan pengelolaan barang modal usaha:' }]))
  parts.push(
    subClause(n7, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' berhak menggunakan dan/atau mengelola barang modal usaha tersebut dalam rangka menjalankan usaha dan memenuhi kewajiban angsuran.',
      },
    ]),
  )
  parts.push(
    subClause(n7, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' tidak diperkenankan menjaminkan (mengagunkan) barang modal yang dibiayai melalui akad ini kepada pihak ketiga mana pun sebelum seluruh kewajiban kepada ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' dilunasi.' },
    ]),
  )

  // Pasal 8 — Dokumen Administrasi & Perlindungan Data Pribadi
  const n8 = pasalNumId(8)
  parts.push(pasalHeaderXml(8, 'DOKUMEN ADMINISTRASI DAN PERLINDUNGAN DATA PRIBADI'))
  parts.push(
    clause(n8, [
      { text: 'Untuk kelengkapan administrasi dan verifikasi identitas, ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' cukup menyerahkan fotokopi/salinan digital dokumen berupa Akta Kelahiran, Kartu Keluarga, Ijazah SD/MI, Ijazah SMP/MTs/SLTP, dan Ijazah SMA/MA/SLTA (serta memperlihatkan dokumen asli hanya bila diperlukan saat verifikasi di tempat, tanpa penitipan dokumen asli) sebagaimana dicatat pada Lampiran C.',
      },
    ]),
  )
  parts.push(
    clause(n8, [
      { text: 'Fotokopi/salinan dokumen tersebut berfungsi semata-mata sebagai ' },
      { text: 'kelengkapan administrasi dan alat verifikasi data', bold: true },
      { text: ', dan ' },
      { text: 'bukan merupakan aset jaminan (Rahn)', bold: true },
      { text: ' yang dapat dinilai, disita, dijual, atau dilelang untuk pelunasan utang.' },
    ]),
  )
  parts.push(
    clause(n8, [
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' wajib menjaga keamanan dan kerahasiaan data pribadi serta salinan dokumen (KTP, KK, akta, dan ijazah) ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ', hanya menggunakannya untuk keperluan pelaksanaan perjanjian ini, dan tidak membagikannya kepada pihak lain tanpa persetujuan tertulis ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: '.' },
    ]),
  )
  parts.push(
    clause(n8, [
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' menegaskan tidak menahan atau menyimpan dokumen asli milik ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: '; seluruh salinan administrasi hanya disimpan selama kewajiban perjanjian berjalan dan dimusnahkan atau dikembalikan atas permintaan ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' setelah seluruh kewajiban Harga Murabahah lunas.' },
    ]),
  )

  // Pasal 9 — Mu'sir, Tenggang Peringatan & Wanprestasi
  const n9 = pasalNumId(9)
  parts.push(pasalHeaderXml(9, 'KESULITAN KEUANGAN (MU’SIR) DAN WANPRESTASI'))
  parts.push(
    clause(n9, [
      { text: 'Apabila ' },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' mengalami kesulitan keuangan yang sah (' },
      { text: 'mu’sir', italic: true },
      {
        text: '), antara lain akibat gagal panen, bencana alam, wabah, sakit berkepanjangan, atau musibah usaha yang dapat dibuktikan, ',
      },
      { text: 'PIHAK KEDUA', bold: true },
      { text: ' memberitahukan secara tertulis kepada ' },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' sebelum atau sesudah tanggal jatuh tempo segera setelah kondisi memungkinkan (mengingat sakit atau bencana dapat terjadi mendadak) untuk bermusyawarah mengenai penjadwalan ulang atau keringanan tanpa denda.',
      },
    ]),
  )
  parts.push(
    clause(n9, [
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' wajib menanggapi permohonan penjadwalan ulang atau keringanan tersebut secara tertulis paling lambat ',
      },
      { text: '7 (tujuh) hari kerja', bold: true },
      { text: ' sejak pemberitahuan dan bukti pendukung diterima.' },
    ]),
  )
  parts.push(
    clause(n9, [
      { text: 'Apabila ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' menunggak selama 3 (tiga) bulan berturut-turut tanpa pemberitahuan itikad baik, ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' wajib menyampaikan surat peringatan tertulis dengan tenggang waktu pemenuhan paling sedikit ',
      },
      { text: '14 (empat belas) hari kerja', bold: true },
      {
        text: '. Apabila setelah tenggang surat peringatan tersebut tidak ada penyelesaian atau musyawarah, ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      { text: ' berhak menagih sisa kewajiban Harga Murabahah secara sekaligus.' },
    ]),
  )

  // Pasal 10 — Keadaan Pailit & Meninggal Dunia (Satu Arah)
  const n10 = pasalNumId(10)
  parts.push(pasalHeaderXml(10, 'KEADAAN PAILIT DAN MENINGGAL DUNIA'))
  parts.push(
    clause(n10, [
      { text: 'Apabila ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' dinyatakan pailit oleh putusan Pengadilan yang berkekuatan hukum tetap sebelum tanggal jatuh tempo berakhir, ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' berhak mengajukan tagihan atas seluruh sisa kewajiban Harga Murabahah dalam proses kepailitan sesuai ketentuan hukum yang berlaku.',
      },
    ]),
  )
  parts.push(
    clause(n10, [
      { text: 'Apabila ' },
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: isMuslim
          ? ' meninggal dunia sebelum akad berakhir, sisa kewajiban diselesaikan dari harta peninggalan (tirkah) PIHAK KEDUA sesuai ketentuan hukum waris yang berlaku, kecuali ahli waris sanggup dan bersedia secara sukarela (tabarru’) melanjutkan atau melunasi pembayaran tanpa paksaan atas harta pribadi ahli waris.'
          : ' meninggal dunia sebelum akad berakhir, sisa kewajiban hanya dapat diselesaikan dari harta peninggalan PIHAK KEDUA sesuai hukum waris yang berlaku bagi ahli waris. Apabila harta peninggalan tidak mencukupi, ahli waris tidak dibebani kewajiban hukum secara paksa dan penyelesaiannya hanya dapat dilakukan secara sukarela melalui musyawarah.',
      },
    ]),
  )

  // Pasal 11 — Biaya Penagihan Riil
  parts.push(pasalHeaderXml(11, 'BIAYA PENAGIHAN RIIL'))
  parts.push(
    paraXml(
      [
        {
          text: 'Biaya penagihan akibat kelalaian ',
        },
        { text: 'PIHAK KEDUA', bold: true },
        { text: ' hanya dapat dibebankan sebesar biaya riil (' },
        { text: 'actual cost incurred', italic: true },
        { text: ') yang nyata dikeluarkan dan dapat dibuktikan kuitansinya oleh ' },
        { text: 'PIHAK PERTAMA', bold: true },
        {
          text: ', dan bukan merupakan denda keterlambatan maupun persentase tambahan atas sisa kewajiban.',
        },
      ],
      { align: 'both', after: 100 },
    ),
  )

  // Pasal 12 — Penyelesaian Perselisihan & Penundukan Diri Sukarela (UU 3/2006)
  const n12 = pasalNumId(12)
  parts.push(pasalHeaderXml(12, 'PENYELESAIAN PERSELISIHAN DAN DOMISILI HUKUM'))
  parts.push(
    clause(n12, [
      {
        text: 'Setiap perselisihan yang timbul dari perjanjian ini diselesaikan terlebih dahulu secara kekeluargaan melalui musyawarah dan mediasi dalam jangka waktu paling lama ',
      },
      { text: '30 (tiga puluh) hari kerja', bold: true },
      { text: ' sejak pemberitahuan sengketa oleh salah satu pihak.' },
    ]),
  )
  parts.push(
    clause(n12, [
      {
        text: 'Apabila musyawarah dan mediasi tidak mencapai kesepakatan, kedua pihak sepakat memilih domisili hukum tetap pada ',
      },
      { text: 'Pengadilan Agama Kabupaten Wonosobo, Jawa Tengah', bold: true },
      { text: '.' },
    ]),
  )
  parts.push(
    clause(n12, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: isMuslim
          ? ' menyatakan tunduk secara sadar dan sukarela pada ketentuan hukum ekonomi syariah yang mengatur akad ini.'
          : ' (meskipun beragama selain Islam) menyatakan secara tegas, sadar, dan tanpa paksaan menundukkan diri secara sukarela pada ketentuan prinsip ekonomi syariah dalam perjanjian ini serta yurisdiksi Pengadilan Agama Kabupaten Wonosobo sebagaimana dimaksud dalam Penjelasan Pasal 49 Undang-Undang Nomor 3 Tahun 2006 tentang Perubahan atas Undang-Undang Nomor 7 Tahun 1989 tentang Peradilan Agama.',
      },
    ]),
  )

  // Pasal 13 — Salinan Akad, Pembaruan Data & Addendum
  const n13 = pasalNumId(13)
  parts.push(pasalHeaderXml(13, 'SALINAN AKAD, PEMBARUAN DATA, DAN ADDENDUM'))
  parts.push(
    clause(n13, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' berhak menerima 1 (satu) rangkap salinan asli akad beserta seluruh lampiran (Lampiran A sampai dengan Lampiran E) yang telah ditandatangani kedua pihak.',
      },
    ]),
  )
  parts.push(
    clause(n13, [
      { text: 'PIHAK KEDUA', bold: true },
      {
        text: ' wajib memberitahukan kepada ',
      },
      { text: 'PIHAK PERTAMA', bold: true },
      {
        text: ' apabila terdapat perubahan alamat domisili atau nomor telepon/WhatsApp agar surat pemberitahuan, konfirmasi pembayaran, maupun surat peringatan dapat diterima tepat waktu.',
      },
    ]),
  )
  parts.push(
    clause(n13, [
      {
        text: 'Segala sesuatu yang belum diatur dalam perjanjian ini akan dituangkan dalam addendum tertulis yang disepakati kedua pihak dan menjadi bagian tidak terpisahkan dari perjanjian ini.',
      },
    ]),
  )

  // Pasal 14 — Pernyataan Persetujuan & Penutup (Tanpa Penomoran 1))
  parts.push(pasalHeaderXml(14, 'PERNYATAAN PERSETUJUAN DAN PENUTUP'))
  parts.push(
    paraXml(
      [
        {
          text: 'Dengan menandatangani surat perjanjian ini, kedua pihak menyatakan telah membaca seluruh isi perjanjian, menerima dan memahami ringkasan angka jual beli (Lampiran E), memahami prinsip syariah yang berlaku, serta menyetujuinya dengan penuh kesukarelaan (',
        },
        { text: '’an taradhin', italic: true },
        {
          text: '). Perjanjian ini dibuat dalam rangkap 2 (dua) bermeterai atau e-Meterai cukup sesuai ketentuan peraturan perpajakan yang berlaku, serta dapat ditandatangani secara langsung maupun elektronik dengan kekuatan hukum yang sama bagi ',
        },
        { text: 'PIHAK PERTAMA', bold: true },
        { text: ' dan ' },
        { text: 'PIHAK KEDUA', bold: true },
        { text: '.' },
      ],
      { align: 'both', after: 120 },
    ),
  )

  // Closing & Signatures — Keep together with Dibuat di / Tanggal + 2 witnesses
  parts.push(
    paraXml([{ text: 'Ditandatangani di: Wonosobo / Elektronik sesuai domisili para pihak' }], {
      align: 'left',
      indLeft: 4400,
      indFirstLine: 0,
      before: 160,
      after: 20,
      keepNext: true,
    }),
  )
  parts.push(
    paraXml([{ text: `Tanggal: ${dateLong}` }], {
      align: 'left',
      indLeft: 4400,
      indFirstLine: 0,
      before: 0,
      after: 120,
      keepNext: true,
    }),
  )

  const sigRows = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
      4819,
      paraXml([{ text: 'PIHAK PERTAMA', bold: true }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }) +
        paraXml([{ text: 'Direktur PT Vworks Kolaborasi Bersama', size: 14, color: '555555' }], {
          align: 'center',
          after: 0,
          keepNext: true,
        }),
      { noBorders: true },
    )}${tableCellXml(
      4819,
      paraXml([{ text: 'PIHAK KEDUA', bold: true }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }) +
        paraXml([{ text: 'Pembeli / Wakil Pengadaan', size: 14, color: '555555' }], {
          align: 'center',
          after: 0,
          keepNext: true,
        }),
      { noBorders: true },
    )}</w:tr>`,
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:trHeight w:val="1050" w:hRule="atLeast"/></w:trPr>${tableCellXml(
      4819,
      blankParas(3) +
        paraXml(
          [{ text: '[Meterai / e-Meterai Rp10.000]', size: 13, italic: true, color: '777777' }],
          {
            align: 'center',
            after: 0,
          },
        ) +
        blankParas(3) +
        paraXml([{ text: 'Adam Doni Mauladi, S.T.', bold: true, underline: true }], {
          align: 'center',
          after: 0,
        }),
      { noBorders: true, vAlign: 'top' },
    )}${tableCellXml(
      4819,
      blankParas(3) +
        paraXml(
          [{ text: '[Meterai / e-Meterai Rp10.000]', size: 13, italic: true, color: '777777' }],
          {
            align: 'center',
            after: 0,
          },
        ) +
        blankParas(3) +
        paraXml([{ text: applicantName, bold: true, underline: true }], {
          align: 'center',
          after: 0,
        }),
      { noBorders: true, vAlign: 'top' },
    )}</w:tr>`,
  ]
  parts.push(fixedTableXml([4819, 4819], sigRows, { noBorders: true }))

  parts.push(
    paraXml([{ text: 'Saksi-saksi (sesuai lokasi penandatanganan masing-masing):', bold: true }], {
      align: 'center',
      before: 180,
      after: 60,
      keepNext: true,
    }),
  )

  const witnessRows = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
      4819,
      paraXml([{ text: 'Saksi PIHAK PERTAMA', bold: true, size: 15 }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }) +
        paraXml([{ text: 'PT Vworks Kolaborasi Bersama', size: 14, color: '555555' }], {
          align: 'center',
          after: 0,
          keepNext: true,
        }),
      { noBorders: true },
    )}${tableCellXml(
      4819,
      paraXml([{ text: 'Saksi PIHAK KEDUA', bold: true, size: 15 }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }) +
        paraXml(
          [{ text: 'Keluarga / Pendamping di Domisili Pembeli', size: 14, color: '555555' }],
          {
            align: 'center',
            after: 0,
            keepNext: true,
          },
        ),
      { noBorders: true },
    )}</w:tr>`,
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:trHeight w:val="750" w:hRule="atLeast"/></w:trPr>${tableCellXml(
      4819,
      blankParas(4) +
        paraXml([{ text: 'Panut, S.Hum.', underline: true }], {
          align: 'center',
          after: 0,
        }),
      { noBorders: true, vAlign: 'top' },
    )}${tableCellXml(
      4819,
      blankParas(4) +
        paraXml([{ text: '( ............................................ )', underline: false }], {
          align: 'center',
          after: 0,
        }),
      { noBorders: true, vAlign: 'top' },
    )}</w:tr>`,
  ]
  parts.push(fixedTableXml([4819, 4819], witnessRows, { noBorders: true }))

  const tableHeaderCell = (width: number, title: string) =>
    tableCellXml(
      width,
      paraXml([{ text: title, bold: true, color: 'ffffff', size: 14 }], {
        align: 'center',
        after: 0,
      }),
      { fill: '1b936f', vAlign: 'center' },
    )

  // ── LAMPIRAN A: RINCIAN BARANG MODAL & HARGA MURABAHAH ──
  parts.push(
    sectionBannerXml('LAMPIRAN A', 'RINCIAN PENGADAAN BARANG MODAL & HARGA MURABAHAH', true),
  )
  parts.push(
    paraXml(
      [
        {
          text: hasDownPayment
            ? `Catatan: Total pagu objek di bawah adalah paling banyak Rp${rp(totalAsset)} (terdiri atas Dana Partisipasi Pembeli Rp${rp(downPayment)} tanpa margin + porsi pembiayaan PIHAK PERTAMA maksimal Rp${rp(p)}). Harga Pokok final wajib mengikuti ${proofDocSimple}, sehingga Total Angsuran Final = (Nilai Transaksi Riil − Rp${rp(downPayment)}) + Margin Rp${rp(margin)} (dikunci di Lampiran D).`
            : `Catatan: Nominal di bawah adalah pagu maksimal awal (paling banyak Rp${rp(p)}). Harga Pokok (Tsamān) final wajib mengikuti ${proofDocSimple}, sehingga Total Harga Murabahah Final = Nilai Transaksi Riil + Margin Rp${rp(margin)} (dikunci di Lampiran D).`,
          italic: true,
          size: 14,
        },
      ],
      { align: 'both', keepNext: true, after: 100 },
    ),
  )

  const lampARows: string[] = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:tblHeader w:val="1"/></w:trPr>${tableHeaderCell(550, 'No')}${tableHeaderCell(3688, 'Objek & Spesifikasi')}${tableHeaderCell(2700, sellerColumnTitle)}${tableHeaderCell(1550, isLandObject ? 'Pagu Nilai' : 'Pagu Nota')}${tableHeaderCell(1150, 'Bagian')}</w:tr>`,
  ]
  items.forEach((item, index) => {
    const rawName = readText(item.itemName)
    const rawSeller = readText(item.supplierName)
    const itemDesc = [
      rawName ? formatCapitalizedWords(rawName) : '(wajib dilengkapi)',
      readText(item.quantity) ? `Jumlah: ${readText(item.quantity)}` : 'Jumlah: (belum diisi)',
      readText(item.specification)
        ? `Spesifikasi: ${readText(item.specification)}`
        : 'Spesifikasi: (belum diisi)',
    ].join(' · ')
    const sellerDesc = rawSeller
      ? `${formatCapitalizedWords(rawSeller)} (Penjual sah)`
      : '(belum diisi)'
    lampARows.push(
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        550,
        paraXml([{ text: String(index + 1), size: 14 }], { align: 'center', after: 0 }),
      )}${tableCellXml(
        3688,
        paraXml([{ text: itemDesc, size: 14 }], { align: 'left', after: 0 }),
      )}${tableCellXml(
        2700,
        paraXml([{ text: sellerDesc, size: 14 }], {
          align: 'left',
          after: 0,
        }),
      )}${tableCellXml(
        1550,
        paraXml([{ text: `Rp${rp(item.estimatedCost)}`, size: 14 }], {
          align: 'right',
          after: 0,
        }),
      )}${tableCellXml(
        1150,
        paraXml([{ text: 'Tsamān', size: 14 }], { align: 'center', after: 0 }),
      )}</w:tr>`,
    )
  })

  const summaryLampRows: [string, string, string, string, boolean][] = hasDownPayment
    ? [
        [
          'Pagu Total Harga Objek (Maks.)',
          'Objek utuh dibeli atas nama PIHAK PERTAMA (Tahap I)',
          `Maks. Rp${rp(totalAsset)}`,
          'Total',
          false,
        ],
        [
          'Dikurangi: Dana Partisipasi Pembeli (Uang Muka)',
          'Dana sendiri Pembeli (tidak dikenai margin)',
          `− Rp${rp(downPayment)}`,
          'Partisipasi',
          false,
        ],
        [
          'Pagu Pokok Dibiayai PIHAK PERTAMA (Tsamān)',
          `Dana wakalah 100% via ${disbursementAccountText}`,
          `Maks. Rp${rp(p)}`,
          'Tsamān',
          true,
        ],
        [
          `Keuntungan Jual Beli (Margin / Ribh)`,
          `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA`,
          `Est. Rp${rp(margin)}`,
          'Margin',
          false,
        ],
        [
          'PERKIRAAN TOTAL ANGSURAN (PAGU PENUH)',
          `Final = Pokok Riil + (${marginPctLabel} × Pokok Riil) (dikunci di Lampiran D)`,
          `Rp${rp(total)}`,
          'Rumus',
          true,
        ],
      ]
    : [
        [
          'Pagu Maksimal Harga Pokok (Tsamān)',
          `Dana wakalah 100% via ${disbursementAccountText}`,
          `Maks. Rp${rp(p)}`,
          'Tsamān',
          true,
        ],
        [
          `Keuntungan Jual Beli (Margin / Ribh — ${marginPctLabel})`,
          'Tetap (tanpa potongan pencairan)',
          `Rp${rp(margin)}`,
          'Margin',
          false,
        ],
        [
          'PERKIRAAN TOTAL PADA PAGU PENUH',
          'Final = Nota Riil + Margin (dikunci di Lampiran D)',
          `Rp${rp(total)}`,
          'Rumus',
          true,
        ],
      ]
  for (const [labelText, noteText, amountText, tagText, highlight] of summaryLampRows) {
    const bg = highlight ? 'e6f4ee' : undefined
    lampARows.push(
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        4238,
        paraXml([{ text: labelText, bold: highlight, size: 14 }], { align: 'left', after: 0 }),
        { fill: bg, colSpan: 2 },
      )}${tableCellXml(
        2700,
        paraXml([{ text: noteText, bold: highlight, size: 14 }], { align: 'left', after: 0 }),
        { fill: bg },
      )}${tableCellXml(
        1550,
        paraXml([{ text: amountText, bold: highlight, size: 14 }], { align: 'right', after: 0 }),
        { fill: bg },
      )}${tableCellXml(
        1150,
        paraXml([{ text: tagText, bold: highlight, size: 14 }], { align: 'center', after: 0 }),
        { fill: bg },
      )}</w:tr>`,
    )
  }
  parts.push(fixedTableXml([550, 3688, 2700, 1550, 1150], lampARows))

  // ── LAMPIRAN B: JADWAL ANGSURAN (MENGIKAT SEJAK IJAB KABUL) ──
  parts.push(sectionBannerXml('LAMPIRAN B', 'JADWAL ANGSURAN', true))
  parts.push(
    paraXml(
      [
        {
          text: `Jadwal di bawah mulai berlaku pasti setelah Berita Acara Ijab Kabul Murabahah (Lampiran D) ditandatangani, dengan jatuh tempo setiap tanggal 25 bulan berikutnya. Pola di bawah memakai cicilan bulanan tetap pada ${hasDownPayment ? `porsi pembiayaan penuh Rp${rp(p)} (dari total objek Rp${rp(totalAsset)})` : `pagu penuh Rp${rp(p)}`}; apabila total nota lebih kecil, nominal angsuran dihitung ulang di Lampiran D.${['PERTANIAN', 'PETERNAKAN', 'PERIKANAN'].includes(businessSectorKey) ? ` Catatan sektor ${businessSector}: apabila arus kas produksi/panen belum menghasilkan pada bulan-bulan awal, kedua pihak dapat menyepakati masa tenggang (grace period) atau penyesuaian tanggal mulai pada Lampiran D sebelum ditandatangani.` : ''}`,
          italic: true,
          size: 14,
        },
      ],
      { align: 'both', keepNext: true, after: 100 },
    ),
  )
  const lampBRows: string[] = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:tblHeader w:val="1"/></w:trPr>${tableHeaderCell(1600, 'Angsuran ke-')}${tableHeaderCell(3000, 'Jatuh Tempo (Pasca BA)')}${tableHeaderCell(2519, 'Est. Nominal Angsuran')}${tableHeaderCell(2519, 'Est. Sisa Kewajiban')}</w:tr>`,
  ]
  for (const row of plan.schedule) {
    const dueText = formatIsoDate(row.dueDate) ?? row.dueDate
    lampBRows.push(
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        1600,
        paraXml([{ text: String(row.installment), size: 14 }], { align: 'center', after: 0 }),
      )}${tableCellXml(
        3000,
        paraXml([{ text: `${dueText} (est. pasca BA)`, size: 14 }], {
          align: 'center',
          after: 0,
        }),
      )}${tableCellXml(
        2519,
        paraXml([{ text: `Rp${rp(row.amount)}`, size: 14 }], { align: 'right', after: 0 }),
      )}${tableCellXml(
        2519,
        paraXml([{ text: `Rp${rp(row.remainingBalance)}`, size: 14 }], {
          align: 'right',
          after: 0,
        }),
      )}</w:tr>`,
    )
  }
  parts.push(fixedTableXml([1600, 3000, 2519, 2519], lampBRows))

  // ── LAMPIRAN C: SURAT TANDA TERIMA DOKUMEN ──
  parts.push(sectionBannerXml('LAMPIRAN C', 'SURAT TANDA TERIMA DOKUMEN', true))
  parts.push(
    paraXml(
      [
        { text: 'PIHAK PERTAMA', bold: true },
        { text: ' menyatakan telah menerima dokumen administrasi berikut dari ' },
        { text: 'PIHAK KEDUA', bold: true },
        {
          text: ' pada tanggal serah terima aktual: .................................................. (diisi saat dokumen fisik benar-benar diterima):',
        },
      ],
      { align: 'both', keepNext: true, after: 140 },
    ),
  )
  const lampCRows: string[] = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:tblHeader w:val="1"/></w:trPr>${tableHeaderCell(600, 'No')}${tableHeaderCell(3600, 'Nama Dokumen')}${tableHeaderCell(1900, 'Bentuk Salinan')}${tableHeaderCell(1400, 'Jumlah')}${tableHeaderCell(2138, 'Keterangan')}</w:tr>`,
  ]
  APPENDIX_DOCUMENTS.forEach((docName, index) => {
    lampCRows.push(
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        600,
        paraXml([{ text: String(index + 1), size: 14 }], { align: 'center', after: 0 }),
      )}${tableCellXml(
        3600,
        paraXml([{ text: docName, size: 14 }], { align: 'left', after: 0 }),
      )}${tableCellXml(
        1900,
        paraXml([{ text: '☐ Fotokopi  ☐ Digital', size: 13 }], { align: 'center', after: 0 }),
      )}${tableCellXml(
        1400,
        paraXml([{ text: '...... lbr', size: 13 }], { align: 'center', after: 0 }),
      )}${tableCellXml(
        2138,
        paraXml([{ text: '', size: 14 }], { align: 'left', after: 0 }),
      )}</w:tr>`,
    )
  })
  parts.push(fixedTableXml([600, 3600, 1900, 1400, 2138], lampCRows))

  parts.push(paraXml([], { before: 180, after: 0, line: 120 }))
  const receiptSigRows = [
    `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
      4819,
      paraXml([{ text: 'PIHAK KEDUA (Pembeli)', bold: true }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }),
      { noBorders: true },
    )}${tableCellXml(
      4819,
      paraXml([{ text: 'PIHAK PERTAMA', bold: true }], {
        align: 'center',
        after: 0,
        keepNext: true,
      }),
      { noBorders: true },
    )}</w:tr>`,
    `<w:tr><w:trPr><w:cantSplit w:val="1"/><w:trHeight w:val="900" w:hRule="atLeast"/></w:trPr>${tableCellXml(
      4819,
      blankParas(5) +
        paraXml([{ text: applicantName, underline: true }], { align: 'center', after: 0 }),
      { noBorders: true, vAlign: 'top' },
    )}${tableCellXml(
      4819,
      blankParas(5) +
        paraXml([{ text: '..............................................................' }], {
          align: 'center',
          after: 0,
        }),
      { noBorders: true, vAlign: 'top' },
    )}</w:tr>`,
  ]
  parts.push(fixedTableXml([4819, 4819], receiptSigRows, { noBorders: true }))

  // ── LAMPIRAN D: BERITA ACARA IJAB KABUL MURABAHAH & BUKTI TRANSAKSI ──
  parts.push(
    sectionBannerXml(
      'LAMPIRAN D',
      isLandObject
        ? 'BERITA ACARA IJAB KABUL MURABAHAH & BUKTI PENGALIHAN HAK'
        : 'BERITA ACARA IJAB KABUL MURABAHAH & BUKTI PEMBELIAN',
      true,
    ),
  )
  parts.push(
    paraXml(
      [
        {
          text: `Berita Acara ini merupakan bagian yang tidak terpisahkan dari Perjanjian Kerjasama No. ${displayContractNumber} dan menandai peralihan kepemilikan serta Qabdh objek dari PIHAK PERTAMA kepada PIHAK KEDUA (Tahap II). Sebelum ditandatangani, angka di bawah dihitung ulang sesuai ${proofDocSimple}.`,
        },
      ],
      { align: 'both', after: 120 },
    ),
  )

  const defaultSellerName =
    items.length === 1 && readText(items[0]?.supplierName)
      ? formatCapitalizedWords(readText(items[0].supplierName))
      : '........................................................'

  const baRows = (
    hasDownPayment
      ? [
          [
            'Tanggal Berita Acara Ijab Kabul',
            '........................................................',
          ],
          [
            'Status Pengadaan (Tahap I)',
            `Objek dibeli Wakil atas nama PIHAK PERTAMA (dana PIHAK PERTAMA + Dana Partisipasi Pembeli); ${proofDocShort} & ${photoProofLabel} terlampir`,
          ],
          [sellerFormLabel, defaultSellerName],
          [
            'Total Harga Objek Riil (Tsamān)',
            `Rp ..................................   (paling banyak Rp${rp(totalAsset)})`,
          ],
          [
            'Dikurangi Dana Partisipasi Pembeli',
            `Rp${rp(downPayment)}   (dana sendiri Pembeli, tanpa margin)`,
          ],
          [
            'Sisa Pokok Dibiayai PIHAK PERTAMA',
            `Rp ..................................   (= Nilai Riil − Rp${rp(downPayment)}, maks. Rp${rp(p)})`,
          ],
          [
            'Pengembalian Sisa Dana Wakalah',
            `Rp ..................................   (= Rp${rp(p)} − Sisa Pokok di atas)`,
          ],
          [
            'Margin Keuntungan Disepakati (Ribh)',
            `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya`,
          ],
          [
            'Total Kewajiban Angsuran Final',
            `Rp ..................................   (= Pokok Riil + Margin Final di atas)`,
          ],
          [
            'Angsuran per Bulan Final',
            `Rp ..................................   (= Total Kewajiban Final ÷ ${tenor} bulan)`,
          ],
          [
            'Tanggal Jatuh Tempo Angsuran ke-1',
            'Tanggal 25 bulan ........................ tahun 20......',
          ],
          [
            'Status Qabdh & Risiko',
            'Kepemilikan & Qabdh objek resmi beralih ke Pembeli sejak BA ditandatangani',
          ],
        ]
      : [
          [
            'Tanggal Berita Acara Ijab Kabul',
            '........................................................',
          ],
          [
            'Status Pengadaan (Tahap I)',
            `Objek dibeli Wakil atas nama PIHAK PERTAMA; ${proofDocShort} & ${photoProofLabel} terlampir`,
          ],
          [sellerFormLabel, defaultSellerName],
          [
            'Total Harga Pokok Riil (Tsamān)',
            `Rp ..................................   (paling banyak Rp${rp(p)})`,
          ],
          [
            'Pengembalian Sisa Dana Wakalah',
            `Rp ..................................   (= Rp${rp(p)} − Nilai Riil)`,
          ],
          [
            'Margin Keuntungan Disepakati (Ribh)',
            `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya`,
          ],
          [
            'Total Harga Murabahah Final',
            `Rp ..................................   (= Pokok Riil + Margin Final di atas)`,
          ],
          [
            'Angsuran per Bulan Final',
            `Rp ..................................   (= Total Harga Murabahah Final ÷ ${tenor} bulan)`,
          ],
          [
            'Tanggal Jatuh Tempo Angsuran ke-1',
            'Tanggal 25 bulan ........................ tahun 20......',
          ],
          [
            'Status Qabdh & Risiko',
            'Kepemilikan & Qabdh objek resmi beralih ke Pembeli sejak BA ditandatangani',
          ],
        ]
  ).map(
    ([lbl, val]) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        3450,
        paraXml([{ text: lbl, bold: true, size: 14 }], { align: 'left', after: 0 }),
        { fill: 'e6f4ee', vAlign: 'center', marTop: 65, marSide: 110 },
      )}${tableCellXml(6188, paraXml([{ text: val, size: 14 }], { align: 'left', after: 0 }), {
        vAlign: 'center',
        marTop: 65,
        marSide: 110,
      })}</w:tr>`,
  )
  parts.push(fixedTableXml([3450, 6188], baRows))

  parts.push(
    paraXml(
      [
        {
          text: `Dengan menandatangani Berita Acara ini, PIHAK PERTAMA menyatakan menyerahkan/menjual objek modal usaha yang telah dibeli dan dikuasainya kepada PIHAK KEDUA (Ijab), dan PIHAK KEDUA menyatakan menerima pembelian objek modal usaha dengan Harga Murabahah Final tersebut secara sah dan sukarela (Kabul). ${proofDocSimple.charAt(0).toUpperCase() + proofDocSimple.slice(1)} serta ${photoProofLabel} wajib dilampirkan pada lembar belakang Berita Acara ini.`,
        },
      ],
      { align: 'both', before: 120, after: 160, keepNext: true },
    ),
  )
  parts.push(fixedTableXml([4819, 4819], receiptSigRows, { noBorders: true }))

  // ── LAMPIRAN E: RINGKASAN AKAD 1 HALAMAN (IKHTISAR MUDAH DIBACA) ──
  parts.push(sectionBannerXml('LAMPIRAN E', 'RINGKASAN AKAD (IKHTISAR MUDAH DIBACA)', true))
  parts.push(
    paraXml(
      [
        {
          text: `Lembar ringkasan ini disiapkan agar Pembeli (${applicantName}) dapat memahami seluruh angka utama, rumus penyesuaian nota, serta hak dan kewajiban secara jelas sebelum menandatangani perjanjian.`,
          italic: true,
          size: 14,
        },
      ],
      { align: 'both', keepNext: true, after: 100 },
    ),
  )
  const summaryPageRows = [
    ['Nomor Kontrak & Tanggal Draft', `${displayContractNumber} · ${dateLong}`],
    ['Nama Pembeli / Unit Usaha', `${applicantName} · ${businessName} (${businessSector})`],
    [
      'Barang Modal yang Dibiayai',
      items
        .map((i) => {
          const name = readText(i.itemName)
          return name ? formatCapitalizedWords(name) : '(belum diisi)'
        })
        .join('; '),
    ],
    ...(hasDownPayment
      ? [
          [
            'Pagu Total Harga Objek & Dana Partisipasi',
            `Total objek paling banyak ${rpWords(totalAsset)}, terdiri dari Dana Partisipasi Pembeli ${rpWords(downPayment)} (tanpa margin) + Pembiayaan PIHAK PERTAMA maksimal ${rpWords(p)} (ditransfer 100% TANPA potongan administrasi).`,
          ],
          [
            'Rumus Harga Pokok & Total Angsuran Final',
            `Pokok Riil = Nilai ${proofDocShort} − Dana Partisipasi Rp${rp(downPayment)}. Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya. Perkiraan total pada pagu penuh: ${rpWords(total)} (setara ~${monthlyFlatRateLabel} flat/bln dari porsi PIHAK PERTAMA).`,
          ],
        ]
      : [
          [
            'Pagu Dana Wakalah Objek (Tsamān Maks.)',
            `Paling banyak ${rpWords(p)} (ditransfer 100% TANPA potongan administrasi)`,
          ],
          [
            'Rumus Harga Pokok & Total Harga Jual Final',
            `Margin = ${marginPctLabel} × pokok yang benar-benar dibiayai PIHAK PERTAMA, dikunci pada Berita Acara dan tidak berubah sesudahnya. Perkiraan pada pagu penuh: ${rpWords(total)} (setara ~${monthlyFlatRateLabel} flat/bln dari pagu; karena dicicil bulanan, rata-rata dana terpakai lebih kecil dari pagu).`,
          ],
        ]),
    [
      'Perkiraan Angsuran per Bulan (Pagu Penuh)',
      `${tenor} bulan · est. Rp${rp(monthly)} / bulan (dihitung ulang di Lampiran D jika nota < pagu)`,
    ],
    [
      'Mulai Jatuh Tempo Angsuran',
      'Tanggal 25 bulan berikutnya setelah Berita Acara Ijab Kabul ditandatangani',
    ],
    ['Rekening Tujuan Pembayaran', 'BRI 044301001341566 a.n. PT Vworks Kolaborasi Bersama'],
    [
      'Hak Utama Pembeli (PIHAK KEDUA)',
      'Jual beli baru sah di Berita Acara Ijab Kabul (risiko sebelum BA di PIHAK PERTAMA kecuali kelalaian wakil); pelunasan dipercepat tanpa penalti; musyawarah keringanan jika mu’sir tanpa denda; data pribadi rahasia; tanpa penitipan dokumen asli; berhak menerima salinan lengkap akad.',
    ],
  ].map(
    ([lbl, val]) =>
      `<w:tr><w:trPr><w:cantSplit w:val="1"/></w:trPr>${tableCellXml(
        3350,
        paraXml([{ text: lbl, bold: true, size: 14 }], { align: 'left', after: 0 }),
        { fill: 'e6f4ee', vAlign: 'center', marTop: 65, marSide: 110 },
      )}${tableCellXml(6288, paraXml([{ text: val, size: 14 }], { align: 'both', after: 0 }), {
        vAlign: 'center',
        marTop: 65,
        marSide: 110,
      })}</w:tr>`,
  )
  parts.push(fixedTableXml([3350, 6288], summaryPageRows))

  const extraNumberingXml = [12, 13, 14, 15, 16, 17, 18]
    .map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="4"/></w:num>`)
    .join('')

  return {
    bodyContentXml: parts.join(''),
    documentNumber,
    extraNumberingXml,
  }
}
