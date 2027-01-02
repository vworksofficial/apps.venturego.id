'use client'

import { useState } from 'react'
import type { FinancingApplicationRecord } from '@/lib/firebase-data'
import { calculateFullCoverBudget, normalizeFullCoverBudget } from '@/lib/full-cover-budget'
import { formatBankName, formatCapitalizedWords } from '@/lib/text-format'
import {
  type AdditionalRecipient,
  type TransferDetailsState,
  formatDisplayApplicationId,
  formatThousandsNumber,
  parseThousandsInput,
} from '@/lib/transfer-summary'

function FullCoverTransferTimeline({
  target,
  state,
  onUpdateState,
}: {
  target: { app: FinancingApplicationRecord; index: number }
  state: TransferDetailsState
  onUpdateState: (updater: (prev: TransferDetailsState) => TransferDetailsState) => void
}) {
  const [editingAccount, setEditingAccount] = useState<'lpk' | 'student' | null>(null)
  const budget = normalizeFullCoverBudget(target.app.financialPlan.fullCoverBudget)

  if (!budget) {
    return (
      <p className="border-l-2 border-amber-500 pl-3 text-xs leading-5 text-amber-900">
        Budgeting Full Cover belum tersedia. Simpan rincian kebutuhan terlebih dahulu.
      </p>
    )
  }

  const totals = calculateFullCoverBudget(budget)
  const stageOneStudentAmount =
    budget.registrationMcuAmount + totals.languageAllowanceTotal + totals.skillAllowanceTotal
  const stageOneTotal = budget.languageTuitionTotal + stageOneStudentAmount
  const stageTwoTotal = budget.skillTrainingAmount + budget.departureAllowanceAmount
  const studentName = formatCapitalizedWords(target.app.applicantName) || target.app.applicantName
  const recipientRow = (
    accountType: 'lpk' | 'student',
    title: string,
    amount: number,
    bank: string,
    accountName: string,
    accountNumber: string,
    hint: string,
  ) => {
    const isEditing = editingAccount === accountType
    const displayBank = formatBankName(bank)
    const displayAccountName =
      accountType === 'student' ? formatCapitalizedWords(accountName) || studentName : accountName
    const updateAccount = (field: 'bank' | 'accountName' | 'accountNumber', value: string) => {
      onUpdateState((prev) =>
        accountType === 'lpk'
          ? {
              ...prev,
              lpkBank: field === 'bank' ? value : prev.lpkBank,
              lpkAccountName: field === 'accountName' ? value : prev.lpkAccountName,
              lpkAccountNumber: field === 'accountNumber' ? value : prev.lpkAccountNumber,
            }
          : {
              ...prev,
              applicantBank: field === 'bank' ? value : prev.applicantBank,
              applicantAccountName: field === 'accountName' ? value : prev.applicantAccountName,
              applicantAccountNumber:
                field === 'accountNumber' ? value : prev.applicantAccountNumber,
            },
      )
    }

    return (
      <div className="py-3">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{title}</p>
            <p className="mt-0.5 break-words text-slate-700">
              {displayBank ? `${displayBank}. ` : ''}
              <span className="font-mono font-semibold text-slate-900">
                {accountNumber || 'Nomor rekening belum diatur'}
              </span>
            </p>
            <p className="text-[11px] text-slate-600">A.n. {displayAccountName}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{hint}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
            <strong className="font-bold text-slate-900">Rp{formatThousandsNumber(amount)}</strong>
            <button
              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
              onClick={() => setEditingAccount(isEditing ? null : accountType)}
              type="button"
            >
              {isEditing ? 'Selesai' : 'Edit Rekening'}
            </button>
          </div>
        </div>
        {isEditing && (
          <div className="mt-3 grid gap-2 border-l-2 border-slate-300 pl-3 sm:grid-cols-3">
            {(
              [
                ['bank', 'Bank', bank],
                ['accountName', 'Atas Nama Rekening', accountName],
                ['accountNumber', 'Nomor Rekening', accountNumber],
              ] as const
            ).map(([field, label, value]) => (
              <label className="min-w-0 space-y-0.5 text-[10px] text-slate-500" key={field}>
                {label}
                <input
                  className="w-full min-w-0 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[var(--primary)]"
                  onChange={(event) => updateAccount(field, event.target.value)}
                  placeholder={field === 'bank' ? 'BRI' : undefined}
                  value={value}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6 text-xs text-slate-800">
      <section className="space-y-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Ringkasan Plafon Full Cover
        </h3>
        <dl className="divide-y divide-slate-200 border-y border-slate-200">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="font-semibold text-slate-900">Plafon Nafaqah Full Cover</dt>
            <dd className="text-sm font-bold text-[var(--primary)]">
              Rp{formatThousandsNumber(totals.nafaqahTotal)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">Rencana pencairan Tahap 1</dt>
            <dd className="font-semibold text-slate-900">
              Rp{formatThousandsNumber(stageOneTotal)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">Rencana pencairan Tahap 2</dt>
            <dd className="font-semibold text-slate-900">
              Rp{formatThousandsNumber(stageTwoTotal)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              1. Tahap 1 · Awal Program
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pelatihan bahasa dan kebutuhan awal siswa
            </p>
          </div>
          <strong className="shrink-0 font-bold text-slate-900">
            Rp{formatThousandsNumber(stageOneTotal)}
          </strong>
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {recipientRow(
            'lpk',
            'Pelatihan bahasa tahap 1 · LPK',
            budget.languageTuitionTotal,
            state.lpkBank,
            state.lpkAccountName || `LPK ${target.app.lpkName || 'Mitra'}`,
            state.lpkAccountNumber,
            'Rekening tujuan LPK',
          )}
          {recipientRow(
            'student',
            'MCU, pendaftaran, dan uang saku tahap 1 & 2 · Siswa',
            stageOneStudentAmount,
            state.applicantBank,
            state.applicantAccountName || studentName,
            state.applicantAccountNumber,
            'Dialokasikan pada pencairan awal',
          )}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          Masa pelatihan
        </span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              2. Tahap 2 · Setelah Pelatihan
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pelatihan keterampilan dan persiapan keberangkatan
            </p>
          </div>
          <strong className="shrink-0 font-bold text-slate-900">
            Rp{formatThousandsNumber(stageTwoTotal)}
          </strong>
        </div>
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {recipientRow(
            'lpk',
            'Pelatihan keterampilan tahap 2 · LPK',
            budget.skillTrainingAmount,
            state.lpkBank,
            state.lpkAccountName || `LPK ${target.app.lpkName || 'Mitra'}`,
            state.lpkAccountNumber,
            'Rekening tujuan LPK',
          )}
          {recipientRow(
            'student',
            'Uang saku keberangkatan · Siswa',
            budget.departureAllowanceAmount,
            state.applicantBank,
            state.applicantAccountName || studentName,
            state.applicantAccountNumber,
            'Dibayarkan pada pencairan Tahap 2',
          )}
        </div>
      </section>
    </div>
  )
}

export function TransferBreakdownModal({
  target,
  state,
  messageText,
  copied,
  onClose,
  onCopy,
  onReset,
  onUpdateState,
  onAddRecipient,
  onRemoveRecipient,
  onUpdateRecipient,
  onMessageTextChange,
}: {
  target: { app: FinancingApplicationRecord; index: number }
  state: TransferDetailsState
  messageText: string
  copied: boolean
  onClose: () => void
  onCopy: () => void
  onReset: () => void
  onUpdateState: (updater: (prev: TransferDetailsState) => TransferDetailsState) => void
  onAddRecipient: () => void
  onRemoveRecipient: (id: string) => void
  onUpdateRecipient: (id: string, patch: Partial<AdditionalRecipient>) => void
  onMessageTextChange: (text: string) => void
}) {
  const [showLpkConfig, setShowLpkConfig] = useState(false)
  const [showStudentConfig, setShowStudentConfig] = useState(false)
  const [showOperasionalConfig, setShowOperasionalConfig] = useState(false)

  const akadDoc = target.app.financialPlan?.akadDocument
  const studentNis =
    akadDoc && typeof akadDoc === 'object'
      ? String((akadDoc as Record<string, unknown>).studentNumber ?? '').trim()
      : ''
  const displayId = formatDisplayApplicationId(target.app.applicationId)
  const formattedApplicantName =
    formatCapitalizedWords(target.app.applicantName) || target.app.applicantName
  const formattedLpkBank = formatBankName(state.lpkBank)
  const formattedApplicantBank = formatBankName(state.applicantBank)
  const formattedApplicantAccountName =
    formatCapitalizedWords(state.applicantAccountName) || formattedApplicantName
  const formattedLpkNotes = formatCapitalizedWords(state.lpkNotes) || formattedApplicantName
  const formattedApplicantNotes =
    formatCapitalizedWords(state.applicantNotes) || `Uang Saku ${formattedApplicantName}`
  const formattedOperasionalBank = formatBankName(state.operasionalBank) || 'Jenius SMBC Indonesia'
  const formattedOperasionalRecipient =
    formatCapitalizedWords(state.operasionalRecipientName) || 'Panut'
  const netDisbursed = Math.max(0, state.principal - state.adminFee)

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        aria-labelledby="transfer-detail-title"
        aria-modal="true"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        {/* Header Formal */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-300 bg-white px-6 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Lembar Instruksi Transfer Pencairan ·{' '}
              {target.app.product === 'FULL_COVER' ? 'Full Cover' : 'Dana Keberangkatan'}
            </p>
            <h2 className="mt-1 text-base font-bold text-slate-900" id="transfer-detail-title">
              {studentNis ? `${studentNis} · ` : `${target.index + 1}. `}
              {formattedApplicantName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">ID Pengajuan {displayId}</p>
          </div>
          <button
            aria-label="Tutup popup"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            onClick={onClose}
            type="button"
          >
            <svg
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Body Dua Kolom (Lembar Formal) */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* KOLOM KIRI: LEMBAR DATA PENCAIRAN FORMAL */}
            <div className="space-y-6 lg:col-span-7">
              {target.app.product === 'FULL_COVER' ? (
                <FullCoverTransferTimeline
                  onUpdateState={onUpdateState}
                  state={state}
                  target={target}
                />
              ) : (
                <>
                  {/* Seksi 1: Alokasi Plafon & Biaya Administrasi */}
                  <section className="space-y-2 text-xs text-slate-800">
                    <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      1. Alokasi Plafon &amp; Biaya Administrasi
                    </h3>
                    <dl className="divide-y divide-slate-200 border-y border-slate-200">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
                        <dt className="text-slate-600">Plafon Pembiayaan</dt>
                        <dd className="text-sm font-bold text-slate-900">
                          Rp{formatThousandsNumber(state.principal)}
                        </dd>
                      </div>
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
                        <dt className="text-slate-600">
                          Jasa Administrasi (5%)
                          <span className="mt-0.5 block text-[11px] text-slate-500">
                            60% PT Vworks: Rp{formatThousandsNumber(state.adminVworks)} · 40%
                            Operasional: Rp{formatThousandsNumber(state.adminOperasional)}
                          </span>
                        </dt>
                        <dd className="font-semibold text-slate-900">
                          Rp{formatThousandsNumber(state.adminFee)}
                        </dd>
                      </div>
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
                        <dt className="font-bold text-[var(--primary)]">
                          Jumlah Cair / Nafaqah (Plafon − Admin 5%)
                        </dt>
                        <dd className="text-sm font-bold text-[var(--primary)]">
                          Rp{formatThousandsNumber(netDisbursed)}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  {/* Seksi 2: Rekening Tujuan Pencairan */}
                  <section className="space-y-2 text-xs text-slate-800">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        2. Rekening Tujuan Pencairan
                      </h3>
                      <span className="text-[11px] text-slate-400">
                        Klik Edit Rekening untuk penyesuaian
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200 border-y border-slate-200">
                      {/* 2A. Sisa Beban LPK */}
                      <div className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-900">A. Sisa Beban LPK</p>
                            <p className="mt-1 text-slate-700">
                              {formattedLpkBank ? `${formattedLpkBank}. ` : ''}
                              <span className="font-mono font-semibold text-slate-900">
                                {state.lpkAccountNumber || 'Nomor rekening belum diatur'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-600">
                              A.n. {state.lpkAccountName || 'LPK'}
                            </p>
                            <p className="text-[11px] text-slate-500">Ket. {formattedLpkNotes}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                            <span className="font-bold text-slate-900">
                              Rp{formatThousandsNumber(state.lpkAmount)}
                            </span>
                            <button
                              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                              onClick={() => setShowLpkConfig((prev) => !prev)}
                              type="button"
                            >
                              {showLpkConfig ? 'Selesai' : 'Edit Rekening'}
                            </button>
                          </div>
                        </div>

                        {showLpkConfig && (
                          <div className="mt-3 space-y-2 border-l-2 border-slate-300 pl-3">
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">
                                  Nominal Beban LPK (Rp)
                                </span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = parseThousandsInput(e.target.value)
                                    onUpdateState((prev) => ({ ...prev, lpkAmount: val }))
                                  }}
                                  type="text"
                                  value={formatThousandsNumber(state.lpkAmount)}
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">Bank LPK</span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({ ...prev, lpkBank: val }))
                                  }}
                                  placeholder="BRI / BNI"
                                  type="text"
                                  value={state.lpkBank}
                                />
                              </label>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">
                                  Atas Nama Rekening LPK
                                </span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      lpkAccountName: val,
                                    }))
                                  }}
                                  type="text"
                                  value={state.lpkAccountName}
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">No. Rekening LPK</span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      lpkAccountNumber: val,
                                    }))
                                  }}
                                  type="text"
                                  value={state.lpkAccountNumber}
                                />
                              </label>
                            </div>
                            <label className="block space-y-0.5">
                              <span className="text-[10px] text-slate-500">
                                Keterangan Transfer
                              </span>
                              <input
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                onChange={(e) => {
                                  const val = e.target.value
                                  onUpdateState((prev) => ({ ...prev, lpkNotes: val }))
                                }}
                                type="text"
                                value={state.lpkNotes}
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {/* 2B. Komisi / LPK Lain */}
                      <div className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-900">B. Komisi / LPK Lain</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Opsional — pencairan komisi atau pembagian dana (memotong uang saku
                              siswa).
                            </p>
                          </div>
                          <button
                            className="shrink-0 text-[11px] font-semibold text-[var(--primary)] hover:underline"
                            onClick={onAddRecipient}
                            type="button"
                          >
                            + Tambah Komisi / LPK Lain
                          </button>
                        </div>

                        {state.additionalRecipients.length === 0 ? (
                          <p className="mt-2 text-[11px] italic text-slate-400">
                            Belum ada penerima komisi / LPK lain yang ditambahkan.
                          </p>
                        ) : (
                          <div className="mt-3 divide-y divide-slate-200 border-l-2 border-slate-300 pl-3">
                            {state.additionalRecipients.map((rec, idx) => {
                              const recBank = formatBankName(rec.bank)
                              const recName = formatCapitalizedWords(rec.accountName) || 'Penerima'
                              const recNotes =
                                formatCapitalizedWords(rec.notes) || formattedApplicantName
                              return (
                                <div className="space-y-2 py-2.5 first:pt-0 last:pb-0" key={rec.id}>
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="font-semibold text-slate-800">
                                        B.{idx + 1}. {rec.title || 'Komisi / LPK Lain'}
                                      </p>
                                      <p className="mt-0.5 text-slate-700">
                                        {recBank ? `${recBank}. ` : ''}
                                        <span className="font-mono font-semibold text-slate-900">
                                          {rec.accountNumber || '—'}
                                        </span>
                                      </p>
                                      <p className="text-[11px] text-slate-600">A.n. {recName}</p>
                                      <p className="text-[11px] text-slate-500">Ket. {recNotes}</p>
                                    </div>
                                    <div className="flex flex-col items-end gap-1 text-right">
                                      <span className="font-bold text-slate-900">
                                        Rp{formatThousandsNumber(rec.amount)}
                                      </span>
                                      <button
                                        className="text-[11px] font-medium text-red-600 hover:underline"
                                        onClick={() => onRemoveRecipient(rec.id)}
                                        type="button"
                                      >
                                        Hapus
                                      </button>
                                    </div>
                                  </div>

                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) =>
                                        onUpdateRecipient(rec.id, { title: e.target.value })
                                      }
                                      placeholder="Judul Keperluan (misal Komisi)"
                                      type="text"
                                      value={rec.title}
                                    />
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) => {
                                        const val = parseThousandsInput(e.target.value)
                                        onUpdateRecipient(rec.id, { amount: val })
                                      }}
                                      placeholder="Nominal (Rp)"
                                      type="text"
                                      value={formatThousandsNumber(rec.amount)}
                                    />
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) =>
                                        onUpdateRecipient(rec.id, { bank: e.target.value })
                                      }
                                      placeholder="Bank (misal BRI)"
                                      type="text"
                                      value={rec.bank}
                                    />
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) =>
                                        onUpdateRecipient(rec.id, { accountName: e.target.value })
                                      }
                                      placeholder="Atas Nama Rekening"
                                      type="text"
                                      value={rec.accountName}
                                    />
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) =>
                                        onUpdateRecipient(rec.id, { accountNumber: e.target.value })
                                      }
                                      placeholder="No. Rekening"
                                      type="text"
                                      value={rec.accountNumber}
                                    />
                                    <input
                                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                      onChange={(e) =>
                                        onUpdateRecipient(rec.id, { notes: e.target.value })
                                      }
                                      placeholder="Keterangan Transfer"
                                      type="text"
                                      value={rec.notes}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>

                      {/* 2C. Uang Saku Siswa (Nafaqah) */}
                      <div className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-900">
                              C. Uang Saku Siswa (Nafaqah){' '}
                              <span className="ml-1 text-[10px] font-medium text-slate-400">
                                · Otomatis Sisa
                              </span>
                            </p>
                            <p className="mt-1 text-slate-700">
                              {formattedApplicantBank ? `${formattedApplicantBank}. ` : ''}
                              <span className="font-mono font-semibold text-slate-900">
                                {state.applicantAccountNumber || 'Nomor rekening belum diatur'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-600">
                              A.n. {formattedApplicantAccountName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Ket. {formattedApplicantNotes}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                            <span className="font-bold text-slate-900">
                              Rp{formatThousandsNumber(state.pocketMoney)}
                            </span>
                            <button
                              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                              onClick={() => setShowStudentConfig((prev) => !prev)}
                              type="button"
                            >
                              {showStudentConfig ? 'Selesai' : 'Edit Rekening'}
                            </button>
                          </div>
                        </div>

                        {showStudentConfig && (
                          <div className="mt-3 space-y-2 border-l-2 border-slate-300 pl-3">
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">Bank Siswa</span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      applicantBank: val,
                                    }))
                                  }}
                                  placeholder="BNI / Seabank"
                                  type="text"
                                  value={state.applicantBank}
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">
                                  Atas Nama Rekening
                                </span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      applicantAccountName: val,
                                    }))
                                  }}
                                  type="text"
                                  value={state.applicantAccountName}
                                />
                              </label>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">
                                  Nomor Rekening Siswa
                                </span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      applicantAccountNumber: val,
                                    }))
                                  }}
                                  type="text"
                                  value={state.applicantAccountNumber}
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[10px] text-slate-500">
                                  Keterangan Transfer Siswa
                                </span>
                                <input
                                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      applicantNotes: val,
                                    }))
                                  }}
                                  type="text"
                                  value={state.applicantNotes}
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 2D. Operasional Pencairan */}
                      <div className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-bold text-slate-900">
                              D. Notes: Operasional Pencairan
                            </p>
                            <p className="mt-1 text-slate-700">
                              {formattedOperasionalBank} ·{' '}
                              <span className="font-mono font-semibold text-slate-900">
                                {state.operasionalAccountNumber || '90020422216'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-600">
                              A.n {formattedOperasionalRecipient}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Ket. Operasional {formattedApplicantName}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                            <div>
                              <span className="font-bold text-slate-900">
                                Rp{formatThousandsNumber(state.adminOperasional)}
                              </span>
                              <p className="text-[10px] text-slate-500">40% Jasa Administrasi</p>
                            </div>
                            <button
                              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                              onClick={() => setShowOperasionalConfig((prev) => !prev)}
                              type="button"
                            >
                              {showOperasionalConfig ? 'Selesai' : 'Edit Rekening'}
                            </button>
                          </div>
                        </div>

                        {showOperasionalConfig && (
                          <div className="mt-3 grid gap-2 border-l-2 border-slate-300 pl-3 sm:grid-cols-3">
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-slate-500">Bank Operasional</span>
                              <input
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                onChange={(e) => {
                                  const val = e.target.value
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    operasionalBank: val,
                                  }))
                                }}
                                placeholder="Jenius SMBC Indonesia"
                                type="text"
                                value={state.operasionalBank}
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-slate-500">No. Rekening</span>
                              <input
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                onChange={(e) => {
                                  const val = e.target.value
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    operasionalAccountNumber: val,
                                  }))
                                }}
                                placeholder="90020422216"
                                type="text"
                                value={state.operasionalAccountNumber}
                              />
                            </label>
                            <label className="space-y-0.5">
                              <span className="text-[10px] text-slate-500">
                                Nama Staf / Penerima
                              </span>
                              <input
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                                onChange={(e) => {
                                  const val = e.target.value
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    operasionalRecipientName: val,
                                  }))
                                }}
                                placeholder="Panut"
                                type="text"
                                value={state.operasionalRecipientName}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* KOLOM KANAN: FORMAT PESAN WHATSAPP & SALIN */}
            <div className="flex flex-col lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <span className="text-xs font-bold text-slate-900">
                  Format Pesan WhatsApp (Finance)
                </span>
                <button
                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                  onClick={onReset}
                  title="Kembalikan nilai ke perhitungan awal"
                  type="button"
                >
                  Reset Default
                </button>
              </div>

              <p className="mt-1.5 text-[11px] leading-normal text-slate-500">
                Sinkron otomatis dengan data di sebelah kiri dan siap ditempel ke WhatsApp finance:
              </p>

              <textarea
                className="mt-2.5 min-h-[380px] w-full flex-1 resize-none rounded-lg border border-slate-300 bg-slate-50/70 p-3 font-mono text-[11px] leading-relaxed text-slate-900 outline-none transition focus:border-[var(--primary)] focus:bg-white"
                id="transfer-whatsapp-textarea"
                onChange={(e) => onMessageTextChange(e.target.value)}
                rows={20}
                value={messageText}
              />

              <button
                className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold text-white transition ${
                  copied
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]'
                }`}
                onClick={onCopy}
                type="button"
              >
                {copied ? (
                  <>
                    <svg
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M4.5 12.75l6 6 9-13.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Tersalin ke Clipboard!
                  </>
                ) : (
                  <>
                    <svg
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Salin Rincian Transfer (WhatsApp)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer Formal */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-6 py-3">
          <span className="text-[11px] text-slate-500">
            Pencairan diverifikasi berdasarkan persetujuan nominal akad.
          </span>
          <button
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            onClick={onClose}
            type="button"
          >
            Tutup
          </button>
        </div>
      </section>
    </div>
  )
}
