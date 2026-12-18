import {
  calculateFullCoverBudget,
  calculateFullCoverCharges,
  normalizeFullCoverBudget,
} from '@/lib/full-cover-budget'

export type InstallmentScheduleRow = {
  installment: number
  dueDate: string
  amount: number
}

const asSafeInteger = (value: unknown) => {
  const number = Number(value)
  return Number.isSafeInteger(number) ? number : null
}

/** Resolve the same installment amounts for the applicant UI and payment-proof API. */
export function resolveInstallmentSchedule(
  product: unknown,
  financialPlan: Record<string, unknown>,
  destination?: unknown,
): InstallmentScheduleRow[] {
  const isFullCover = product === 'FULL_COVER'
  const savedRows = Array.isArray(financialPlan.schedule)
    ? financialPlan.schedule.flatMap((value): InstallmentScheduleRow[] => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return []
        const row = value as Record<string, unknown>
        const installment = asSafeInteger(row.installment)
        const amount = asSafeInteger(row.amount)
        if (
          !installment ||
          installment < 1 ||
          installment > 36 ||
          amount === null ||
          amount < 1 ||
          typeof row.dueDate !== 'string'
        ) {
          return []
        }
        return [{ installment, dueDate: row.dueDate, amount }]
      })
    : []
  const savedByInstallment = new Map(savedRows.map((row) => [row.installment, row]))
  const savedCount = savedRows.reduce((count, row) => Math.max(count, row.installment), 0)
  const termsCount = asSafeInteger(
    isFullCover || product === 'ALUMNI_FINANCING'
      ? financialPlan.tenorMonths
      : financialPlan.installmentCount,
  )
  const count = Math.min(36, Math.max(savedCount, termsCount ?? 0))
  if (count < 1) return []
  if (
    savedCount === count &&
    savedRows.length === count &&
    Array.from({ length: count }, (_, index) => savedByInstallment.has(index + 1)).every(Boolean)
  ) {
    return Array.from({ length: count }, (_, index) => savedByInstallment.get(index + 1)!)
  }

  const normalizedBudget = isFullCover
    ? normalizeFullCoverBudget(financialPlan.fullCoverBudget)
    : null
  const fullCoverBudget = normalizedBudget ? calculateFullCoverBudget(normalizedBudget) : null
  const fullCoverCharges = fullCoverBudget
    ? calculateFullCoverCharges(fullCoverBudget.nafaqahTotal, destination, termsCount ?? undefined)
    : null
  const fullCoverUjrah =
    asSafeInteger(financialPlan.ujrahTotal) || fullCoverCharges?.ujrahTotal || 0
  const fullCoverJuala =
    asSafeInteger(financialPlan.jualaTotal) || fullCoverCharges?.jualaTotal || 0
  const fullCoverObligation =
    asSafeInteger(financialPlan.totalObligation) ||
    (fullCoverBudget ? fullCoverBudget.nafaqahTotal + fullCoverUjrah : 0)
  const total = isFullCover
    ? asSafeInteger(financialPlan.totalObligationIfCoe) || fullCoverObligation + fullCoverJuala
    : (asSafeInteger(financialPlan.totalObligation) ?? 0)
  if (total < 1) return []

  const regularAmount =
    asSafeInteger(
      isFullCover
        ? financialPlan.monthlyInstallmentAfterCoe
        : financialPlan.monthlyInstallmentAmount,
    ) || Math.floor(total / count)
  const fallbackFinalAmount = isFullCover
    ? asSafeInteger(financialPlan.finalInstallmentAfterCoe) || regularAmount
    : total - regularAmount * (count - 1)
  if (regularAmount < 1 || fallbackFinalAmount < 1) return []

  return Array.from({ length: count }, (_, index) => {
    const installment = index + 1
    const saved = savedByInstallment.get(installment)
    return {
      installment,
      dueDate: saved?.dueDate ?? '',
      amount: saved?.amount ?? (installment === count ? fallbackFinalAmount : regularAmount),
    }
  })
}

export type DynamicInstallmentScheduleRow = InstallmentScheduleRow & {
  paid: boolean
  isEarlySettled: boolean
  paidAmount: number
  paidDate?: string | null
}

/**
 * Calculates a dynamic installment schedule based on actual payment history.
 * - Paid installments reflect the real amount paid.
 * - Unpaid installments are dynamically re-amortized from the remaining obligation.
 * - If fully settled before the tenor ends, remaining months are marked as early settled (Bebas Angsuran).
 */
export function calculateDynamicInstallmentSchedule(params: {
  baseSchedule: InstallmentScheduleRow[]
  totalObligation: number
  payments?: Array<{
    status?: unknown
    installmentNumber?: unknown
    amount?: unknown
    paidAt?: unknown
    createdAt?: unknown
  }> | null
  paidInstallmentNumbers?: Iterable<number> | null
  applicationStatus?: string | null
}): DynamicInstallmentScheduleRow[] {
  const { baseSchedule, totalObligation, payments, paidInstallmentNumbers, applicationStatus } =
    params
  if (baseSchedule.length === 0) return []

  const paidByInstallment = new Map<number, number>()
  const paidDateByInstallment = new Map<number, string>()
  let totalPaidAmount = 0
  if (Array.isArray(payments)) {
    for (const payment of payments) {
      if (!payment || typeof payment !== 'object') continue
      if (payment.status !== 'PAID') continue
      const installmentNumber = Number(payment.installmentNumber)
      const amount = Number(payment.amount)
      if (Number.isSafeInteger(amount) && amount > 0) {
        totalPaidAmount += amount
        if (Number.isSafeInteger(installmentNumber) && installmentNumber > 0) {
          paidByInstallment.set(
            installmentNumber,
            (paidByInstallment.get(installmentNumber) ?? 0) + amount,
          )
          const rawDate =
            typeof payment.paidAt === 'string' && payment.paidAt
              ? payment.paidAt
              : typeof payment.createdAt === 'string' && payment.createdAt
                ? payment.createdAt
                : ''
          if (rawDate) {
            paidDateByInstallment.set(installmentNumber, rawDate)
          }
        }
      }
    }
  }

  const paidSet = new Set<number>()
  if (paidInstallmentNumbers) {
    for (const item of paidInstallmentNumbers) {
      const num = Number(item)
      if (Number.isInteger(num) && num > 0) paidSet.add(num)
    }
  }
  for (const [inst, amt] of paidByInstallment.entries()) {
    if (amt > 0) paidSet.add(inst)
  }

  const hasPaymentRecords = paidByInstallment.size > 0
  const isSettled =
    applicationStatus === 'COMPLETED' || (totalObligation > 0 && totalPaidAmount >= totalObligation)

  if (isSettled) {
    return baseSchedule.map((row) => {
      // When real payment records exist, do not synthesize schedule amounts for extra
      // paidInstallments entries left over from legacy closure markers; mark them early-settled.
      const actualPaid = hasPaymentRecords
        ? (paidByInstallment.get(row.installment) ?? 0)
        : paidSet.has(row.installment)
          ? row.amount
          : 0
      const hadPayment = actualPaid > 0
      return {
        ...row,
        amount: actualPaid,
        paid: true,
        isEarlySettled: !hadPayment,
        paidAmount: actualPaid,
        paidDate: hadPayment ? (paidDateByInstallment.get(row.installment) ?? null) : null,
      }
    })
  }

  const unpaidRows = baseSchedule.filter((row) => !paidSet.has(row.installment))
  const remainingObligation = Math.max(0, totalObligation - totalPaidAmount)
  const regularDraft =
    unpaidRows.length > 0 ? Math.floor(remainingObligation / unpaidRows.length) : 0
  const finalDraft =
    unpaidRows.length > 0 ? remainingObligation - regularDraft * (unpaidRows.length - 1) : 0

  return baseSchedule.map((row) => {
    const isPaid = paidSet.has(row.installment)
    if (isPaid) {
      const actualPaid = paidByInstallment.get(row.installment) ?? row.amount
      return {
        ...row,
        amount: actualPaid,
        paid: true,
        isEarlySettled: false,
        paidAmount: actualPaid,
        paidDate: paidDateByInstallment.get(row.installment) ?? null,
      }
    }

    const unpaidIndex = unpaidRows.findIndex((unpaid) => unpaid.installment === row.installment)
    const isLastUnpaid = unpaidIndex === unpaidRows.length - 1
    const draftAmount = isLastUnpaid ? finalDraft : regularDraft

    return {
      ...row,
      amount: Math.max(0, draftAmount),
      paid: false,
      isEarlySettled: false,
      paidAmount: 0,
      paidDate: null,
    }
  })
}
