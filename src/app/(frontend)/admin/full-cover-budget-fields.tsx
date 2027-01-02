'use client'

import { useEffect, useMemo, useState } from 'react'
import { VLoader } from '../_components/brand'
import { DisabledReason } from '../_components/ui'
import {
  calculateFullCoverBudget,
  calculateFullCoverCharges,
  createFullCoverBudget,
  FULL_COVER_BUDGET_DEFAULTS,
  formatRupiah,
  getDefaultFullCoverTenor,
  getFullCoverChargeRates,
  getFullCoverTenorOptions,
  normalizeFullCoverBudget,
  type FullCoverBudget,
  validateFullCoverBudget,
} from '@/lib/full-cover-budget'

type FieldKey =
  | 'registrationMcuAmount'
  | 'languageTuitionTotal'
  | 'languageAllowanceMonthly'
  | 'skillTrainingAmount'
  | 'skillAllowanceMonthly'
  | 'departureAllowanceAmount'

const formatInput = (value: number) => (value > 0 ? value.toLocaleString('id-ID') : '')
const parseInput = (value: string) => Number(value.replace(/\D/g, '')) || 0

export function FullCoverBudgetFields({
  destination,
  fullCoverDetails,
  financialPlan,
  lpkName,
  pending,
  disabled,
  onDirtyChange,
}: {
  destination?: string
  fullCoverDetails?: Record<string, unknown> | null
  financialPlan: Record<string, unknown>
  lpkName: string
  pending: boolean
  disabled: boolean
  onDirtyChange: (dirty: boolean) => void
}) {
  const languageName = destination === 'TURKEY' ? 'Bahasa Turki' : 'Bahasa Jepang'
  const savedBudgetRaw = financialPlan.fullCoverBudget ?? null
  const savedBudget = normalizeFullCoverBudget(savedBudgetRaw)
  const suggestedMonths = (value: unknown) => {
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 60 ? parsed : 3
  }
  const initialBudget = createFullCoverBudget(
    savedBudget ?? {
      registrationMcuAmount: 0,
      languageTuitionTotal: 0,
      languageAllowanceMonthly:
        financialPlan.languageAllowanceMonthly === undefined
          ? FULL_COVER_BUDGET_DEFAULTS.languageAllowanceMonthly
          : Number(financialPlan.languageAllowanceMonthly),
      skillTrainingAmount: 0,
      skillAllowanceMonthly:
        financialPlan.skillAllowanceMonthly === undefined
          ? FULL_COVER_BUDGET_DEFAULTS.skillAllowanceMonthly
          : Number(financialPlan.skillAllowanceMonthly),
      departureAllowanceAmount:
        financialPlan.departureAllowanceAmount === undefined
          ? FULL_COVER_BUDGET_DEFAULTS.departureAllowanceAmount
          : Number(financialPlan.departureAllowanceAmount),
    },
    {
      languageMonths:
        savedBudget?.languageMonths ?? suggestedMonths(fullCoverDetails?.languageTrainingMonths),
      skillMonths:
        savedBudget?.skillMonths ?? suggestedMonths(fullCoverDetails?.skillTrainingMonths),
    },
  )
  const [budget, setBudget] = useState<FullCoverBudget>(initialBudget)
  const isTurkey = destination === 'TURKEY'
  const tenorOptions = getFullCoverTenorOptions(destination)
  const defaultTenor = getDefaultFullCoverTenor(destination)
  const savedRepaymentMonths = Number(financialPlan.tenorMonths)
  const [repaymentMonths, setRepaymentMonths] = useState(
    Number.isInteger(savedRepaymentMonths) &&
      savedRepaymentMonths >= 1 &&
      savedRepaymentMonths <= 36
      ? savedRepaymentMonths
      : defaultTenor,
  )
  const hasSavedRepaymentMonths =
    Number.isInteger(savedRepaymentMonths) &&
    savedRepaymentMonths >= 1 &&
    savedRepaymentMonths <= 36
  const [started, setStarted] = useState(Boolean(savedBudget))
  const [touched, setTouched] = useState(false)
  const languageMonths = budget.languageMonths
  const skillMonths = budget.skillMonths
  const savedJson = savedBudget ? JSON.stringify(savedBudget) : ''
  const currentJson = JSON.stringify(budget)
  const totals = useMemo(() => calculateFullCoverBudget(budget), [budget])
  const charges = calculateFullCoverCharges(totals.nafaqahTotal, destination, repaymentMonths)
  const chargeRates = getFullCoverChargeRates(destination, repaymentMonths)
  const formatRate = (rate: number) => Number((rate * 100).toFixed(1)).toLocaleString('id-ID')
  const savedChargesMatch =
    Number(financialPlan.ujrahTotal) === charges.ujrahTotal &&
    Number(financialPlan.jualaTotal) === charges.jualaTotal
  const isDirty = savedBudget
    ? (savedBudgetRaw as Record<string, unknown>)?.version !== 2 ||
      currentJson !== savedJson ||
      !hasSavedRepaymentMonths ||
      repaymentMonths !== savedRepaymentMonths ||
      !savedChargesMatch
    : (touched && currentJson !== savedJson) || repaymentMonths !== defaultTenor
  const monthlyAfterCoe =
    repaymentMonths > 0
      ? Math.floor(
          (totals.nafaqahTotal + charges.ujrahTotal + charges.jualaTotal) / repaymentMonths,
        )
      : 0
  const budgetValidationMessage = validateFullCoverBudget(budget)
  const repaymentValid =
    Number.isInteger(repaymentMonths) && repaymentMonths >= 1 && repaymentMonths <= 36
  const durationValid =
    Number.isInteger(languageMonths) &&
    languageMonths >= 1 &&
    languageMonths <= 60 &&
    Number.isInteger(skillMonths) &&
    skillMonths >= 1 &&
    skillMonths <= 60

  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  const update = (key: FieldKey, value: string) => {
    const next = { ...budget, [key]: parseInput(value) }
    setBudget(next)
    setStarted(true)
    setTouched(true)
    onDirtyChange(JSON.stringify(next) !== savedJson)
  }

  const updateDuration = (key: 'languageMonths' | 'skillMonths', value: string) => {
    const parsed = value === '' ? 0 : Number(value)
    const next = { ...budget, [key]: Number.isFinite(parsed) ? parsed : 0 }
    setBudget(next)
    setStarted(true)
    setTouched(true)
    onDirtyChange(JSON.stringify(next) !== savedJson)
  }

  const durationField = (key: 'languageMonths' | 'skillMonths', label: string) => (
    <label className="block space-y-1.5 text-xs font-semibold text-slate-700" key={key}>
      <span>{label}</span>
      <span className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/15">
        <input
          className="w-full min-w-0 rounded-lg border-0 bg-transparent px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-0 focus:!shadow-none focus:outline-none focus-visible:!outline-none focus-visible:!outline-offset-0 focus-visible:!ring-0"
          disabled={disabled}
          inputMode="numeric"
          max={60}
          min={1}
          onChange={(event) => updateDuration(key, event.target.value)}
          placeholder="3"
          step={1}
          type="number"
          value={budget[key] > 0 ? String(budget[key]) : ''}
        />
        <span className="pr-3 text-xs font-medium text-slate-500">bulan</span>
      </span>
      <span className="block text-[11px] font-normal leading-4 text-slate-500">
        Saran awal 3 bulan; sesuaikan dengan durasi LPK.
      </span>
    </label>
  )

  const field = (key: FieldKey, label: string, help: string) => (
    <label className="block space-y-1.5 text-xs font-semibold text-slate-700" key={key}>
      <span>{label}</span>
      <span className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/15">
        <span className="pl-3 text-sm font-medium text-slate-500">Rp</span>
        <input
          className="w-full min-w-0 rounded-r-lg border-0 bg-transparent px-2 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-0 focus:!shadow-none focus:outline-none focus-visible:!outline-none focus-visible:!outline-offset-0 focus-visible:!ring-0"
          disabled={disabled}
          inputMode="numeric"
          onChange={(event) => update(key, event.target.value)}
          placeholder="0"
          value={formatInput(budget[key])}
        />
      </span>
      <span className="block text-[11px] font-normal leading-4 text-slate-500">{help}</span>
    </label>
  )

  return (
    <div className="space-y-6 text-xs text-slate-800">
      <section className="space-y-4">
        <header className="flex flex-col justify-between gap-3 border-b border-slate-300 pb-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Budgeting · Program Full Cover
            </p>
            <h3 className="mt-1 text-base font-bold text-slate-900">
              Rincian Nominal Kebutuhan Siswa
            </h3>
            <p className="mt-1 max-w-3xl leading-5 text-slate-600">
              Tentukan nilai setiap komponen berdasarkan kebutuhan siswa dan konfirmasi LPK serta
              durasi tiap tahap. Uang saku keberangkatan masuk ke total Nafaqah, dengan pencairan
              setelah COE terbit.
            </p>
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Status draft
            </p>
            <p
              className={`mt-1 font-semibold ${
                savedBudget ? (isDirty ? 'text-amber-800' : 'text-emerald-800') : 'text-amber-800'
              }`}
            >
              {savedBudget
                ? isDirty
                  ? 'Perubahan belum disimpan'
                  : 'Draft tersimpan'
                : 'Belum disimpan'}
            </p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          {durationField('languageMonths', `Durasi Pendidikan ${languageName} Tahap 1`)}
          {durationField('skillMonths', 'Durasi Pelatihan Skill Kerja Tahap 2')}
          {field(
            'registrationMcuAmount',
            'Pendaftaran dan Medical Check Up (MCU)',
            'Nominal total yang dibayarkan kepada klinik/rumah sakit yang ditunjuk.',
          )}
          {field(
            'languageTuitionTotal',
            `Pendidikan ${languageName} Tahap 1 · ${durationValid ? languageMonths : '—'} bulan`,
            `Total biaya untuk seluruh durasi kepada LPK ${lpkName}; tidak dikalikan lagi. Contoh: Rp8.000.000 untuk ${durationValid ? languageMonths : '3'} bulan.`,
          )}
          {field(
            'languageAllowanceMonthly',
            `Uang saku ${languageName} Tahap 1 · ${durationValid ? languageMonths : '—'} bulan`,
            `Usulan awal ${formatRupiah(FULL_COVER_BUDGET_DEFAULTS.languageAllowanceMonthly)} per bulan; subtotal otomatis mengikuti durasi.`,
          )}
          {field(
            'skillTrainingAmount',
            'Pelatihan Skill Kerja Tahap 2 dan pengurusan dokumen',
            'Nilai paket LPK, termasuk paspor, visa, COE, tiket pesawat, pendampingan, dan pemantapan pra-keberangkatan.',
          )}
          {field(
            'skillAllowanceMonthly',
            `Uang saku Skill Kerja Tahap 2 · ${durationValid ? skillMonths : '—'} bulan`,
            `Usulan awal ${formatRupiah(FULL_COVER_BUDGET_DEFAULTS.skillAllowanceMonthly)} per bulan; subtotal otomatis mengikuti durasi.`,
          )}
          {field(
            'departureAllowanceAmount',
            'Uang saku keberangkatan setelah COE terbit',
            `Usulan awal ${formatRupiah(FULL_COVER_BUDGET_DEFAULTS.departureAllowanceAmount)}; dibayarkan setelah COE terbit.`,
          )}
        </div>

        <input name="fullCoverBudget" type="hidden" value={started ? currentJson : ''} />
        <input name="fullCoverRepaymentMonths" type="hidden" value={repaymentMonths} />

        <div className="border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Durasi pelatihan: Bahasa {durationValid ? `${languageMonths} bulan` : 'belum diisi'} ·
              Skill {durationValid ? `${skillMonths} bulan` : 'belum diisi'}
            </div>
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              aria-busy={pending || undefined}
              disabled={disabled || !isDirty || pending || !durationValid || !repaymentValid}
              formNoValidate
              type="submit"
            >
              {pending && <VLoader size={16} variant="line" />}
              {pending ? 'Menyimpan…' : 'Simpan Draft Rincian'}
            </button>
          </div>
          {!disabled && !isDirty && durationValid && repaymentValid && (
            <div className="mt-1.5 flex justify-end">
              <DisabledReason>Belum ada perubahan untuk disimpan.</DisabledReason>
            </div>
          )}
          {(!durationValid || !repaymentValid) && (
            <p className="mt-2 border-l-2 border-amber-500 pl-3 text-xs font-medium text-amber-800">
              {!durationValid
                ? 'Durasi pelatihan belum lengkap. Perbaiki data pelatihan siswa sebelum menyimpan rincian.'
                : 'Lama angsuran harus antara 1 dan 36 bulan.'}
            </p>
          )}
          {isDirty && (
            <p className="mt-2 border-l-2 border-amber-500 pl-3 text-xs font-medium text-amber-800">
              Simpan perubahan agar rincian terbaru digunakan pada Draft Akad.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Ringkasan Alokasi Pembiayaan · Full Cover
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Rincian kebutuhan, biaya akad, dan estimasi tenor.
            </p>
          </div>
        </div>

        <dl className="divide-y divide-slate-200 border-y border-slate-200">
          {[
            ['Tahap 1 · Pendidikan', totals.languageTuitionTotal],
            ['Tahap 1 · Uang saku', totals.languageAllowanceTotal],
            ['Tahap 2 · Skill & dokumen', budget.skillTrainingAmount],
            ['Tahap 2 · Uang saku', totals.skillAllowanceTotal],
            ['Pendaftaran & MCU', budget.registrationMcuAmount],
            ['Keberangkatan setelah COE', budget.departureAllowanceAmount],
          ].map(([label, amount]) => (
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2"
              key={String(label)}
            >
              <dt className="text-slate-600">{label}</dt>
              <dd className="text-right font-semibold tabular-nums text-slate-900">
                {formatRupiah(Number(amount))}
              </dd>
            </div>
          ))}
        </dl>

        <dl className="grid divide-y divide-slate-200 border-b border-slate-200 sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="py-2.5 sm:pr-4">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Total Nafaqah
            </dt>
            <dd className="mt-1 text-base font-bold tabular-nums text-[var(--primary)]">
              {formatRupiah(totals.nafaqahTotal)}
            </dd>
            <p className="mt-0.5 text-[10px] text-slate-500">Biaya kebutuhan dan uang saku</p>
          </div>
          <div className="py-2.5 sm:px-4">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Ujrah Wakalah ({formatRate(chargeRates.ujrahRate)}%)
            </dt>
            <dd className="mt-1 text-base font-bold tabular-nums text-slate-900">
              {formatRupiah(charges.ujrahTotal)}
            </dd>
            <p className="mt-0.5 text-[10px] text-slate-500">Biaya jasa wakalah</p>
          </div>
          <div className="py-2.5 sm:px-4">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Ju’alah ({formatRate(chargeRates.jualaRate)}%)
            </dt>
            <dd className="mt-1 text-base font-bold tabular-nums text-slate-900">
              {formatRupiah(charges.jualaTotal)}
            </dd>
            <p className="mt-0.5 text-[10px] text-slate-500">Dibayarkan setelah COE terbit</p>
          </div>
          <label className="block py-2.5 sm:pl-4">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Lama mengangsur
            </span>
            <span className="mt-1 flex items-center gap-2">
              <input
                className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                disabled={disabled}
                max={36}
                min={1}
                onChange={(event) => {
                  setRepaymentMonths(Number(event.target.value) || 0)
                  setStarted(true)
                }}
                type="number"
                value={repaymentMonths || ''}
              />
              <span className="text-xs text-slate-500">bulan</span>
            </span>
            <span className="mt-1.5 flex flex-wrap gap-1">
              {tenorOptions.map((option) => (
                <button
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                    repaymentMonths === option
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-hover)]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                  disabled={disabled}
                  key={option}
                  onClick={() => {
                    setRepaymentMonths(option)
                    setStarted(true)
                  }}
                  type="button"
                >
                  {option} bln
                </button>
              ))}
            </span>
            <span className="mt-1 block text-[10px] text-slate-500">
              Angsuran ± {formatRupiah(monthlyAfterCoe)} / bulan
              {isTurkey && repaymentMonths <= 12
                ? ` · Skema Turki ${formatRate(chargeRates.totalRate)}% (2,5%/bln)`
                : ''}
            </span>
          </label>
        </dl>

        <p className="text-[11px] leading-4 text-slate-500">
          Total di atas mencakup biaya pihak ketiga dan seluruh uang saku, termasuk alokasi
          keberangkatan. Nilai akad dan tenor tersimpan bersama Budgeting untuk digunakan pada Draft
          Akad.
        </p>
        {savedBudget && budgetValidationMessage && (
          <p className="border-l-2 border-amber-500 pl-3 text-xs font-medium text-amber-800">
            {budgetValidationMessage}
          </p>
        )}
      </section>
    </div>
  )
}
