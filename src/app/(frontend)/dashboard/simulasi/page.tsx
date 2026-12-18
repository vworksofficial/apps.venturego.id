'use client'

import { useMemo, useState } from 'react'
import {
  calculateProgramSimulation,
  formatRupiah,
  getDefaultSimulationTenor,
  getSimulationAmountOptions,
  getSimulationTenorOptions,
  type SimulationDestination,
  type SimulationProgram,
} from '@/lib/financing-plan'
import { DashboardCard, DashboardIcon, DashboardScaffold } from '../_components/dashboard-ui'
import { FormSelect } from '../../_components/form-select'

const PROGRAM_OPTIONS: { value: SimulationProgram; label: string }[] = [
  { value: 'FULL_COVER', label: 'Full Cover' },
  { value: 'DEPARTURE_BRIDGING', label: 'Dana Keberangkatan' },
  { value: 'ALUMNI_FINANCING', label: 'Modal Alumni' },
]

const PROGRAM_SUBTITLES: Record<SimulationProgram, string> = {
  FULL_COVER: 'Estimasi Wakalah bil Ujrah + Ju’alah',
  DEPARTURE_BRIDGING: 'Estimasi Wakalah bil Ujrah',
  ALUMNI_FINANCING: 'Estimasi Wakalah & Murabahah',
}

const PROGRAM_LABELS: Record<SimulationProgram, string> = {
  FULL_COVER: 'VSV Full Cover',
  DEPARTURE_BRIDGING: 'VSV Dana Keberangkatan',
  ALUMNI_FINANCING: 'VSV Modal Alumni',
}

export default function SimulationPage() {
  const [program, setProgram] = useState<SimulationProgram>('DEPARTURE_BRIDGING')
  const [destination, setDestination] = useState<SimulationDestination>('JAPAN')
  const [amount, setAmount] = useState<number>(
    getSimulationAmountOptions('DEPARTURE_BRIDGING', 'JAPAN')[0].amount,
  )
  const [tenorMonths, setTenorMonths] = useState<number>(
    getDefaultSimulationTenor('DEPARTURE_BRIDGING', 'JAPAN'),
  )

  const amountOptions = useMemo(
    () => getSimulationAmountOptions(program, destination),
    [program, destination],
  )
  const tenorOptions = useMemo(
    () => getSimulationTenorOptions(program, destination),
    [program, destination],
  )

  const simulation = useMemo(
    () =>
      calculateProgramSimulation({
        program,
        destination,
        amount,
        tenorMonths,
      }),
    [program, destination, amount, tenorMonths],
  )

  const handleProgramChange = (nextProgramValue: string) => {
    const nextProgram = nextProgramValue as SimulationProgram
    const nextAmountOptions = getSimulationAmountOptions(nextProgram, destination)
    setProgram(nextProgram)
    setAmount(nextAmountOptions[0].amount)
    setTenorMonths(getDefaultSimulationTenor(nextProgram, destination))
  }

  const handleDestinationChange = (nextDestinationValue: string) => {
    const nextDestination = nextDestinationValue as SimulationDestination
    const nextAmountOptions = getSimulationAmountOptions(program, nextDestination)
    setDestination(nextDestination)
    setAmount(nextAmountOptions[0].amount)
    setTenorMonths(getDefaultSimulationTenor(program, nextDestination))
  }

  const estimateRows = useMemo(() => {
    if (program === 'ALUMNI_FINANCING') {
      return [
        ['Program', PROGRAM_LABELS[program]],
        ['Pagu harga pokok (100% cair)', formatRupiah(simulation.principal)],
        ['Jasa administrasi (0%)', formatRupiah(0)],
        [
          `Estimasi margin (${simulation.monthlyRatePctLabel}/bln · ${simulation.totalFeePctLabel})`,
          formatRupiah(simulation.marginTotal),
        ],
        ['Total kewajiban', formatRupiah(simulation.totalObligation)],
        ['Tenor', `${simulation.tenorMonths} bulan`],
        ['Angsuran per bulan', formatRupiah(simulation.monthlyInstallment)],
      ] as const
    }

    if (program === 'FULL_COVER') {
      const countryLabel = destination === 'JAPAN' ? 'Jepang' : 'Turki'
      return [
        ['Program', PROGRAM_LABELS[program]],
        ['Negara tujuan', countryLabel],
        ['Estimasi Nafaqah (100% kebutuhan)', formatRupiah(simulation.principal)],
        ['Ujrah Wakalah (10%)', formatRupiah(simulation.ujrahTotal)],
        [`Ju’alah penempatan (${simulation.jualaPctLabel})`, formatRupiah(simulation.jualaTotal)],
        ['Total kewajiban', formatRupiah(simulation.totalObligation)],
        ['Tenor', `${simulation.tenorMonths} bulan`],
        ['Angsuran per bulan', formatRupiah(simulation.monthlyInstallment)],
      ] as const
    }

    return [
      ['Program', PROGRAM_LABELS[program]],
      ['Negara tujuan', destination === 'JAPAN' ? 'Jepang' : 'Turki'],
      ['Nominal pembiayaan', formatRupiah(simulation.principal)],
      ['Jasa administrasi (5%)', formatRupiah(simulation.adminFee)],
      ['Nafaqah setelah jasa administrasi', formatRupiah(simulation.netNafaqah)],
      [
        `Total ujrah (${simulation.monthlyRatePctLabel}/bln × ${simulation.tenorMonths} bln)`,
        formatRupiah(simulation.ujrahTotal),
      ],
      ['Total kewajiban', formatRupiah(simulation.totalObligation)],
      ['Tenor', `${simulation.tenorMonths} bulan`],
      ['Angsuran per bulan', formatRupiah(simulation.monthlyInstallment)],
    ] as const
  }, [program, destination, simulation])

  const installmentHint =
    program === 'ALUMNI_FINANCING'
      ? 'Angsuran dimulai tanggal 25 bulan berikutnya setelah Berita Acara Ijab Kabul ditandatangani.'
      : program === 'FULL_COVER'
        ? destination === 'TURKEY'
          ? 'Rencana simulasi Turki memakai total imbal jasa 2,5%/bulan (Ujrah Wakalah 10% + Ju’alah penempatan). Angsuran dimulai setelah penempatan kerja dan gaji pertama diterima.'
          : 'Angsuran dimulai setelah COE terbit dan Anda menerima gaji pertama dari pekerjaan di Jepang.'
        : 'Angsuran mulai dibayar setelah Anda menerima gaji pertama dari pekerjaan di negara tujuan.'

  return (
    <DashboardScaffold
      active="home"
      subtitle={PROGRAM_SUBTITLES[program]}
      title="Simulasi pembiayaan"
    >
      <DashboardCard className="brand-card p-5 text-white ring-0">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/15">
          <DashboardIcon name="calculator" />
        </span>
        <p className="mt-4 text-xs text-blue-100">Estimasi angsuran bulanan</p>
        <strong className="mt-2 block text-2xl tracking-tight">
          {formatRupiah(simulation.monthlyInstallment)}
        </strong>
        <span className="mt-2 block text-[11px] text-blue-200">
          Selama {simulation.tenorMonths} bulan · {PROGRAM_LABELS[program]}
        </span>
      </DashboardCard>

      <section>
        <h2 className="mb-3 text-sm font-bold text-slate-900">Pilih program</h2>
        <FormSelect
          value={program}
          onChange={handleProgramChange}
          placeholder="Pilih program pembiayaan"
          options={PROGRAM_OPTIONS}
        />
      </section>

      {program !== 'ALUMNI_FINANCING' && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-slate-900">Pilih negara tujuan</h2>
          <FormSelect
            value={destination}
            onChange={handleDestinationChange}
            placeholder="Pilih negara tujuan"
            options={[
              { value: 'JAPAN', label: 'Jepang', destination: 'JAPAN' },
              { value: 'TURKEY', label: 'Turki', destination: 'TURKEY' },
            ]}
          />
        </section>
      )}

      <section>
        <h2 className="mb-3 text-sm font-bold text-slate-900">Pilih kebutuhan pembiayaan</h2>
        <FormSelect
          value={String(amount)}
          onChange={(value) => setAmount(Number(value))}
          placeholder="Pilih nilai pembiayaan"
          options={amountOptions.map((option) => ({
            value: String(option.amount),
            label: option.label,
          }))}
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-slate-900">Pilih Tenor</h2>
        <FormSelect
          value={String(tenorMonths)}
          onChange={(value) => setTenorMonths(Number(value))}
          placeholder="Pilih tenor angsuran"
          options={tenorOptions.map((months) => ({
            value: String(months),
            label: `${months} bulan`,
          }))}
        />
      </section>

      <section aria-labelledby="estimate-details-title">
        <h2 className="mb-2 text-sm font-bold text-slate-900" id="estimate-details-title">
          Rincian estimasi
        </h2>
        {estimateRows.map(([label, value]) => (
          <div
            className={`border-b border-slate-200/80 py-3 text-xs ${
              label === 'Total kewajiban' ? 'font-bold text-slate-900' : ''
            }`}
            key={label}
          >
            <div className="flex items-center justify-between gap-4">
              <span className={label === 'Total kewajiban' ? 'text-slate-900' : 'text-slate-500'}>
                {label}
              </span>
              <strong
                className={label === 'Total kewajiban' ? 'text-[var(--primary)]' : 'text-slate-800'}
              >
                {value}
              </strong>
            </div>
            {label === 'Angsuran per bulan' && (
              <p className="mt-1.5 text-[10px] font-normal leading-4 text-slate-500">
                {installmentHint}
              </p>
            )}
          </div>
        ))}
      </section>

      <div className="flex gap-3 rounded-2xl bg-blue-50 p-4">
        <DashboardIcon name="info" className="size-5 shrink-0 text-[var(--primary)]" />
        <p className="text-[11px] leading-5 text-slate-600">
          Hasil ini merupakan simulasi. Nilai akhir mengikuti verifikasi program, kebutuhan, dan
          akad pembiayaan.
        </p>
      </div>
    </DashboardScaffold>
  )
}
