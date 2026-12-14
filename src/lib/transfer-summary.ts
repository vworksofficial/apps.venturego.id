import type { FinancingApplicationRecord } from './firebase-data'
import { calculateFullCoverBudget, normalizeFullCoverBudget } from './full-cover-budget'
import { formatBankName, formatCapitalizedWords } from './text-format'

export type AdditionalRecipient = {
  id: string
  title: string
  bank: string
  accountName: string
  accountNumber: string
  amount: number
  notes: string
}

export type TransferDetailsState = {
  principal: number
  adminFee: number
  adminVworks: number
  adminOperasional: number
  lpkAmount: number
  lpkBank: string
  lpkAccountName: string
  lpkAccountNumber: string
  lpkNotes: string
  additionalRecipients: AdditionalRecipient[]
  pocketMoney: number
  applicantBank: string
  applicantAccountName: string
  applicantAccountNumber: string
  applicantNotes: string
  operasionalBank: string
  operasionalAccountNumber: string
  operasionalRecipientName: string
}

export function formatThousandsNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Math.round(value).toLocaleString('id-ID')
}

export function parseThousandsInput(value: string): number {
  return Number(value.replace(/\D/g, '')) || 0
}

export function createInitialTransferState(app: FinancingApplicationRecord): TransferDetailsState {
  const plan = app.financialPlan ?? {}
  const personal = (app.personalDetails ?? {}) as Record<string, unknown>
  const bankAccounts = (personal.bankAccounts ?? {}) as {
    applicant?: Record<string, unknown>
    lpk?: Record<string, unknown>
  }
  const departure = (app.departureDetails ?? {}) as Record<string, unknown>

  const planPrincipal = Number(plan.principal)
  const departurePrincipal = Number(departure.requestedFinancingAmount)
  const principal =
    Number.isSafeInteger(planPrincipal) && planPrincipal > 0
      ? planPrincipal
      : Number.isSafeInteger(departurePrincipal) && departurePrincipal > 0
        ? departurePrincipal
        : 0

  const adminFee = Math.round(principal * 0.05)
  const adminVworks = Math.round(adminFee * 0.6)
  const adminOperasional = adminFee - adminVworks
  const netAmount = Math.max(0, principal - adminFee)

  const savedInvoice = Number(plan.hppLpkInvoiceAmount)
  const departureInvoice = Number(departure.outstandingLPKAmount)
  const lpkAmount =
    Number.isSafeInteger(savedInvoice) && savedInvoice >= 0
      ? savedInvoice
      : Number.isSafeInteger(departureInvoice) && departureInvoice >= 0
        ? departureInvoice
        : 0

  const savedPocketMoney = Number(plan.hppPocketMoneyAmount)
  const pocketMoney =
    Number.isSafeInteger(savedPocketMoney) && savedPocketMoney >= 0
      ? savedPocketMoney
      : Math.max(0, netAmount - lpkAmount)

  const lpkBank = formatBankName(String(bankAccounts.lpk?.bankName ?? ''))
  const lpkAccountName =
    String(bankAccounts.lpk?.accountName ?? '').trim() ||
    (app.lpkName ? `LPK ${app.lpkName}` : 'LPK Mitra')
  const lpkAccountNumber = String(bankAccounts.lpk?.accountNumber ?? '').trim()

  const applicantBank = formatBankName(String(bankAccounts.applicant?.bankName ?? ''))
  const applicantAccountNumber = String(bankAccounts.applicant?.accountNumber ?? '').trim()
  const formattedApplicantName = formatCapitalizedWords(app.applicantName) || app.applicantName
  const applicantAccountName =
    formatCapitalizedWords(String(bankAccounts.applicant?.accountName ?? '').trim()) ||
    formattedApplicantName

  return {
    principal,
    adminFee,
    adminVworks,
    adminOperasional,
    lpkAmount,
    lpkBank,
    lpkAccountName,
    lpkAccountNumber,
    lpkNotes: formattedApplicantName,
    additionalRecipients: [],
    pocketMoney,
    applicantBank,
    applicantAccountName,
    applicantAccountNumber,
    applicantNotes: `Uang Saku ${formattedApplicantName}`,
    operasionalBank: formatBankName('Jenius SMBC Indonesia'),
    operasionalAccountNumber: '90020422216',
    operasionalRecipientName: formatCapitalizedWords('Panut'),
  }
}

export function formatDisplayApplicationId(id: string): string {
  if (!id) return ''
  const parts = id.split('-')
  if (parts.length >= 2) return `VSV-${parts[parts.length - 1]}`
  return id
}

export function buildDepartureTransferHeader(
  appOrHeader: FinancingApplicationRecord | string,
  fallbackName = '',
): { header: string; applicantName: string } {
  if (typeof appOrHeader === 'string') {
    const formattedFallback = formatCapitalizedWords(fallbackName) || fallbackName
    return {
      header: appOrHeader,
      applicantName: formattedFallback,
    }
  }

  const app = appOrHeader
  const formattedName = formatCapitalizedWords(app.applicantName) || app.applicantName
  const akadDoc = app.financialPlan?.akadDocument
  const nis =
    akadDoc && typeof akadDoc === 'object'
      ? String((akadDoc as Record<string, unknown>).studentNumber ?? '').trim()
      : ''

  if (nis) {
    return {
      header: `${nis}.\n${formattedName}`,
      applicantName: formattedName,
    }
  }

  // Jika siswa belum memiliki NIS: Info kode ID pengajuannya lalu enter baru nama lengkap
  const displayId = formatDisplayApplicationId(app.applicationId)
  return {
    header: `${displayId}\n${formattedName}`,
    applicantName: formattedName,
  }
}

/**
 * Menghasilkan format pesan WhatsApp resmi untuk finance / tukang transfer.
 */
export function buildDepartureTransferWhatsappMessage(
  appOrHeader: FinancingApplicationRecord | string,
  state: TransferDetailsState,
  fallbackName = '',
): string {
  const { header, applicantName } = buildDepartureTransferHeader(appOrHeader, fallbackName)
  const netCair = Math.max(0, state.principal - state.adminFee)
  const lpkBank = formatBankName(state.lpkBank)
  const lpkBankLine = `${lpkBank ? `${lpkBank}. ` : ''}${state.lpkAccountNumber || '....................'}`
  const applicantBank = formatBankName(state.applicantBank)
  const applicantBankLine = `${applicantBank ? `${applicantBank}. ` : ''}${state.applicantAccountNumber || '....................'}`
  const applicantHolder =
    formatCapitalizedWords(state.applicantAccountName) || applicantName || 'Siswa'
  const operasionalBank = formatBankName(state.operasionalBank) || 'Jenius SMBC Indonesia'
  const operasionalRecipient = formatCapitalizedWords(state.operasionalRecipientName) || 'Panut'

  const lines: string[] = [
    header,
    '',
    '*PLAFON PEMBIAYAAN*',
    `Rp${formatThousandsNumber(state.principal)}`,
    '',
    '*Jasa Administrasi 5%*',
    `Rp${formatThousandsNumber(state.adminFee)}`,
    '_*Alokasi*_',
    `- Rp${formatThousandsNumber(state.adminVworks)} (PT Vworks Kolaborasi Bersama)`,
    `- Rp${formatThousandsNumber(state.adminOperasional)} (Operasional Pencairan)`,
    '',
    '*JUMLAH CAIR / NAFAQAH*',
    `Rp${formatThousandsNumber(netCair)}`,
    '',
    '*Sisa Beban LPK*',
    `Rp${formatThousandsNumber(state.lpkAmount)}`,
    lpkBankLine,
    `A.n. ${state.lpkAccountName || 'LPK'}`,
    `Ket. ${formatCapitalizedWords(state.lpkNotes) || applicantName}`,
  ]

  // Tambahkan penerima komisi / LPK lain jika ada
  for (const recipient of state.additionalRecipients) {
    const recBank = formatBankName(recipient.bank)
    const recBankLine = `${recBank ? `${recBank}. ` : ''}${recipient.accountNumber || '....................'}`
    lines.push(
      '',
      `*${recipient.title || 'Pencairan Komisi / LPK Lain'}*`,
      `Rp${formatThousandsNumber(recipient.amount)}`,
      recBankLine,
      `A.n. ${formatCapitalizedWords(recipient.accountName) || 'Penerima'}`,
      `Ket. ${formatCapitalizedWords(recipient.notes) || applicantName}`,
    )
  }

  lines.push(
    '',
    '*Uang Saku Siswa (Nafaqah)*',
    `Rp${formatThousandsNumber(state.pocketMoney)}`,
    applicantBankLine,
    `A.n. ${applicantHolder}`,
    `Ket. ${formatCapitalizedWords(state.applicantNotes) || `Uang Saku ${applicantName}`}`,
    '',
    'Notes:',
    '*Operasional Pencairan*',
    `Rp${formatThousandsNumber(state.adminOperasional)}`,
    operasionalBank,
    state.operasionalAccountNumber || '90020422216',
    `A.n ${operasionalRecipient}`,
    `Ket. Operasional ${applicantName}`,
  )

  return lines.join('\n')
}

export function buildFullCoverTransferWhatsappMessage(
  app: FinancingApplicationRecord,
  state: TransferDetailsState,
): string {
  const { header, applicantName } = buildDepartureTransferHeader(app)
  const budget = normalizeFullCoverBudget(app.financialPlan.fullCoverBudget)
  if (!budget) {
    return [
      header,
      '',
      'Rincian Budgeting Full Cover belum tersedia. Simpan rincian kebutuhan terlebih dahulu.',
    ].join('\n')
  }

  const totals = calculateFullCoverBudget(budget)
  const stageOneStudentAmount =
    budget.registrationMcuAmount + totals.languageAllowanceTotal + totals.skillAllowanceTotal
  const stageOneTotal = budget.languageTuitionTotal + stageOneStudentAmount
  const stageTwoTotal = budget.skillTrainingAmount + budget.departureAllowanceAmount
  const lpkBank = [formatBankName(state.lpkBank), state.lpkAccountNumber].filter(Boolean).join('. ')
  const studentBank = [formatBankName(state.applicantBank), state.applicantAccountNumber]
    .filter(Boolean)
    .join('. ')
  const lpkName = state.lpkAccountName || `LPK ${app.lpkName || 'Mitra'}`
  const studentAccountName = formatCapitalizedWords(state.applicantAccountName) || applicantName

  return [
    header,
    '',
    '*PLAFON PEMBIAYAAN*',
    `Rp${formatThousandsNumber(totals.nafaqahTotal)}`,
    '',
    'Rencana Pencairan',
    `*Tahap 1* = Rp${formatThousandsNumber(stageOneTotal)}`,
    `*Tahap 2* = Rp${formatThousandsNumber(stageTwoTotal)}`,
    '',
    'Realisasi Pencairan',
    '*Detail Pencairan Tahap 1*',
    '',
    '*_Pelatihan Tahap 1 (Pelatihan bahasa)_*',
    lpkName,
    `Rp${formatThousandsNumber(budget.languageTuitionTotal)}`,
    lpkBank || 'Nomor rekening LPK belum diatur',
    lpkName,
    `Ket. ${applicantName} (Pelatihan Tahap 1)`,
    '',
    '*_Uang Saku Pelatihan + MCU & Pendaftaran_*',
    studentAccountName,
    `Rp${formatThousandsNumber(stageOneStudentAmount)}`,
    studentBank || 'Nomor rekening siswa belum diatur',
    studentAccountName,
    `Ket. ${applicantName} (Uang Saku Tahap 1 & 2 + MCU / Pendaftaran)`,
    '',
    '----------------',
    'Masa Pelatihan',
    '----------------',
    '',
    '*Detail Pencairan Tahap 2*',
    '',
    '*_Pelatihan Tahap 2 (Pelatihan keterampilan)_*',
    lpkName,
    `Rp${formatThousandsNumber(budget.skillTrainingAmount)}`,
    lpkBank || 'Nomor rekening LPK belum diatur',
    lpkName,
    `Ket. ${applicantName} (Pelatihan Tahap 2)`,
    '',
    '*_Uang Saku Keberangkatan_*',
    studentAccountName,
    `Rp${formatThousandsNumber(budget.departureAllowanceAmount)}`,
    studentBank || 'Nomor rekening siswa belum diatur',
    studentAccountName,
    `Ket. ${applicantName} (Uang Saku Keberangkatan)`,
  ].join('\n')
}

export function buildTransferWhatsappMessage(
  app: FinancingApplicationRecord,
  state: TransferDetailsState,
): string {
  return app.product === 'FULL_COVER'
    ? buildFullCoverTransferWhatsappMessage(app, state)
    : buildDepartureTransferWhatsappMessage(app, state)
}
