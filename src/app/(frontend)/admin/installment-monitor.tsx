'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type {
  AdminPaymentProofRecord,
  AdminPaymentRecord,
  FinancingApplicationRecord,
} from '@/lib/firebase-data'
import {
  calculateDynamicInstallmentSchedule,
  resolveInstallmentSchedule,
} from '@/lib/installment-schedule'
import { BirthDatePicker } from '../_components/date-picker'
import {
  approvePaymentProof,
  rejectAndDeletePaymentProof,
  updatePaymentProofAmount,
} from './actions'

const money = (amount: number) => `Rp${amount.toLocaleString('id-ID')}`

const formatNominalInput = (raw: string) => {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  const parsed = Number.parseInt(digits, 10)
  return Number.isFinite(parsed) ? parsed.toLocaleString('id-ID') : ''
}

const parseNominalInput = (raw: string): number | null => {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return null
  const parsed = Number.parseInt(digits, 10)
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null
  return parsed
}

const dateTime = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Waktu tidak tersedia'
    : date.toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      })
}

const todayJakartaIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())

const dateOnly = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime())
    ? 'Tanggal tidak tersedia'
    : date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
}

const productLabel = (product: FinancingApplicationRecord['product']) => {
  if (product === 'FULL_COVER') return 'Full Cover'
  if (product === 'ALUMNI_FINANCING') return 'Modal Usaha Alumni'
  return 'Dana Keberangkatan'
}

function PlusIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      viewBox="0 0 24 24"
    >
      <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        d="M3 6h18m-2 0-.9 14H5.9L5 6m3 0V4h8v2m-7 4v6m4-6v6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PencilIcon({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path
        d="M16.862 3.487a2.121 2.121 0 1 1 3 3L8.25 18.1l-4 1 1-4L16.862 3.487Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function NominalEditorForm({
  value,
  busy,
  onChange,
  onSave,
  onCancel,
  compact = false,
}: {
  value: string
  busy: boolean
  onChange: (next: string) => void
  onSave: () => void
  onCancel: () => void
  compact?: boolean
}) {
  return (
    <div className={`flex items-center gap-1.5 ${compact ? 'flex-wrap justify-end' : 'flex-wrap'}`}>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-2.5 text-[11px] font-semibold text-slate-500">
          Rp
        </span>
        <input
          aria-label="Nominal transfer"
          autoFocus
          className={`rounded-lg border border-blue-300 bg-white pl-8 pr-2.5 font-bold text-slate-900 outline-none ring-2 ring-blue-100 focus:border-[var(--primary)] ${
            compact ? 'h-8 w-36 text-xs text-right' : 'h-8 w-40 text-xs'
          }`}
          disabled={busy}
          inputMode="numeric"
          onChange={(event) => onChange(formatNominalInput(event.target.value))}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onSave()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              onCancel()
            }
          }}
          placeholder="0"
          type="text"
          value={value}
        />
      </div>
      <button
        className="h-8 rounded-lg bg-[var(--primary)] px-2.5 text-[11px] font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-50"
        disabled={busy}
        onClick={onSave}
        type="button"
      >
        {busy ? 'Menyimpan…' : 'Simpan'}
      </button>
      <button
        className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        disabled={busy}
        onClick={onCancel}
        type="button"
      >
        Batal
      </button>
    </div>
  )
}

export function InstallmentMonitor({
  proofs,
  applications,
  payments = [],
  onRefresh,
}: {
  proofs: AdminPaymentProofRecord[]
  applications: FinancingApplicationRecord[]
  payments?: AdminPaymentRecord[]
  onRefresh?: () => void | Promise<void>
}) {
  const router = useRouter()
  const triggerRefresh = () => {
    if (onRefresh) {
      void onRefresh()
    } else {
      router.refresh()
    }
  }
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [editTarget, setEditTarget] = useState<{ proofId: string; rawValue: string } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [imgLoaded, setImgLoaded] = useState(false)
  const [imgZoomed, setImgZoomed] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualSearch, setManualSearch] = useState('')
  const [manualAppId, setManualAppId] = useState('')
  const [manualTransferDate, setManualTransferDate] = useState(() => todayJakartaIso())
  const [manualAmountRaw, setManualAmountRaw] = useState('')
  const [manualNote, setManualNote] = useState('')
  const [manualFile, setManualFile] = useState<File | null>(null)
  const [manualFilePreviewUrl, setManualFilePreviewUrl] = useState<string | null>(null)
  const [manualError, setManualError] = useState('')
  const [manualSubmitting, setManualSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!manualFile || !manualFile.type.startsWith('image/')) {
      setManualFilePreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(manualFile)
    setManualFilePreviewUrl(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [manualFile])

  const pendingAppIds = useMemo(() => {
    const ids = new Set<string>()
    for (const proof of proofs) {
      if (proof.status === 'PENDING_REVIEW' && proof.applicationDocId) {
        ids.add(proof.applicationDocId)
      }
    }
    return ids
  }, [proofs])

  const manualCandidates = useMemo(() => {
    const result: Array<{
      application: FinancingApplicationRecord
      studentNumber: string
      categoryLabel: 'Menunggu Bayar' | 'Siswa Aktif'
      nextInstallment: number
      scheduledAmount: number
      remainingObligation: number
      dueDate: string
      hasPendingProof: boolean
    }> = []

    for (const application of applications) {
      if (application.status !== 'ACTIVE') continue
      const plan = application.financialPlan ?? {}
      const baseSchedule = resolveInstallmentSchedule(
        application.product,
        plan,
        application.destination,
      )
      if (baseSchedule.length === 0) continue

      const scheduleTotal = baseSchedule.reduce((sum, row) => sum + row.amount, 0)
      const effectiveObligation =
        application.product === 'FULL_COVER'
          ? Number(plan.totalObligationIfCoe) || scheduleTotal || Number(plan.totalObligation) || 0
          : Number(plan.totalObligation) || scheduleTotal || 0

      const appPayments = payments.filter(
        (payment) =>
          payment.status === 'PAID' &&
          (payment.applicationDocId === application.id ||
            (!payment.applicationDocId && payment.applicationId === application.applicationId)),
      )
      const totalPaid = appPayments.reduce((sum, payment) => sum + payment.amount, 0)
      const remainingObligation = Math.max(0, effectiveObligation - totalPaid)
      if (remainingObligation <= 0) continue

      const paidSet = new Set<number>(
        Array.isArray(application.paidInstallments)
          ? application.paidInstallments.filter(
              (value): value is number => Number.isInteger(value) && Number(value) > 0,
            )
          : [],
      )
      for (const payment of appPayments) {
        if (Number.isInteger(payment.installmentNumber) && (payment.installmentNumber ?? 0) > 0) {
          paidSet.add(payment.installmentNumber as number)
        }
      }

      const dynamicSchedule = calculateDynamicInstallmentSchedule({
        baseSchedule,
        totalObligation: effectiveObligation,
        payments: appPayments,
        paidInstallmentNumbers: application.paidInstallments,
        applicationStatus: application.status,
      })

      const nextRow = dynamicSchedule.find((entry) => !paidSet.has(entry.installment))
      if (!nextRow) continue

      const akad = plan.akadDocument
      const studentNumber =
        akad && typeof akad === 'object' && 'studentNumber' in akad
          ? String(akad.studentNumber ?? '')
          : (application.studentNumber ?? '')

      const categoryLabel = paidSet.size === 0 && totalPaid === 0 ? 'Menunggu Bayar' : 'Siswa Aktif'

      result.push({
        application,
        studentNumber,
        categoryLabel,
        nextInstallment: nextRow.installment,
        scheduledAmount: nextRow.amount,
        remainingObligation,
        dueDate: nextRow.dueDate ?? '',
        hasPendingProof: pendingAppIds.has(application.id),
      })
    }

    return result.sort((a, b) => {
      if (a.hasPendingProof !== b.hasPendingProof) return a.hasPendingProof ? 1 : -1
      return a.application.applicantName.localeCompare(b.application.applicantName, 'id')
    })
  }, [applications, payments, pendingAppIds])

  const filteredManualCandidates = useMemo(() => {
    const query = manualSearch.trim().toLowerCase()
    if (!query) return manualCandidates
    return manualCandidates.filter((item) => {
      const name = item.application.applicantName.toLowerCase()
      const nis = item.studentNumber.toLowerCase()
      const appId = item.application.applicationId.toLowerCase()
      const lpk = (item.application.lpkName ?? '').toLowerCase()
      return (
        name.includes(query) || nis.includes(query) || appId.includes(query) || lpk.includes(query)
      )
    })
  }, [manualCandidates, manualSearch])

  const selectedManualCandidate = useMemo(
    () => manualCandidates.find((item) => item.application.id === manualAppId) ?? null,
    [manualCandidates, manualAppId],
  )

  const openManualModal = () => {
    setError('')
    setMessage('')
    setManualError('')
    setManualSearch('')
    setManualAppId('')
    setManualTransferDate(todayJakartaIso())
    setManualAmountRaw('')
    setManualNote('')
    setManualFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setManualOpen(true)
  }

  const closeManualModal = () => {
    if (manualSubmitting) return
    setManualOpen(false)
    setManualError('')
  }

  const selectManualStudent = (candidate: (typeof manualCandidates)[number]) => {
    if (candidate.hasPendingProof) return
    setManualAppId(candidate.application.id)
    setManualAmountRaw(candidate.scheduledAmount.toLocaleString('id-ID'))
    setManualError('')
  }

  const handleManualFileChange = (file: File | null) => {
    setManualError('')
    if (!file) {
      setManualFile(null)
      return
    }
    const accepted = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']
    const ext = file.name.match(/\.([A-Za-z0-9]{1,8})$/)?.[1]?.toLowerCase() ?? ''
    const validExt = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext)
    if (!accepted.includes(file.type.toLowerCase()) && !validExt) {
      setManualError('Bukti harus berupa berkas PDF, JPG, atau PNG.')
      setManualFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setManualError('Ukuran berkas bukti maksimal 10 MB.')
      setManualFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    setManualFile(file)
  }

  const submitManualReport = async () => {
    setManualError('')
    if (!selectedManualCandidate) {
      setManualError('Pilih siswa terlebih dahulu.')
      return
    }
    if (selectedManualCandidate.hasPendingProof) {
      setManualError('Siswa ini sudah memiliki bukti pembayaran yang menunggu pemeriksaan.')
      return
    }
    if (!manualTransferDate || !/^\d{4}-\d{2}-\d{2}$/.test(manualTransferDate)) {
      setManualError('Pilih tanggal transfer / mengangsur yang valid.')
      return
    }
    const parsedAmount = parseNominalInput(manualAmountRaw)
    if (parsedAmount === null) {
      setManualError('Masukkan nominal transfer yang valid (minimal Rp1).')
      return
    }
    if (parsedAmount > selectedManualCandidate.remainingObligation) {
      setManualError(
        `Nominal melebihi sisa kewajiban angsuran (${money(selectedManualCandidate.remainingObligation)}).`,
      )
      return
    }
    if (!manualFile) {
      setManualError('Unggah berkas bukti transfer (PDF, JPG, atau PNG).')
      return
    }

    setManualSubmitting(true)
    try {
      const formData = new FormData()
      formData.set('applicationDocId', selectedManualCandidate.application.id)
      formData.set('installmentNumber', String(selectedManualCandidate.nextInstallment))
      formData.set('transferDate', manualTransferDate)
      formData.set('amount', String(parsedAmount))
      if (manualNote.trim()) {
        formData.set('adminNote', manualNote.trim())
      }
      formData.set('file', manualFile)

      const response = await fetch('/api/admin/payment-proofs', {
        method: 'POST',
        body: formData,
      })
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        message?: string
      }
      if (!response.ok || !payload.ok) {
        setManualError(payload.message || 'Laporan manual belum dapat disimpan. Silakan coba lagi.')
        return
      }

      const studentName = selectedManualCandidate.application.applicantName
      const installmentNo = selectedManualCandidate.nextInstallment
      setManualOpen(false)
      setManualFile(null)
      setManualAppId('')
      setManualTransferDate(todayJakartaIso())
      setManualAmountRaw('')
      setManualNote('')
      setMessage(
        `Laporan manual angsuran ${installmentNo} untuk ${studentName} berhasil ditambahkan dan masuk ke daftar Menunggu Pemeriksaan.`,
      )
      triggerRefresh()
    } catch {
      setManualError('Koneksi bermasalah saat menyimpan laporan. Silakan coba lagi.')
    } finally {
      setManualSubmitting(false)
    }
  }

  const rows = useMemo(
    () =>
      proofs.flatMap((proof) => {
        const application = applications.find((entry) => entry.id === proof.applicationDocId)
        if (!application) return []
        const plan = application.financialPlan ?? {}
        const baseSchedule = resolveInstallmentSchedule(
          application.product,
          plan,
          application.destination,
        )
        const scheduleTotal = baseSchedule.reduce((sum, row) => sum + row.amount, 0)
        const effectiveObligation =
          application.product === 'FULL_COVER'
            ? Number(plan.totalObligationIfCoe) ||
              scheduleTotal ||
              Number(plan.totalObligation) ||
              0
            : Number(plan.totalObligation) || scheduleTotal || 0
        const appPayments = payments.filter(
          (payment) =>
            payment.status === 'PAID' &&
            (payment.applicationDocId === application.id ||
              (!payment.applicationDocId && payment.applicationId === application.applicationId)),
        )
        const totalPaid = appPayments.reduce((sum, payment) => sum + payment.amount, 0)
        const dynamicSchedule = calculateDynamicInstallmentSchedule({
          baseSchedule,
          totalObligation: effectiveObligation,
          payments: appPayments,
          paidInstallmentNumbers: application.paidInstallments,
          applicationStatus: application.status,
        })
        const installment = dynamicSchedule.find(
          (entry) => entry.installment === proof.installmentNumber,
        )
        const remainingObligation =
          effectiveObligation > 0 ? Math.max(0, effectiveObligation - totalPaid) : null
        const akad = plan.akadDocument
        const studentNumber =
          akad && typeof akad === 'object' && 'studentNumber' in akad
            ? String(akad.studentNumber ?? '')
            : (application.studentNumber ?? '')
        return [
          {
            proof,
            application,
            studentNumber,
            scheduledAmount: installment?.amount ?? null,
            remainingObligation,
            dueDate: installment?.dueDate ?? '',
          },
        ]
      }),
    [proofs, applications, payments],
  )

  const openPreview = (proofId: string) => {
    setError('')
    setMessage('')
    setEditTarget(null)
    setImgZoomed(false)
    if (previewId !== proofId) {
      setImgLoaded(false)
    }
    setPreviewId(proofId)
  }

  const startEdit = (proof: AdminPaymentProofRecord) => {
    setError('')
    setMessage('')
    setEditTarget({
      proofId: proof.id,
      rawValue: proof.amount.toLocaleString('id-ID'),
    })
  }

  const validateEditedAmount = (
    rawValue: string,
    remainingObligation: number | null,
  ): { ok: true; amount: number } | { ok: false; message: string } => {
    const parsed = parseNominalInput(rawValue)
    if (parsed === null) {
      return { ok: false, message: 'Masukkan nominal transfer yang valid (minimal Rp1).' }
    }
    if (remainingObligation !== null && parsed > remainingObligation) {
      return {
        ok: false,
        message: `Nominal melebihi seluruh sisa kewajiban angsuran (${money(remainingObligation)}).`,
      }
    }
    return { ok: true, amount: parsed }
  }

  const saveNominal = async (proofId: string, remainingObligation: number | null) => {
    if (!editTarget || editTarget.proofId !== proofId) return
    setError('')
    setMessage('')
    const validated = validateEditedAmount(editTarget.rawValue, remainingObligation)
    if (!validated.ok) {
      setError(validated.message)
      return
    }
    setSavingId(proofId)
    try {
      const result = await updatePaymentProofAmount(proofId, validated.amount)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setEditTarget(null)
      setMessage(`Nominal transfer diperbarui menjadi ${money(validated.amount)}.`)
      triggerRefresh()
    } catch {
      setError('Nominal belum berhasil disimpan. Silakan coba lagi.')
    } finally {
      setSavingId(null)
    }
  }

  const review = async (proofId: string, action: 'approve' | 'reject') => {
    setError('')
    setMessage('')
    if (
      action === 'reject' &&
      !window.confirm(
        'Tolak bukti dan hapus berkasnya? Siswa dapat mengunggah bukti baru setelahnya.',
      )
    ) {
      return
    }

    let approvedAmount: number | undefined
    if (action === 'approve' && editTarget && editTarget.proofId === proofId) {
      const row = rows.find((entry) => entry.proof.id === proofId)
      const validated = validateEditedAmount(editTarget.rawValue, row?.remainingObligation ?? null)
      if (!validated.ok) {
        setError(validated.message)
        return
      }
      approvedAmount = validated.amount
    }

    setBusyId(proofId)
    try {
      const result =
        action === 'approve'
          ? await approvePaymentProof(proofId, approvedAmount)
          : await rejectAndDeletePaymentProof(proofId)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setEditTarget(null)
      setPreviewId(null)
      setMessage(
        action === 'approve'
          ? 'Pembayaran disetujui dan masuk ke Riwayat Angsuran.'
          : 'Bukti dihapus. Siswa dapat mengunggah ulang.',
      )
      triggerRefresh()
    } catch {
      setError('Tindakan belum berhasil. Silakan coba lagi.')
    } finally {
      setBusyId(null)
    }
  }

  const preview = rows.find((row) => row.proof.id === previewId)

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-white via-blue-50/40 to-emerald-50/30 p-5 shadow-xs sm:p-6">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Monitor Angsuran</h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Tinjau bukti pembayaran yang dikirim siswa. Admin dapat menyesuaikan nominal transfer
              bila belum sesuai bukti sebelum menyetujui. Pembayaran yang disetujui tercatat pada
              Riwayat Angsuran siswa.
            </p>
          </div>
          <div className="flex items-stretch gap-2.5">
            <div className="rounded-xl bg-white px-4 py-2 text-center ring-1 ring-blue-100">
              <strong className="block text-xl font-extrabold text-[var(--primary)]">
                {rows.length}
              </strong>
              <span className="text-[10px] font-semibold text-slate-500">Menunggu pemeriksaan</span>
            </div>
            <button
              aria-label="Input laporan angsuran manual"
              className="grid w-14 shrink-0 place-items-center rounded-xl bg-[var(--primary)] text-white shadow-sm transition hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              onClick={openManualModal}
              title="Input laporan angsuran manual"
              type="button"
            >
              <PlusIcon className="size-6" />
            </button>
          </div>
        </div>
      </section>

      {!preview && error && (
        <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
      {!preview && message && (
        <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800" role="status">
          {message}
        </p>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {rows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
              <svg
                aria-hidden="true"
                className="size-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <h2 className="mt-3 text-sm font-bold text-slate-800">
              Belum ada bukti untuk diperiksa
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Bukti pembayaran baru akan muncul di sini.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1080px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-4 py-3">Program & LPK</th>
                    <th className="px-4 py-3">Angsuran</th>
                    <th className="px-4 py-3 text-right">Nominal transfer</th>
                    <th className="px-4 py-3">Bukti dikirim</th>
                    <th className="px-4 py-3">Berkas</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(
                    ({
                      proof,
                      application,
                      studentNumber,
                      scheduledAmount,
                      remainingObligation,
                      dueDate,
                    }) => {
                      const isEditingRow = !preview && editTarget?.proofId === proof.id
                      return (
                        <tr className="align-middle hover:bg-slate-50/70" key={proof.id}>
                          <td className="px-4 py-3">
                            <strong className="block max-w-48 truncate text-xs text-slate-900">
                              {application.applicantName}
                            </strong>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] text-emerald-700">
                                {studentNumber ? `NIS ${studentNumber}` : 'NIS belum tersedia'}
                              </span>
                              {proof.submissionSource === 'ADMIN_MANUAL' && (
                                <span
                                  className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 ring-1 ring-amber-200"
                                  title={
                                    proof.adminNote
                                      ? `Catatan: ${proof.adminNote}`
                                      : 'Diinput manual oleh admin'
                                  }
                                >
                                  Input Admin
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <strong className="block text-[11px] text-slate-800">
                              {productLabel(application.product)}
                            </strong>
                            <span className="mt-0.5 block max-w-48 truncate text-[10px] text-slate-500">
                              {application.lpkName || 'LPK belum tercatat'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <strong className="block text-[11px] text-slate-800">
                              Angsuran {proof.installmentNumber}
                            </strong>
                            <span className="mt-0.5 block text-[10px] text-slate-500">
                              Jadwal: {dueDate ? dateOnly(dueDate) : 'Fleksibel'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isEditingRow ? (
                              <NominalEditorForm
                                busy={savingId === proof.id}
                                compact
                                onCancel={() => setEditTarget(null)}
                                onChange={(rawValue) =>
                                  setEditTarget({ proofId: proof.id, rawValue })
                                }
                                onSave={() => void saveNominal(proof.id, remainingObligation)}
                                value={editTarget.rawValue}
                              />
                            ) : (
                              <>
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <strong className="text-xs font-bold text-slate-900">
                                    {money(proof.amount)}
                                  </strong>
                                  <button
                                    aria-label={`Edit nominal transfer ${application.applicantName}`}
                                    className="grid size-6 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[var(--primary)]"
                                    disabled={busyId === proof.id || savingId === proof.id}
                                    onClick={() => startEdit(proof)}
                                    title="Edit nominal transfer"
                                    type="button"
                                  >
                                    <PencilIcon />
                                  </button>
                                </div>
                                <span className="mt-0.5 block text-[10px] text-slate-500">
                                  Tagihan berjalan {scheduledAmount ? money(scheduledAmount) : '—'}
                                  {proof.originalAmount && proof.originalAmount !== proof.amount
                                    ? ` · Input siswa ${money(proof.originalAmount)}`
                                    : ''}
                                </span>
                              </>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[10px] text-slate-600">
                            {proof.transferDate && (
                              <strong className="block text-[10px] text-slate-800">
                                Tgl bayar: {dateOnly(proof.transferDate)}
                              </strong>
                            )}
                            <span className={proof.transferDate ? 'block text-slate-400' : ''}>
                              {dateTime(proof.submittedAt)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="block max-w-36 truncate text-[10px] text-slate-600">
                              {proof.fileName}
                            </span>
                            <span className="text-[9px] uppercase text-slate-400">
                              {proof.mimeType.split('/').pop()}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                                onClick={() => openPreview(proof.id)}
                                type="button"
                              >
                                Pratinjau
                              </button>
                              <button
                                aria-label={`Tolak dan hapus bukti ${application.applicantName}`}
                                className="grid size-8 place-items-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                disabled={busyId === proof.id || savingId === proof.id}
                                onClick={() => void review(proof.id, 'reject')}
                                title="Tolak dan hapus"
                                type="button"
                              >
                                <TrashIcon />
                              </button>
                              <button
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                disabled={busyId === proof.id || savingId === proof.id}
                                onClick={() => void review(proof.id, 'approve')}
                                type="button"
                              >
                                {busyId === proof.id ? 'Memproses…' : 'Setujui'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    },
                  )}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 p-3 md:hidden">
              {rows.map(
                ({
                  proof,
                  application,
                  studentNumber,
                  scheduledAmount,
                  remainingObligation,
                  dueDate,
                }) => {
                  const isEditingCard = !preview && editTarget?.proofId === proof.id
                  return (
                    <article className="rounded-xl border border-slate-200 p-3.5" key={proof.id}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="break-words text-sm font-bold text-slate-900">
                            {application.applicantName}
                          </h2>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 break-all font-mono text-[10px] text-emerald-700">
                            <span>
                              {studentNumber ? `NIS ${studentNumber}` : 'NIS belum tersedia'}
                            </span>
                            {proof.submissionSource === 'ADMIN_MANUAL' && (
                              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-sans text-[9px] font-bold text-amber-800 ring-1 ring-amber-200">
                                Input Admin
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <strong className="text-sm text-slate-900">{money(proof.amount)}</strong>
                          {!isEditingCard && (
                            <button
                              aria-label={`Edit nominal transfer ${application.applicantName}`}
                              className="grid size-7 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-[var(--primary)]"
                              disabled={busyId === proof.id || savingId === proof.id}
                              onClick={() => startEdit(proof)}
                              title="Edit nominal"
                              type="button"
                            >
                              <PencilIcon />
                            </button>
                          )}
                        </div>
                      </div>
                      {isEditingCard && (
                        <div className="mt-2.5 rounded-lg border border-blue-100 bg-blue-50/50 p-2.5">
                          <p className="mb-1.5 text-[10px] font-semibold text-slate-600">
                            Ubah nominal transfer sesuai bukti:
                          </p>
                          <NominalEditorForm
                            busy={savingId === proof.id}
                            onCancel={() => setEditTarget(null)}
                            onChange={(rawValue) => setEditTarget({ proofId: proof.id, rawValue })}
                            onSave={() => void saveNominal(proof.id, remainingObligation)}
                            value={editTarget.rawValue}
                          />
                        </div>
                      )}
                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[11px]">
                        <p className="break-words text-slate-700">
                          {productLabel(application.product)} ·{' '}
                          {application.lpkName || 'LPK belum tercatat'}
                        </p>
                        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-slate-500">
                          <span>
                            Angsuran {proof.installmentNumber} ·{' '}
                            {dueDate ? dateOnly(dueDate) : 'Fleksibel'}
                          </span>
                          <span>
                            {proof.transferDate
                              ? `Tgl bayar ${dateOnly(proof.transferDate)} · `
                              : ''}
                            Dikirim {dateTime(proof.submittedAt)}
                          </span>
                        </div>
                        <p className="break-all text-slate-500">
                          Tagihan berjalan: {scheduledAmount ? money(scheduledAmount) : '—'}
                          {proof.originalAmount && proof.originalAmount !== proof.amount
                            ? ` · Input siswa ${money(proof.originalAmount)}`
                            : ''}{' '}
                          · {proof.fileName}
                        </p>
                      </div>
                      <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2 border-t border-slate-100 pt-3">
                        <button
                          className="min-h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700"
                          onClick={() => openPreview(proof.id)}
                          type="button"
                        >
                          Pratinjau
                        </button>
                        <button
                          aria-label={`Tolak dan hapus bukti ${application.applicantName}`}
                          className="grid size-10 place-items-center rounded-lg border border-rose-200 text-rose-700 disabled:opacity-50"
                          disabled={busyId === proof.id || savingId === proof.id}
                          onClick={() => void review(proof.id, 'reject')}
                          title="Tolak dan hapus"
                          type="button"
                        >
                          <TrashIcon />
                        </button>
                        <button
                          className="min-h-10 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-50"
                          disabled={busyId === proof.id || savingId === proof.id}
                          onClick={() => void review(proof.id, 'approve')}
                          type="button"
                        >
                          {busyId === proof.id ? 'Memproses…' : 'Setujui'}
                        </button>
                      </div>
                    </article>
                  )
                },
              )}
            </div>
          </>
        )}
      </section>

      {preview && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setEditTarget(null)
              setPreviewId(null)
            }
          }}
        >
          <section
            aria-label={`Pratinjau bukti ${preview.application.applicantName}`}
            aria-modal="true"
            className="flex h-[96dvh] max-h-[96dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[92dvh] sm:max-h-[92dvh] sm:rounded-2xl"
            key={previewId}
            role="dialog"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-slate-900">
                  Bukti Angsuran {preview.proof.installmentNumber} ·{' '}
                  {preview.application.applicantName}
                </h2>
                <p className="truncate text-[10px] text-slate-500">
                  {money(preview.proof.amount)}
                  {preview.proof.transferDate
                    ? ` · Tgl bayar ${dateOnly(preview.proof.transferDate)}`
                    : ''}{' '}
                  · {preview.proof.fileName}
                  {preview.proof.submissionSource === 'ADMIN_MANUAL' ? ' · Input Admin' : ''}
                </p>
                {preview.proof.adminNote && (
                  <p className="truncate text-[10px] font-medium text-amber-700">
                    Catatan: {preview.proof.adminNote}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  aria-label={`Tolak dan hapus bukti ${preview.application.applicantName}`}
                  className="grid size-9 place-items-center rounded-full border border-rose-200 text-rose-700 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50"
                  disabled={busyId === preview.proof.id || savingId === preview.proof.id}
                  onClick={() => void review(preview.proof.id, 'reject')}
                  title="Tolak dan hapus bukti"
                  type="button"
                >
                  <TrashIcon />
                </button>
                <button
                  className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                  disabled={busyId === preview.proof.id || savingId === preview.proof.id}
                  onClick={() => void review(preview.proof.id, 'approve')}
                  type="button"
                >
                  {busyId === preview.proof.id ? 'Memproses…' : 'Setujui'}
                </button>
                <button
                  aria-label="Tutup pratinjau"
                  className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
                  onClick={() => {
                    setEditTarget(null)
                    setPreviewId(null)
                  }}
                  type="button"
                >
                  ×
                </button>
              </div>
            </header>

            <div className="shrink-0 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
              {editTarget?.proofId === preview.proof.id ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">Sesuaikan nominal transfer</span>
                    {preview.remainingObligation !== null && (
                      <span className="ml-2 text-[10px] text-slate-500">
                        (Sisa kewajiban: {money(preview.remainingObligation)})
                      </span>
                    )}
                  </div>
                  <NominalEditorForm
                    busy={savingId === preview.proof.id || busyId === preview.proof.id}
                    onCancel={() => {
                      setError('')
                      setEditTarget(null)
                    }}
                    onChange={(rawValue) => setEditTarget({ proofId: preview.proof.id, rawValue })}
                    onSave={() => void saveNominal(preview.proof.id, preview.remainingObligation)}
                    value={editTarget.rawValue}
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                    <span className="text-[11px] text-slate-500">Nominal transfer:</span>
                    <strong className="font-bold text-slate-900">
                      {money(preview.proof.amount)}
                    </strong>
                    {preview.scheduledAmount !== null && (
                      <span className="text-[11px] text-slate-500">
                        · Tagihan berjalan ke-{preview.proof.installmentNumber}:{' '}
                        {money(preview.scheduledAmount)}
                      </span>
                    )}
                    {preview.proof.originalAmount &&
                      preview.proof.originalAmount !== preview.proof.amount && (
                        <span className="text-[11px] text-slate-400">
                          (Input siswa: {money(preview.proof.originalAmount)})
                        </span>
                      )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {preview.proof.mimeType.startsWith('image/') && imgLoaded && (
                      <button
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
                        onClick={() => setImgZoomed((current) => !current)}
                        type="button"
                      >
                        {imgZoomed ? 'Pas Layar' : 'Perbesar'}
                      </button>
                    )}
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-blue-300 hover:text-[var(--primary)] disabled:opacity-50"
                      disabled={busyId === preview.proof.id || savingId === preview.proof.id}
                      onClick={() => startEdit(preview.proof)}
                      type="button"
                    >
                      <PencilIcon className="size-3" />
                      <span>Edit Nominal</span>
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <p
                  className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700"
                  role="alert"
                >
                  {error}
                </p>
              )}
              {message && (
                <p
                  className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800"
                  role="status"
                >
                  {message}
                </p>
              )}
            </div>

            <div className="relative flex min-h-0 flex-1 overflow-auto bg-slate-100 p-2 sm:p-4">
              {preview.proof.mimeType.startsWith('image/') ? (
                <>
                  {!imgLoaded && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                      <div className="size-10 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-500" />
                      <p className="text-xs text-slate-400">Memuat gambar…</p>
                    </div>
                  )}
                  <img
                    alt={`Bukti pembayaran ${preview.application.applicantName}`}
                    className={`m-auto rounded-lg shadow-xs ${
                      imgZoomed
                        ? 'h-auto w-auto max-w-full cursor-zoom-out'
                        : 'h-auto max-h-full w-auto max-w-full cursor-zoom-in object-contain'
                    }${imgLoaded ? '' : ' invisible'}`}
                    onClick={() => {
                      if (imgLoaded) setImgZoomed((current) => !current)
                    }}
                    onLoad={() => setImgLoaded(true)}
                    src={`/api/admin/payment-proofs/${preview.proof.id}`}
                    title={imgZoomed ? 'Klik untuk pas layar' : 'Klik untuk perbesar'}
                  />
                </>
              ) : (
                <iframe
                  className="h-full min-h-0 w-full rounded-lg bg-white"
                  src={`/api/admin/payment-proofs/${preview.proof.id}`}
                  title={`Bukti pembayaran ${preview.application.applicantName}`}
                />
              )}
            </div>
          </section>
        </div>
      )}

      {manualOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeManualModal()
          }}
        >
          <section
            aria-label="Input laporan angsuran manual"
            aria-modal="true"
            className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
            role="dialog"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Input Laporan Angsuran Manual
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Bantu laporkan bukti transfer dari WhatsApp untuk siswa berstatus Menunggu Bayar
                  atau Siswa Aktif.
                </p>
              </div>
              <button
                aria-label="Tutup form laporan manual"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 disabled:opacity-50"
                disabled={manualSubmitting}
                onClick={closeManualModal}
                type="button"
              >
                ×
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <div>
                <label
                  className="mb-1.5 block font-bold text-slate-800"
                  htmlFor="manual-student-search"
                >
                  Pilih Siswa
                </label>
                <input
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-blue-100"
                  disabled={manualSubmitting}
                  id="manual-student-search"
                  onChange={(event) => setManualSearch(event.target.value)}
                  placeholder="Cari nama, NIS, kode pengajuan, atau LPK..."
                  type="text"
                  value={manualSearch}
                />
                <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-1.5">
                  {filteredManualCandidates.length === 0 ? (
                    <p className="px-2 py-5 text-center text-[11px] text-slate-400">
                      Tidak ada siswa Menunggu Bayar atau Siswa Aktif yang cocok.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {filteredManualCandidates.map((candidate) => {
                        const selected = manualAppId === candidate.application.id
                        return (
                          <li key={candidate.application.id}>
                            <button
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                                candidate.hasPendingProof
                                  ? 'cursor-not-allowed opacity-55'
                                  : selected
                                    ? 'bg-blue-50 ring-1 ring-[var(--primary)]'
                                    : 'hover:bg-white'
                              }`}
                              disabled={candidate.hasPendingProof || manualSubmitting}
                              onClick={() => selectManualStudent(candidate)}
                              type="button"
                            >
                              <div className="min-w-0">
                                <strong className="block truncate text-xs text-slate-900">
                                  {candidate.application.applicantName}
                                </strong>
                                <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                                  {candidate.studentNumber
                                    ? `NIS ${candidate.studentNumber}`
                                    : candidate.application.applicationId}{' '}
                                  · {productLabel(candidate.application.product)}
                                </span>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-0.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                    candidate.hasPendingProof
                                      ? 'bg-amber-100 text-amber-800'
                                      : candidate.categoryLabel === 'Menunggu Bayar'
                                        ? 'bg-violet-50 text-violet-700'
                                        : 'bg-emerald-50 text-emerald-700'
                                  }`}
                                >
                                  {candidate.hasPendingProof
                                    ? 'Bukti menunggu'
                                    : candidate.categoryLabel}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Ke-{candidate.nextInstallment} ·{' '}
                                  {money(candidate.scheduledAmount)}
                                </span>
                              </div>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {selectedManualCandidate && (
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                  <div>
                    <span className="block text-[10px] text-slate-500">Angsuran Berjalan</span>
                    <strong className="mt-0.5 block text-xs font-extrabold text-slate-900">
                      Ke-{selectedManualCandidate.nextInstallment}
                    </strong>
                    <span className="block text-[10px] text-slate-500">
                      {selectedManualCandidate.dueDate
                        ? dateOnly(selectedManualCandidate.dueDate)
                        : 'Fleksibel'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Tagihan Berjalan</span>
                    <strong className="mt-0.5 block text-xs font-extrabold text-[var(--primary)]">
                      {money(selectedManualCandidate.scheduledAmount)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Sisa Kewajiban</span>
                    <strong className="mt-0.5 block text-xs font-extrabold text-slate-900">
                      {money(selectedManualCandidate.remainingObligation)}
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <span className="mb-1.5 block font-bold text-slate-800">
                  Tanggal Transfer / Mengangsur
                </span>
                <BirthDatePicker
                  disabled={manualSubmitting}
                  label="tanggal transfer"
                  mode="past"
                  onChange={setManualTransferDate}
                  value={manualTransferDate}
                  valueFormat="iso"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Isi sesuai tanggal transfer pada bukti pembayaran. Akan dipakai sebagai tanggal
                  bayar saat disetujui.
                </p>
              </div>

              <div>
                <label
                  className="mb-1.5 block font-bold text-slate-800"
                  htmlFor="manual-transfer-amount"
                >
                  Nominal Transfer
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-xs font-semibold text-slate-500">
                    Rp
                  </span>
                  <input
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-bold text-slate-900 outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                    disabled={manualSubmitting || !selectedManualCandidate}
                    id="manual-transfer-amount"
                    inputMode="numeric"
                    onChange={(event) => setManualAmountRaw(formatNominalInput(event.target.value))}
                    placeholder="0"
                    type="text"
                    value={manualAmountRaw}
                  />
                </div>
                <p className="mt-1 text-[10px] text-slate-500">
                  Otomatis terisi sesuai tagihan berjalan. Ubah bila nominal di bukti transfer
                  berbeda.
                </p>
              </div>

              <div>
                <label
                  className="mb-1.5 block font-bold text-slate-800"
                  htmlFor="manual-proof-file"
                >
                  Bukti Transfer (PDF, JPG, PNG · maks. 10 MB)
                </label>
                <input
                  accept="application/pdf,image/jpeg,image/png"
                  className="block w-full rounded-xl border border-slate-200 bg-white p-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[var(--primary)] hover:file:bg-blue-100 disabled:opacity-50"
                  disabled={manualSubmitting}
                  id="manual-proof-file"
                  onChange={(event) => handleManualFileChange(event.target.files?.[0] ?? null)}
                  ref={fileInputRef}
                  type="file"
                />
                {manualFile && (
                  <div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    {manualFilePreviewUrl ? (
                      <img
                        alt="Pratinjau bukti transfer"
                        className="size-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                        src={manualFilePreviewUrl}
                      />
                    ) : (
                      <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-slate-200 text-[10px] font-bold uppercase text-slate-600">
                        PDF
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-slate-800">
                        {manualFile.name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {(manualFile.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  className="mb-1.5 block font-bold text-slate-800"
                  htmlFor="manual-admin-note"
                >
                  Catatan Admin <span className="font-normal text-slate-400">(opsional)</span>
                </label>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-blue-100"
                  disabled={manualSubmitting}
                  id="manual-admin-note"
                  maxLength={300}
                  onChange={(event) => setManualNote(event.target.value)}
                  placeholder="Contoh: Dikirim via WhatsApp, HP siswa kendala."
                  rows={2}
                  value={manualNote}
                />
              </div>

              {manualError && (
                <p
                  className="rounded-xl bg-red-50 px-3 py-2.5 text-[11px] font-medium text-red-700"
                  role="alert"
                >
                  {manualError}
                </p>
              )}
            </div>

            <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <button
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                disabled={manualSubmitting}
                onClick={closeManualModal}
                type="button"
              >
                Batal
              </button>
              <button
                className="h-9 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-wait disabled:opacity-60"
                disabled={manualSubmitting}
                onClick={() => void submitManualReport()}
                type="button"
              >
                {manualSubmitting ? 'Menyimpan…' : 'Kirim ke Daftar Periksa'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
