import {
  DEPARTURE_ADMIN_FEE_RATE,
  DEPARTURE_UJRAH_RATE_PER_MONTH,
  DEPARTURE_UJRAH_TENOR_MONTHS,
  TURKEY_DEPARTURE_UJRAH_RATE_PER_MONTH,
  getDefaultDepartureTenor,
  getDepartureTenorOptions,
  getDepartureUjrahRate,
} from './departure-financing'
import {
  calculateFullCoverCharges,
  getDefaultFullCoverTenor,
  getFullCoverChargeRates,
  getFullCoverTenorOptions,
} from './full-cover-budget'
import { MURABAHAH_MONTHLY_MARGIN_RATE, calculateAlumniMarginAmount } from './murabahah-financing'

export const FINANCING_TENOR_MONTHS = DEPARTURE_UJRAH_TENOR_MONTHS
export const UJRAH_RATE_PER_MONTH = DEPARTURE_UJRAH_RATE_PER_MONTH
export const TURKEY_UJRAH_RATE_PER_MONTH = TURKEY_DEPARTURE_UJRAH_RATE_PER_MONTH
export { DEPARTURE_ADMIN_FEE_RATE }

export type SimulationProgram = 'FULL_COVER' | 'DEPARTURE_BRIDGING' | 'ALUMNI_FINANCING'
export type SimulationDestination = 'JAPAN' | 'TURKEY'

export const FINANCING_OPTIONS = [
  { amount: 31_000_000, label: 'Rp31.000.000' },
  { amount: 33_000_000, label: 'Rp33.000.000' },
  { amount: 36_000_000, label: 'Rp36.000.000' },
  { amount: 40_000_000, label: 'Rp40.000.000' },
] as const

export const TURKEY_FINANCING_OPTIONS = [
  { amount: 4_000_000, label: 'Rp4.000.000' },
  { amount: 8_000_000, label: 'Rp8.000.000' },
  { amount: 12_000_000, label: 'Rp12.000.000' },
  { amount: 16_000_000, label: 'Rp16.000.000' },
  { amount: 20_000_000, label: 'Rp20.000.000' },
  { amount: 24_000_000, label: 'Rp24.000.000' },
  { amount: 28_000_000, label: 'Rp28.000.000' },
] as const

export const FULL_COVER_JAPAN_SIMULATION_OPTIONS = [
  { amount: 25_000_000, label: 'Rp25.000.000' },
  { amount: 30_000_000, label: 'Rp30.000.000' },
  { amount: 35_000_000, label: 'Rp35.000.000' },
  { amount: 40_000_000, label: 'Rp40.000.000' },
  { amount: 45_000_000, label: 'Rp45.000.000' },
  { amount: 50_000_000, label: 'Rp50.000.000' },
] as const

export const FULL_COVER_TURKEY_SIMULATION_OPTIONS = [
  { amount: 12_000_000, label: 'Rp12.000.000' },
  { amount: 16_000_000, label: 'Rp16.000.000' },
  { amount: 20_000_000, label: 'Rp20.000.000' },
  { amount: 24_000_000, label: 'Rp24.000.000' },
  { amount: 28_000_000, label: 'Rp28.000.000' },
  { amount: 32_000_000, label: 'Rp32.000.000' },
] as const

export const ALUMNI_SIMULATION_OPTIONS = [
  { amount: 5_000_000, label: 'Rp5.000.000' },
  { amount: 10_000_000, label: 'Rp10.000.000' },
  { amount: 15_000_000, label: 'Rp15.000.000' },
  { amount: 20_000_000, label: 'Rp20.000.000' },
  { amount: 30_000_000, label: 'Rp30.000.000' },
  { amount: 40_000_000, label: 'Rp40.000.000' },
  { amount: 50_000_000, label: 'Rp50.000.000' },
  { amount: 75_000_000, label: 'Rp75.000.000' },
  { amount: 100_000_000, label: 'Rp100.000.000' },
] as const

export const getFinancingOptions = (destination: 'JAPAN' | 'TURKEY') =>
  destination === 'TURKEY' ? TURKEY_FINANCING_OPTIONS : FINANCING_OPTIONS

export function getSimulationAmountOptions(
  program: SimulationProgram,
  destination: SimulationDestination,
): readonly { amount: number; label: string }[] {
  if (program === 'ALUMNI_FINANCING') return ALUMNI_SIMULATION_OPTIONS
  if (program === 'FULL_COVER') {
    return destination === 'TURKEY'
      ? FULL_COVER_TURKEY_SIMULATION_OPTIONS
      : FULL_COVER_JAPAN_SIMULATION_OPTIONS
  }
  return getFinancingOptions(destination)
}

export function getSimulationTenorOptions(
  program: SimulationProgram,
  destination: SimulationDestination,
): readonly number[] {
  if (program === 'ALUMNI_FINANCING') return [6, 12, 18, 24, 36]
  if (program === 'FULL_COVER') return getFullCoverTenorOptions(destination)
  return getDepartureTenorOptions(destination)
}

export function getDefaultSimulationTenor(
  program: SimulationProgram,
  destination: SimulationDestination,
): number {
  if (program === 'ALUMNI_FINANCING') return 12
  if (program === 'FULL_COVER') return getDefaultFullCoverTenor(destination)
  return getDefaultDepartureTenor(destination)
}

export type FinancingAmount = (typeof FINANCING_OPTIONS)[number]['amount']

export type WakalahPlan = {
  nafaqahTotal: number
  ujrahTotal: number
  totalObligation: number
  tenorMonths: number
  monthlyInstallment: number
  finalInstallment: number
}

export const formatRupiah = (value: number) =>
  `Rp${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

export const isFinancingAmount = (value: number): value is FinancingAmount =>
  FINANCING_OPTIONS.some((option) => option.amount === value)

export function calculateWakalahPlan(
  principal: number,
  tenorMonths: number = FINANCING_TENOR_MONTHS,
  monthlyRate: number = UJRAH_RATE_PER_MONTH,
): WakalahPlan {
  const safeTenor = Math.max(1, Math.round(tenorMonths) || FINANCING_TENOR_MONTHS)
  const ujrahTotal = Math.round(principal * monthlyRate * safeTenor)
  const totalObligation = principal + ujrahTotal
  const monthlyInstallment = Math.round(totalObligation / safeTenor)
  const finalInstallment = totalObligation - monthlyInstallment * (safeTenor - 1)

  return {
    nafaqahTotal: principal,
    ujrahTotal,
    totalObligation,
    tenorMonths: safeTenor,
    monthlyInstallment,
    finalInstallment,
  }
}

export type SimulationEstimate = {
  program: SimulationProgram
  destination: SimulationDestination | null
  principal: number
  adminFee: number
  netNafaqah: number
  ujrahTotal: number
  jualaTotal: number
  marginTotal: number
  totalObligation: number
  tenorMonths: number
  monthlyInstallment: number
  monthlyRatePctLabel: string
  totalFeePctLabel: string
  jualaPctLabel: string
}

const formatPct = (pct: number) =>
  `${Number(pct.toFixed(2)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`

/**
 * Menghitung estimasi simulasi pembiayaan untuk 3 program VentureGo VSV:
 * - Dana Keberangkatan: Jepang 2,4%/bln + admin 5%; Turki 2,5%/bln (4/6 bln) + admin 5%.
 * - Full Cover: Jepang = Ujrah 10% + Ju'alah 30% (tenor 12/18/24);
 *   Turki = rencana 2,5%/bln × tenor (6/9/12 bln -> 15%/22,5%/30%, rincian Ujrah 10% + Ju'alah 5%/12,5%/20%).
 * - Modal Alumni (Murabahah): Margin 2,4%/bln × tenor, tanpa potongan admin (0%).
 */
export function calculateProgramSimulation(params: {
  program: SimulationProgram
  destination: SimulationDestination
  amount: number
  tenorMonths: number
}): SimulationEstimate {
  const { program, destination, amount, tenorMonths } = params
  const safeTenor = Math.max(1, Math.round(tenorMonths) || 12)

  if (program === 'ALUMNI_FINANCING') {
    const rate = MURABAHAH_MONTHLY_MARGIN_RATE
    const marginTotal = calculateAlumniMarginAmount(amount, safeTenor)
    const totalObligation = amount + marginTotal
    const monthlyInstallment = Math.floor(totalObligation / safeTenor)
    return {
      program,
      destination: null,
      principal: amount,
      adminFee: 0,
      netNafaqah: amount,
      ujrahTotal: 0,
      jualaTotal: 0,
      marginTotal,
      totalObligation,
      tenorMonths: safeTenor,
      monthlyInstallment,
      monthlyRatePctLabel: formatPct(rate * 100),
      totalFeePctLabel: formatPct(rate * safeTenor * 100),
      jualaPctLabel: '0%',
    }
  }

  if (program === 'FULL_COVER') {
    const { ujrahRate, jualaRate } = getFullCoverChargeRates(destination, safeTenor)
    const { ujrahTotal, jualaTotal } = calculateFullCoverCharges(amount, destination, safeTenor)
    const totalObligation = amount + ujrahTotal + jualaTotal
    const monthlyInstallment = Math.round(totalObligation / safeTenor)
    const totalFeePct = (ujrahRate + jualaRate) * 100
    return {
      program,
      destination,
      principal: amount,
      adminFee: 0,
      netNafaqah: amount,
      ujrahTotal,
      jualaTotal,
      marginTotal: 0,
      totalObligation,
      tenorMonths: safeTenor,
      monthlyInstallment,
      monthlyRatePctLabel: formatPct(totalFeePct / safeTenor),
      totalFeePctLabel: formatPct(totalFeePct),
      jualaPctLabel: formatPct(jualaRate * 100),
    }
  }

  const rate = getDepartureUjrahRate(destination)
  const adminFee = Math.round(amount * DEPARTURE_ADMIN_FEE_RATE)
  const netNafaqah = amount - adminFee
  const plan = calculateWakalahPlan(amount, safeTenor, rate)
  return {
    program,
    destination,
    principal: amount,
    adminFee,
    netNafaqah,
    ujrahTotal: plan.ujrahTotal,
    jualaTotal: 0,
    marginTotal: 0,
    totalObligation: plan.totalObligation,
    tenorMonths: plan.tenorMonths,
    monthlyInstallment: plan.monthlyInstallment,
    monthlyRatePctLabel: formatPct(rate * 100),
    totalFeePctLabel: formatPct(rate * plan.tenorMonths * 100),
    jualaPctLabel: '0%',
  }
}
