'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AdminPaymentRecord, FinancingApplicationRecord } from '@/lib/firebase-data'
import { resolveInstallmentSchedule } from '@/lib/installment-schedule'
import {
  VKB_ACCOUNTS,
  VKB_ALL_CATEGORIES,
  VKB_CATEGORIES,
  VKB_MAIN_ACCOUNT,
  VKB_OTHER_CATEGORIES,
  type VkbBalanceSheetSnapshot,
  type VkbLedgerRecord,
  type VkbOtherAccounts,
  buildVkbCsv,
  computeVkbBalance,
  computeVkbCategorySummaries,
  computeVkbIncomeStatement,
  computeVkbInvestorSummaries,
  computeVkbRunningBalances,
  getDefaultPeriodRange,
  getVkbMutasiLabel,
  vkbAccountOf,
} from '@/lib/vkb-finance'
import { addVkbEntry, syncVkbWithSheet, voidVkbEntry } from './vkb-actions'
import {
  addVkbAccountEntry,
  mirrorVkbOtherSheets,
  setVkbAccountCategory,
  voidVkbAccountEntry,
} from './vkb-account-actions'
import {
  AccountBalances,
  AccountPeriodTable,
  AccountSwitch,
  type AccountView,
  CategoryPicker,
  ImportDialog,
  ReconcileDialog,
  TransferDialog,
} from './vkb-accounts'
import type { AnnualContract } from '@/lib/vkb-annual'
import { AnnualReportPanel } from './vkb-annual-report'
import { ConfirmDialog } from '../_components/confirm-dialog'
import { BirthDatePicker } from '../_components/date-picker'
import { FormAlert, Glide, ProgressButton } from '../_components/ui'
import { FormSelect } from '../_components/form-select'

type VkbTab = 'tahunan' | 'mutasi' | 'asset' | 'neraca' | 'labarugi' | 'periode' | 'arsip'

const money = (amount: number) => `Rp${Math.round(amount).toLocaleString('id-ID')}`
const moneyParen = (amount: number) => (amount > 0 ? `(${money(amount)})` : money(0))
const moneySigned = (amount: number) => (amount < 0 ? `-${money(Math.abs(amount))}` : money(amount))

const formatNominalInput = (raw: string) => {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  const parsed = Number.parseInt(digits, 10)
  return Number.isFinite(parsed) ? parsed.toLocaleString('id-ID') : ''
}

const parseNominalInput = (raw: string): number => {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return 0
  const parsed = Number.parseInt(digits, 10)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0
}

const formatDateShort = (iso: string) => {
  if (!iso) return '—'
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      <path
        d="M3 6h18m-2 0-.9 14H5.9L5 6m3 0V4h8v2m-7 4v6m4-6v6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function VkbFinancePanel({
  ledger,
  other,
  neracaSnapshot,
  applications,
  payments,
  todayIso,
  onRefresh,
}: {
  ledger: VkbLedgerRecord[]
  other: VkbOtherAccounts
  neracaSnapshot: VkbBalanceSheetSnapshot | null
  applications: FinancingApplicationRecord[]
  payments: AdminPaymentRecord[]
  todayIso: string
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
  const [activeTab, setActiveTab] = useState<VkbTab>('mutasi')
  const [account, setAccount] = useState<AccountView>(VKB_MAIN_ACCOUNT.id)
  const isMain = account === VKB_MAIN_ACCOUNT.id
  const [dialog, setDialog] = useState<'transfer' | 'import' | { reconcile: string } | null>(null)
  const [savingCategory, setSavingCategory] = useState('')
  const allEntries = useMemo(() => [...ledger, ...other.ledger], [ledger, other.ledger])
  const viewEntries = useMemo(
    () =>
      account === 'ALL' ? allEntries : allEntries.filter((row) => vkbAccountOf(row).id === account),
    [account, allEntries],
  )
  const viewAccountName = VKB_ACCOUNTS.find((item) => item.id === account)?.name ?? 'Semua rekening'
  const accountChecks = useMemo(
    () =>
      VKB_ACCOUNTS.map((item) => {
        const rows = allEntries.filter((row) => !row.voidedAt && vkbAccountOf(row).id === item.id)
        const bank = other.bankBalances[item.id] ?? null
        return {
          name: item.name,
          // Data contoh di versi uji coba bukan mutasi sungguhan.
          count: other.sample && item.id !== VKB_MAIN_ACCOUNT.id ? 0 : rows.length,
          book: computeVkbBalance(rows, bank?.date),
          bank,
        }
      }),
    [allEntries, other.bankBalances, other.sample],
  )
  const mainBalance = useMemo(() => computeVkbBalance(ledger), [ledger])
  const otherBalance = useMemo(() => computeVkbBalance(other.ledger), [other.ledger])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [yearFilter, setYearFilter] = useState('ALL')
  const [neracaYear, setNeracaYear] = useState<'ALL' | '2026' | '2025' | '2024'>('ALL')
  const [labaRugiYear, setLabaRugiYear] = useState(() => todayIso.slice(0, 4) || '2026')
  const [visibleMutasiLimit, setVisibleMutasiLimit] = useState(250)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [syncingSheet, setSyncingSheet] = useState(false)

  // Modal Tambah Mutasi
  const [addOpen, setAddOpen] = useState(false)
  const [formAccount, setFormAccount] = useState<string>(VKB_MAIN_ACCOUNT.id)
  const formIsMain = formAccount === VKB_MAIN_ACCOUNT.id
  const [formDate, setFormDate] = useState(todayIso)
  const [formDescription, setFormDescription] = useState('')
  const [formCategory, setFormCategory] = useState<string>('Operation Cost')
  const [formFlowType, setFormFlowType] = useState<'CREDIT' | 'DEBIT'>('CREDIT')
  const [formAmountRaw, setFormAmountRaw] = useState('')
  const [formPaidBy, setFormPaidBy] = useState('V Works')
  const [formNotes, setFormNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Modal Void
  const [voidTarget, setVoidTarget] = useState<VkbLedgerRecord | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voiding, setVoiding] = useState(false)

  // Rekap Periode (Catatan Panut)
  const defaultPeriod = useMemo(() => getDefaultPeriodRange(todayIso), [todayIso])
  const [periodFrom, setPeriodFrom] = useState(defaultPeriod.from)
  const [periodTo, setPeriodTo] = useState(defaultPeriod.to)

  const {
    rows: ledgerWithBalances,
    totalDebit,
    totalCredit,
    endingBalance,
  } = useMemo(() => computeVkbRunningBalances(viewEntries), [viewEntries])
  // Rekap angsuran siswa hanya dari rekening utama, apa pun rekening yang sedang dilihat.
  const mainRows = useMemo(() => computeVkbRunningBalances(ledger).rows, [ledger])

  const availableYears = useMemo(() => {
    const years = new Set<string>()
    for (const row of viewEntries) {
      if (row.voidedAt) continue
      const y = row.date.slice(0, 4)
      if (/^\d{4}$/.test(y)) years.add(y)
    }
    return [...years].sort((a, b) => b.localeCompare(a))
  }, [viewEntries])

  const filteredMutasiRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = ledgerWithBalances.filter((row) => {
      if (row.voidedAt) return false
      if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false
      if (yearFilter !== 'ALL' && !row.date.startsWith(yearFilter)) return false
      if (dateFrom && row.date < dateFrom) return false
      if (dateTo && row.date > dateTo) return false
      if (q) {
        const hay = `${row.description} ${row.category} ${row.paidBy} ${row.notes}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    return [...filtered].reverse()
  }, [ledgerWithBalances, categoryFilter, yearFilter, dateFrom, dateTo, search])

  const visibleMutasiRows = useMemo(
    () => filteredMutasiRows.slice(0, visibleMutasiLimit),
    [filteredMutasiRows, visibleMutasiLimit],
  )

  const categorySummaries = useMemo(() => computeVkbCategorySummaries(viewEntries), [viewEntries])
  const investorSummaries = useMemo(() => computeVkbInvestorSummaries(ledger), [ledger])
  const incomeStatement = useMemo(
    () => computeVkbIncomeStatement(viewEntries, labaRugiYear),
    [viewEntries, labaRugiYear],
  )

  const studentAssetRows = useMemo(() => {
    return applications
      .filter((app) => app.status === 'ACTIVE' || app.status === 'COMPLETED')
      .map((app) => {
        const plan = app.financialPlan ?? {}
        const schedule = resolveInstallmentSchedule(app.product, plan, app.destination)
        const scheduleTotal = schedule.reduce((sum, r) => sum + r.amount, 0)
        const totalObligation =
          app.product === 'FULL_COVER'
            ? Number(plan.totalObligationIfCoe) ||
              scheduleTotal ||
              Number(plan.totalObligation) ||
              0
            : Number(plan.totalObligation) || scheduleTotal || 0
        const principal = Number(plan.principal) || Number(plan.nafaqahAmount) || 0
        const appPayments = payments.filter(
          (p) =>
            p.status === 'PAID' &&
            (p.applicationDocId === app.id ||
              (!p.applicationDocId && p.applicationId === app.applicationId)),
        )
        const totalPaid = appPayments.reduce((sum, p) => sum + p.amount, 0)
        const remaining = Math.max(0, totalObligation - totalPaid)
        return {
          id: app.id,
          name: app.applicantName,
          applicationId: app.applicationId,
          product: app.product,
          txCount: appPayments.length,
          totalPaid,
          totalObligation,
          remaining,
          principal,
          status: remaining <= 0 && totalObligation > 0 ? 'Lunas' : 'Berjalan',
        }
      })
      .sort((a, b) => b.remaining - a.remaining)
  }, [applications, payments])

  const annualContracts = useMemo<AnnualContract[]>(() => {
    const fromApp = applications.flatMap((app): AnnualContract[] => {
      if (app.status !== 'ACTIVE' && app.status !== 'COMPLETED') return []
      const plan = app.financialPlan ?? {}
      const total = studentAssetRows.find((row) => row.id === app.id)?.totalObligation ?? 0
      const nafaqah = Number(plan.nafaqahTotal) || 0
      const principal = Number(plan.principal) || 0
      const cost =
        app.product === 'ALUMNI_FINANCING'
          ? principal
          : app.product === 'FULL_COVER'
            ? nafaqah
            : nafaqah > 0
              ? nafaqah + (Number(plan.qardhAmount) || 0)
              : principal
      return [
        {
          id: app.id,
          label: getVkbMutasiLabel(app.applicantName, app.product),
          name: app.applicantName,
          cost,
          total,
        },
      ]
    })
    const known = new Set(
      fromApp.filter((item) => item.cost > 0).map((item) => item.label.toLowerCase()),
    )
    return [
      ...fromApp,
      ...other.sheetContracts
        .filter((row) => !known.has(row.label.toLowerCase()))
        .map((row) => ({
          ...row,
          id: `sheet:${row.label}`,
          name: row.label.replace(/^angsuran\s+/i, ''),
        })),
    ]
  }, [applications, studentAssetRows, other.sheetContracts])

  const studentAssetTotals = useMemo(
    () =>
      studentAssetRows.reduce(
        (acc, r) => ({
          txCount: acc.txCount + r.txCount,
          totalPaid: acc.totalPaid + r.totalPaid,
          totalObligation: acc.totalObligation + r.totalObligation,
          remaining: acc.remaining + r.remaining,
          principal: acc.principal + r.principal,
        }),
        { txCount: 0, totalPaid: 0, totalObligation: 0, remaining: 0, principal: 0 },
      ),
    [studentAssetRows],
  )

  const periodRows = useMemo(() => {
    const assetByDocId = new Map(studentAssetRows.map((s) => [s.id, s]))
    const assetByName = new Map(studentAssetRows.map((s) => [s.name.trim().toLowerCase(), s]))
    const findStudentAsset = (row: VkbLedgerRecord) => {
      if (row.applicationDocId) {
        const byId = assetByDocId.get(row.applicationDocId)
        if (byId) return byId
      }
      const paidByKey = row.paidBy.trim().toLowerCase()
      if (paidByKey && assetByName.has(paidByKey)) {
        return assetByName.get(paidByKey)!
      }
      const descName = row.description
        .replace(/^angsuran\s+/i, '')
        .trim()
        .toLowerCase()
      if (descName && assetByName.has(descName)) {
        return assetByName.get(descName)!
      }
      if (descName) {
        return (
          studentAssetRows.find((s) => {
            const sName = s.name.trim().toLowerCase()
            return sName.startsWith(descName) || descName.startsWith(sName)
          }) ?? null
        )
      }
      return null
    }

    const countsByDesc = new Map<string, number>()
    const installmentSorted = mainRows.filter(
      (r) => !r.voidedAt && r.category.toLowerCase() === 'angsuran',
    )
    const periodMatched: Array<
      VkbLedgerRecord & {
        sequenceCount: number
        progressPercent: number | null
        totalPaid: number | null
        remainingObligation: number | null
      }
    > = []
    for (const row of installmentSorted) {
      const key = row.description.trim().toLowerCase()
      const nextCount = (countsByDesc.get(key) ?? 0) + 1
      countsByDesc.set(key, nextCount)
      if ((!periodFrom || row.date >= periodFrom) && (!periodTo || row.date <= periodTo)) {
        const asset = findStudentAsset(row)
        const progressPercent =
          asset && asset.totalObligation > 0
            ? Math.min(100, Math.round((asset.totalPaid / asset.totalObligation) * 100))
            : null
        periodMatched.push({
          ...row,
          sequenceCount: nextCount,
          progressPercent,
          totalPaid: asset ? asset.totalPaid : null,
          remainingObligation: asset ? asset.remaining : null,
        })
      }
    }
    return periodMatched.reverse()
  }, [mainRows, periodFrom, periodTo, studentAssetRows])

  const periodTotal = useMemo(() => periodRows.reduce((sum, r) => sum + r.debit, 0), [periodRows])

  const handleExportCsv = () => {
    const csv = buildVkbCsv(ledgerWithBalances)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Keuangan-PT-VKB-${account === 'ALL' ? 'semua' : account}-${todayIso}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleSyncSheet = async () => {
    setError('')
    setNotice('')
    setSyncingSheet(true)
    try {
      const result = await syncVkbWithSheet()
      if (!result.ok) {
        setError(result.message)
        return
      }
      const copied = other.sample || other.ledger.length === 0 ? null : await mirrorVkbOtherSheets()
      if (copied && !copied.ok) setError(copied.message)
      setNotice(
        `Sinkronisasi GSheet selesai (${result.pulledRows} baris diperiksa, ${result.pushedRows} mutasi baru dikirim ke GSheet).`,
      )
      triggerRefresh()
    } catch {
      setError('Sinkronisasi GSheet gagal dijalankan.')
    } finally {
      setSyncingSheet(false)
    }
  }

  const handleAddSubmit = async () => {
    setError('')
    setNotice('')
    const amount = parseNominalInput(formAmountRaw)
    if (!formDescription.trim()) {
      setError('Uraian transaksi wajib diisi.')
      return
    }
    if (amount <= 0) {
      setError('Masukkan nominal transaksi minimal Rp1.')
      return
    }
    setSubmitting(true)
    try {
      const entry = {
        date: formDate,
        description: formDescription.trim(),
        category: formCategory,
        debit: formFlowType === 'DEBIT' ? amount : 0,
        credit: formFlowType === 'CREDIT' ? amount : 0,
        paidBy: formPaidBy.trim(),
        notes: formNotes.trim(),
      }
      const result = formIsMain
        ? await addVkbEntry(entry)
        : await addVkbAccountEntry({ ...entry, accountId: formAccount })
      if (!result.ok) {
        setError(result.message)
        return
      }
      setAddOpen(false)
      setFormDescription('')
      setFormAmountRaw('')
      setFormNotes('')
      setNotice('Mutasi keuangan PT VKB berhasil dicatat.')
      triggerRefresh()
    } catch {
      setError('Mutasi gagal disimpan. Silakan coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleVoidSubmit = async () => {
    if (!voidTarget) return
    setError('')
    setNotice('')
    if (!voidReason.trim()) {
      setError('Alasan pembatalan wajib diisi.')
      return
    }
    setVoiding(true)
    try {
      const reason = voidReason.trim()
      const result = voidTarget.transferGroupId
        ? await voidVkbAccountEntry({ transferGroupId: voidTarget.transferGroupId }, reason)
        : vkbAccountOf(voidTarget).id === VKB_MAIN_ACCOUNT.id
          ? await voidVkbEntry(voidTarget.id, reason)
          : await voidVkbAccountEntry({ id: voidTarget.id }, reason)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setVoidTarget(null)
      setVoidReason('')
      setNotice('Transaksi ditandai batal untuk jejak audit.')
      triggerRefresh()
    } catch {
      setError('Pembatalan transaksi belum berhasil.')
    } finally {
      setVoiding(false)
    }
  }

  const activeMutasiCount = useMemo(
    () => viewEntries.filter((r) => !r.voidedAt).length,
    [viewEntries],
  )

  const handleCategory = async (id: string, category: string) => {
    setError('')
    setNotice('')
    setSavingCategory(id)
    try {
      const result = await setVkbAccountCategory(id, category)
      if (!result.ok) setError(result.message)
      else triggerRefresh()
    } catch {
      setError('Kategori belum tersimpan. Silakan coba lagi.')
    } finally {
      setSavingCategory('')
    }
  }
  const closeDialog = () => setDialog(null)
  const finishDialog = (message: string) => {
    setDialog(null)
    setError('')
    setNotice(message)
    triggerRefresh()
  }

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Second Sidebar — attached flush right to the main sidebar */}
      <aside
        aria-label="Navigasi Keuangan PT VKB"
        className="w-full shrink-0 border-b border-slate-200/90 bg-slate-50/75 lg:sticky lg:top-0 lg:h-dvh lg:w-48 lg:self-start lg:border-b-0 lg:border-r"
      >
        <nav
          aria-label="Sub-menu Keuangan PT VKB"
          className="relative flex gap-1 overflow-x-auto p-2 lg:flex-col lg:gap-0 lg:overflow-x-visible lg:p-2.5"
        >
          <Glide
            active={activeTab}
            className="rounded-lg bg-white shadow-xs ring-1 ring-blue-200/80"
          />
          {(
            [
              ['mutasi', 'Mutasi', activeMutasiCount],
              ['asset', 'Asset & Rekap', null],
              ['neraca', 'Neraca & Laporan', null],
              ['tahunan', 'Laporan Tahunan', null],
              ['labarugi', 'Laba Rugi Kas', null],
              ['periode', 'Rekap Periode', null],
              ['arsip', 'Arsip 2024–2025', null],
            ] as const
          ).map(([id, label, count]) => {
            const active = activeTab === id
            return (
              <div className="shrink-0 lg:w-full lg:py-1" key={id}>
                <button
                  aria-current={active ? 'page' : undefined}
                  data-active={active || undefined}
                  className={`group relative flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-2.5 text-left transition ${
                    active
                      ? 'font-semibold text-[var(--primary)]'
                      : 'font-medium text-slate-600 hover:bg-white/80 hover:text-slate-900'
                  }`}
                  onClick={() => setActiveTab(id)}
                  type="button"
                >
                  <span className="truncate text-[11px] font-bold leading-snug">{label}</span>
                  {count !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums ${
                        active
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-200'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              </div>
            )
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="menu-content min-w-0 flex-1 space-y-4 p-4 sm:p-5">
        {other.sample && account !== VKB_MAIN_ACCOUNT.id && (
          <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
            Versi uji coba: isi rekening ··6562 di bawah hanya contoh, bukan data asli.
          </p>
        )}
        {(activeTab === 'mutasi' ||
          activeTab === 'asset' ||
          activeTab === 'labarugi' ||
          activeTab === 'tahunan') && (
          <AccountSwitch
            onChange={(next) => {
              setAccount(next)
              setCategoryFilter('ALL')
              setYearFilter('ALL')
              setVisibleMutasiLimit(250)
            }}
            value={account}
          />
        )}
        {/* Header Banner (hanya di tab Mutasi) */}
        {activeTab === 'mutasi' && (
          <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50/60 to-blue-50/30 p-4 shadow-xs sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-extrabold text-slate-900">Keuangan PT VKB</h1>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                    Live Firestore
                  </span>
                </div>
                <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-slate-500">
                  Buku besar mutasi kas, rekap aset &amp; kewajiban siswa, neraca PT VKB, dan rekap
                  periode. Pembayaran angsuran yang disetujui otomatis masuk ke buku mutasi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ProgressButton
                  className="btn-sm"
                  onClick={() => void handleSyncSheet()}
                  pending={syncingSheet}
                  pendingLabel="Menyinkronkan…"
                  type="button"
                  variant="outline"
                >
                  Sinkron GSheet
                </ProgressButton>
                <button
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  onClick={() => setDialog('transfer')}
                  type="button"
                >
                  Pindah Rekening
                </button>
                {!isMain && (
                  <button
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    onClick={() => setDialog('import')}
                    type="button"
                  >
                    Masukkan Mutasi Bank
                  </button>
                )}
                <button
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  onClick={handleExportCsv}
                  type="button"
                >
                  Unduh CSV
                </button>
                <button
                  className="rounded-xl bg-[var(--primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[var(--primary-hover)]"
                  onClick={() => {
                    setError('')
                    setNotice('')
                    setFormDate(todayIso)
                    const target = account === 'ALL' ? VKB_MAIN_ACCOUNT.id : account
                    setFormAccount(target)
                    setFormCategory(
                      target === VKB_MAIN_ACCOUNT.id ? 'Operation Cost' : VKB_OTHER_CATEGORIES[0],
                    )
                    setAddOpen(true)
                  }}
                  type="button"
                >
                  + Catat Mutasi
                </button>
              </div>
            </div>

            {/* 4 Summary Metrics */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                <span className="text-[10px] font-medium text-slate-500">
                  {account === 'ALL' ? 'Saldo semua rekening' : `Saldo ${viewAccountName}`}
                </span>
                <strong className="mt-0.5 block text-sm font-extrabold text-[var(--primary)]">
                  {money(endingBalance)}
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                <span className="text-[10px] font-medium text-slate-500">Total Debit (Masuk)</span>
                <strong className="mt-0.5 block text-sm font-extrabold text-emerald-700">
                  {money(totalDebit)}
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                <span className="text-[10px] font-medium text-slate-500">
                  Total Kredit (Keluar)
                </span>
                <strong className="mt-0.5 block text-sm font-extrabold text-rose-700">
                  {money(totalCredit)}
                </strong>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                <span className="text-[10px] font-medium text-slate-500">
                  Sisa Piutang Siswa Aktif
                </span>
                <strong className="mt-0.5 block text-sm font-extrabold text-slate-900">
                  {money(studentAssetTotals.remaining)}
                </strong>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'mutasi' && (
          <AccountBalances
            all={allEntries}
            bankBalances={other.bankBalances}
            onReconcile={(accountId) => setDialog({ reconcile: accountId })}
          />
        )}

        {error && !addOpen && !voidTarget && (
          <div>
            <FormAlert onClose={() => setError('')}>{error}</FormAlert>
          </div>
        )}
        {notice && (
          <div>
            <FormAlert onClose={() => setNotice('')} tone="success">
              {notice}
            </FormAlert>
          </div>
        )}

        {/* TAB 1: MUTASI */}
        {activeTab === 'mutasi' && (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-col gap-2.5 rounded-t-2xl border-b border-slate-100 bg-slate-50/70 px-4 py-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.35-4.35" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <input
                  aria-label="Cari transaksi mutasi"
                  className="min-h-10 w-full rounded-[13px] border border-[var(--line)] bg-white py-2 pl-9 pr-3 text-[13px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-500 transition hover:border-[var(--line-strong)] hover:bg-white focus:border-[var(--primary)] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[var(--primary)]/10"
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setVisibleMutasiLimit(250)
                  }}
                  placeholder="Cari uraian transaksi, pembayar, atau catatan..."
                  type="text"
                  value={search}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                <div className="w-full sm:w-44">
                  <FormSelect
                    onChange={(val) => {
                      setCategoryFilter(val)
                      setVisibleMutasiLimit(250)
                    }}
                    options={[
                      { value: 'ALL', label: 'Semua Kategori' },
                      ...(isMain || account === 'ALL'
                        ? VKB_ALL_CATEGORIES
                        : VKB_OTHER_CATEGORIES
                      ).map((cat) => ({ value: cat, label: cat })),
                    ]}
                    placeholder="Semua Kategori"
                    value={categoryFilter}
                  />
                </div>
                <div className="w-[calc(50%-0.25rem)] sm:w-44">
                  <BirthDatePicker
                    label="dari tanggal"
                    mode="past"
                    onChange={(val) => {
                      setDateFrom(val)
                      setVisibleMutasiLimit(250)
                    }}
                    placeholder="Dari tanggal"
                    value={dateFrom}
                    valueFormat="iso"
                  />
                </div>
                <div className="w-[calc(50%-0.25rem)] sm:w-44">
                  <BirthDatePicker
                    label="sampai tanggal"
                    mode="past"
                    onChange={(val) => {
                      setDateTo(val)
                      setVisibleMutasiLimit(250)
                    }}
                    placeholder="Sampai tanggal"
                    value={dateTo}
                    valueFormat="iso"
                  />
                </div>
                <div className="w-full sm:w-36">
                  <FormSelect
                    onChange={(val) => {
                      setYearFilter(val)
                      setVisibleMutasiLimit(250)
                    }}
                    options={[
                      { value: 'ALL', label: 'Semua Tahun' },
                      ...availableYears.map((y) => ({ value: y, label: `Tahun ${y}` })),
                    ]}
                    placeholder="Semua Tahun"
                    value={yearFilter}
                  />
                </div>
                {(dateFrom || dateTo || yearFilter !== 'ALL') && (
                  <button
                    aria-label="Reset tanggal dan tahun"
                    className="grid size-10 shrink-0 place-items-center rounded-[13px] border border-[var(--line)] bg-white text-slate-500 transition hover:border-[var(--line-strong)] hover:bg-white hover:text-slate-800"
                    onClick={() => {
                      setDateFrom('')
                      setDateTo('')
                      setYearFilter('ALL')
                      setVisibleMutasiLimit(250)
                    }}
                    title="Reset filter tanggal & tahun"
                    type="button"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {filteredMutasiRows.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-slate-500">
                {viewEntries.length === 0
                  ? 'Belum ada mutasi di rekening ini. Catat mutasi baru atau masukkan mutasi bank.'
                  : 'Tidak ada mutasi yang cocok dengan filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-b-2xl">
                <table className="w-full min-w-[820px] border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="whitespace-nowrap px-3 py-1.5">Tanggal</th>
                      <th className="px-3 py-1.5">Uraian Transaksi</th>
                      <th className="whitespace-nowrap px-3 py-1.5">Kategori</th>
                      <th className="whitespace-nowrap px-3 py-1.5 text-right">Debit</th>
                      <th className="whitespace-nowrap px-3 py-1.5 text-right">Kredit</th>
                      <th className="whitespace-nowrap px-3 py-1.5 text-right">Saldo</th>
                      <th className="whitespace-nowrap px-2 py-1.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleMutasiRows.map((row) => (
                      <tr
                        className={`align-middle leading-tight hover:bg-slate-50/80 ${row.voidedAt ? 'bg-rose-50/30 opacity-60 line-through' : ''}`}
                        key={row.id}
                      >
                        <td className="whitespace-nowrap px-3 py-1 text-[11px] text-slate-600">
                          {formatDateShort(row.date)}
                        </td>
                        <td className="px-3 py-1">
                          {account === 'ALL' && (
                            <span className="mr-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--primary)]">
                              ··{vkbAccountOf(row).last4}
                            </span>
                          )}
                          <span className="font-semibold text-slate-900">{row.description}</span>
                          {(row.paidBy || row.notes) && (
                            <span className="ml-1.5 text-[10px] text-[var(--muted)]">
                              · {[row.paidBy, row.notes].filter(Boolean).join(' · ')}
                            </span>
                          )}
                          {row.voidReason && (
                            <span className="ml-1.5 text-[10px] font-medium text-rose-700 no-underline">
                              (Batal: {row.voidReason})
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1">
                          {vkbAccountOf(row).id === VKB_MAIN_ACCOUNT.id || row.transferGroupId ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              {row.category}
                            </span>
                          ) : (
                            <CategoryPicker
                              disabled={savingCategory !== ''}
                              label={`Kategori ${row.description}`}
                              onChange={(category) => void handleCategory(row.id, category)}
                              value={row.category}
                            />
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-semibold tabular-nums text-emerald-700">
                          {row.debit > 0 ? money(row.debit) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-semibold tabular-nums text-rose-700">
                          {row.credit > 0 ? money(row.credit) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-bold tabular-nums text-slate-900">
                          {money(row.runningBalance)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1 text-center">
                          {!row.voidedAt && (
                            <button
                              aria-label={`Batalkan ${row.description}`}
                              className="inline-grid size-6 place-items-center rounded-md text-[var(--muted)] transition hover:bg-rose-50 hover:text-rose-600"
                              onClick={() => {
                                setVoidTarget(row)
                                setVoidReason('')
                                setError('')
                              }}
                              title="Batalkan baris mutasi"
                              type="button"
                            >
                              <TrashIcon />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(filteredMutasiRows.length > visibleMutasiLimit || visibleMutasiLimit > 250) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <span>
                      Menampilkan <strong>{visibleMutasiRows.length}</strong> dari{' '}
                      <strong>{filteredMutasiRows.length}</strong> transaksi
                    </span>
                    <div className="flex items-center gap-2">
                      {filteredMutasiRows.length > visibleMutasiLimit && (
                        <>
                          <button
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:bg-slate-100"
                            onClick={() => setVisibleMutasiLimit((prev) => prev + 250)}
                            type="button"
                          >
                            Muat 250 lagi
                          </button>
                          <button
                            className="rounded-lg bg-[var(--primary)] px-2.5 py-1 font-semibold text-white transition hover:bg-[var(--primary-hover)]"
                            onClick={() => setVisibleMutasiLimit(filteredMutasiRows.length)}
                            type="button"
                          >
                            Tampilkan Semua ({filteredMutasiRows.length})
                          </button>
                        </>
                      )}
                      {visibleMutasiLimit > 250 && (
                        <button
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 transition hover:bg-slate-100"
                          onClick={() => setVisibleMutasiLimit(250)}
                          type="button"
                        >
                          Ringkas ke 250
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: ASSET & REKAP */}
        {activeTab === 'asset' && (
          <div className="space-y-5">
            {/* Rekap per Kategori */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <header className="border-b border-slate-100 px-4 py-2.5">
                <h2 className="text-xs font-bold text-slate-900">Rekap Kategori Mutasi</h2>
              </header>
              <div className="overflow-x-auto rounded-b-2xl">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-1.5">Kategori</th>
                      <th className="px-3 py-1.5 text-right">Jumlah Transaksi</th>
                      <th className="px-3 py-1.5 text-right">Total Masuk (Debit)</th>
                      <th className="px-3 py-1.5 text-right">Total Keluar (Kredit)</th>
                      <th className="px-3 py-1.5 text-right">Netto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categorySummaries.map((cat) => (
                      <tr className="hover:bg-slate-50/70" key={cat.category}>
                        <td className="px-3 py-1 font-semibold text-slate-900">{cat.category}</td>
                        <td className="px-3 py-1 text-right text-slate-600">{cat.count}x</td>
                        <td className="px-3 py-1 text-right font-semibold tabular-nums text-emerald-700">
                          {money(cat.totalDebit)}
                        </td>
                        <td className="px-3 py-1 text-right font-semibold tabular-nums text-rose-700">
                          {money(cat.totalCredit)}
                        </td>
                        <td className="px-3 py-1 text-right font-bold tabular-nums text-slate-900">
                          {money(cat.net)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {(isMain || account === 'ALL') && (
              <>
                {/* Rekap Investor */}
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <header className="border-b border-slate-100 px-4 py-2.5">
                    <h2 className="text-xs font-bold text-slate-900">
                      Rekap Modal Investor (dari Mutasi)
                    </h2>
                  </header>
                  <div className="overflow-x-auto rounded-b-2xl">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="px-3 py-1.5">Investor</th>
                          <th className="px-3 py-1.5 text-right">Transaksi</th>
                          <th className="px-3 py-1.5 text-right">Modal Masuk</th>
                          <th className="px-3 py-1.5 text-right">Penarikan</th>
                          <th className="px-3 py-1.5 text-right">Sisa Modal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {investorSummaries.map((inv) => (
                          <tr className="hover:bg-slate-50/70" key={inv.key}>
                            <td className="px-3 py-1 font-semibold text-slate-900">{inv.name}</td>
                            <td className="px-3 py-1 text-right text-slate-600">{inv.count}x</td>
                            <td className="px-3 py-1 text-right font-semibold tabular-nums text-emerald-700">
                              {money(inv.totalIn)}
                            </td>
                            <td className="px-3 py-1 text-right font-semibold tabular-nums text-rose-700">
                              {money(inv.totalOut)}
                            </td>
                            <td className="px-3 py-1 text-right font-bold tabular-nums text-slate-900">
                              {money(inv.netBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Rekap Pembiayaan Siswa Live */}
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
                    <h2 className="text-xs font-bold text-slate-900">
                      Rekap Kewajiban &amp; Pembayaran Siswa (Live)
                    </h2>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {studentAssetRows.length} kontrak
                    </span>
                  </header>
                  <div className="overflow-x-auto rounded-b-2xl">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="px-3 py-1.5">Siswa</th>
                          <th className="px-3 py-1.5 text-right">Bayar</th>
                          <th className="px-3 py-1.5 text-right">Total Dibayarkan</th>
                          <th className="px-3 py-1.5 text-right">Total Kewajiban</th>
                          <th className="px-3 py-1.5 text-right">Sisa Kewajiban</th>
                          <th className="px-3 py-1.5 text-right">Plafon Program</th>
                          <th className="px-3 py-1.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentAssetRows.map((row) => (
                          <tr className="hover:bg-slate-50/70" key={row.id}>
                            <td className="px-3 py-1">
                              <span className="font-semibold text-slate-900">{row.name}</span>
                              <span className="ml-1.5 text-[10px] text-[var(--muted)]">
                                {row.applicationId}
                              </span>
                            </td>
                            <td className="px-3 py-1 text-right text-slate-600">{row.txCount}x</td>
                            <td className="px-3 py-1 text-right font-semibold tabular-nums text-emerald-700">
                              {money(row.totalPaid)}
                            </td>
                            <td className="px-3 py-1 text-right tabular-nums text-slate-700">
                              {money(row.totalObligation)}
                            </td>
                            <td className="px-3 py-1 text-right font-bold tabular-nums text-slate-900">
                              {money(row.remaining)}
                            </td>
                            <td className="px-3 py-1 text-right tabular-nums text-slate-600">
                              {money(row.principal)}
                            </td>
                            <td className="px-3 py-1 text-right">
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                  row.status === 'Lunas'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-blue-50 text-[var(--primary)]'
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {/* TAB 3: NERACA & LAPORAN */}
        {activeTab === 'neraca' && (
          <section
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            data-print-area
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Neraca PT VKB {neracaYear === 'ALL' ? '(2024 – 2026)' : `(${neracaYear})`}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Saldo bank 2026 mengikuti saldo akhir buku: ··1566 {money(mainBalance)}
                  {other.ledger.length > 0 && <>, ··6562 {moneySigned(otherBalance)}</>}.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-40 shrink-0">
                  <FormSelect
                    onChange={(val) => setNeracaYear(val as 'ALL' | '2026' | '2025' | '2024')}
                    options={[
                      { value: 'ALL', label: 'Semua Tahun' },
                      { value: '2026', label: 'Tahun 2026' },
                      { value: '2025', label: 'Tahun 2025' },
                      { value: '2024', label: 'Tahun 2024' },
                    ]}
                    placeholder="Semua Tahun"
                    value={neracaYear}
                  />
                </div>
                <button
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => window.print()}
                  type="button"
                >
                  Cetak Laporan
                </button>
              </div>
            </header>
            {!neracaSnapshot || neracaSnapshot.rows.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-slate-500">
                Snapshot Neraca belum tersedia. Jalankan skrip migrasi untuk memuat arsip 2024–2025.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-b-2xl">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-1.5">Aktiva</th>
                      {(neracaYear === 'ALL' || neracaYear === '2026') && (
                        <th className="px-3 py-1.5 text-right">2026</th>
                      )}
                      {(neracaYear === 'ALL' || neracaYear === '2025') && (
                        <th className="px-3 py-1.5 text-right">2025</th>
                      )}
                      {(neracaYear === 'ALL' || neracaYear === '2024') && (
                        <th className="px-3 py-1.5 text-right">2024</th>
                      )}
                      <th className="px-3 py-1.5">Pasiva</th>
                      {(neracaYear === 'ALL' || neracaYear === '2026') && (
                        <th className="px-3 py-1.5 text-right">2026</th>
                      )}
                      {(neracaYear === 'ALL' || neracaYear === '2025') && (
                        <th className="px-3 py-1.5 text-right">2025</th>
                      )}
                      {(neracaYear === 'ALL' || neracaYear === '2024') && (
                        <th className="px-3 py-1.5 text-right">2024</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const briSnapshotRow = neracaSnapshot.rows.find((row) =>
                        row.aktivaLabel.toLowerCase().includes('britama'),
                      )
                      const briBase = briSnapshotRow?.aktiva2026 ?? null
                      const cashDelta =
                        briBase !== null && mainBalance > 0 ? mainBalance - briBase : 0
                      const cashSubtotalLabels = new Set([
                        'total bank',
                        'total kas dan bank',
                        'total aset lancar',
                        'total aktiva',
                      ])
                      const hasOther = other.ledger.length > 0
                      const passiveTotal =
                        /^(total|jumlah) (pasiva|(kewajiban|liabilitas|hutang|utang).*(ekuitas|modal))/
                      const rows = neracaSnapshot.rows.flatMap((row) =>
                        row === briSnapshotRow && hasOther
                          ? [
                              row,
                              {
                                ...row,
                                aktivaLabel: 'Bank BRI ··6562 (proyek lain & titipan)',
                                aktiva2026: otherBalance,
                                aktiva2025: null,
                                aktiva2024: null,
                                pasivaLabel: 'Dana proyek lain & titipan (··6562)',
                                pasiva2026: otherBalance,
                                pasiva2025: null,
                                pasiva2024: null,
                              },
                            ]
                          : [row],
                      )
                      const addOther = briSnapshotRow && hasOther ? otherBalance : 0
                      return rows.map((r, idx) => {
                        const labelLower = r.aktivaLabel.trim().toLowerCase()
                        const isBriRow = r === briSnapshotRow
                        const isCashSubtotal = cashSubtotalLabels.has(labelLower)
                        const aktiva2026 =
                          isBriRow && mainBalance > 0
                            ? mainBalance
                            : isCashSubtotal && r.aktiva2026 !== null
                              ? r.aktiva2026 + cashDelta + addOther
                              : r.aktiva2026
                        const pasiva2026 =
                          r.pasiva2026 !== null &&
                          passiveTotal.test(r.pasivaLabel.trim().toLowerCase())
                            ? r.pasiva2026 + addOther
                            : r.pasiva2026
                        return (
                          <tr className="hover:bg-slate-50/70" key={idx}>
                            <td className="px-3 py-1 font-medium text-slate-900">
                              {r.aktivaLabel || '—'}
                            </td>
                            {(neracaYear === 'ALL' || neracaYear === '2026') && (
                              <td className="px-3 py-1 text-right font-semibold tabular-nums text-slate-900">
                                {aktiva2026 !== null ? money(aktiva2026) : '—'}
                              </td>
                            )}
                            {(neracaYear === 'ALL' || neracaYear === '2025') && (
                              <td className="px-3 py-1 text-right tabular-nums text-slate-600">
                                {r.aktiva2025 !== null ? money(r.aktiva2025) : '—'}
                              </td>
                            )}
                            {(neracaYear === 'ALL' || neracaYear === '2024') && (
                              <td className="px-3 py-1 text-right tabular-nums text-slate-600">
                                {r.aktiva2024 !== null ? money(r.aktiva2024) : '—'}
                              </td>
                            )}
                            <td className="px-3 py-1 font-medium text-slate-900">
                              {r.pasivaLabel || '—'}
                            </td>
                            {(neracaYear === 'ALL' || neracaYear === '2026') && (
                              <td className="px-3 py-1 text-right font-semibold tabular-nums text-slate-900">
                                {pasiva2026 !== null ? money(pasiva2026) : '—'}
                              </td>
                            )}
                            {(neracaYear === 'ALL' || neracaYear === '2025') && (
                              <td className="px-3 py-1 text-right tabular-nums text-slate-600">
                                {r.pasiva2025 !== null ? money(r.pasiva2025) : '—'}
                              </td>
                            )}
                            {(neracaYear === 'ALL' || neracaYear === '2024') && (
                              <td className="px-3 py-1 text-right tabular-nums text-slate-600">
                                {r.pasiva2024 !== null ? money(r.pasiva2024) : '—'}
                              </td>
                            )}
                          </tr>
                        )
                      })
                    })()}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'tahunan' && (
          <AnnualReportPanel
            accountName={viewAccountName}
            accounts={accountChecks}
            contracts={annualContracts}
            entries={viewEntries}
            todayIso={todayIso}
            wholeCompany={account === 'ALL'}
          />
        )}

        {/* TAB 4: LABA RUGI TAHUNAN */}
        {activeTab === 'labarugi' && (
          <section className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Laba Rugi Kas {labaRugiYear === 'ALL' ? '(Semua Tahun)' : `(${labaRugiYear})`} ·{' '}
                    {viewAccountName}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {labaRugiYear === 'ALL'
                      ? 'Akumulasi seluruh periode transaksi aktif'
                      : `Periode 1 Januari ${labaRugiYear} – 31 Desember ${labaRugiYear}`}{' '}
                    · {incomeStatement.txCount} transaksi mutasi. Di sini seluruh angsuran dihitung
                    pendapatan dan pencairan dihitung beban. Untuk laba sebenarnya, lihat Laporan
                    Tahunan.
                    {incomeStatement.belumDikategorikan > 0 && (
                      <strong className="text-amber-700">
                        {' '}
                        · {incomeStatement.belumDikategorikan} belum dikategorikan, belum dihitung
                      </strong>
                    )}
                  </p>
                </div>
                <div className="w-40 shrink-0">
                  <FormSelect
                    onChange={setLabaRugiYear}
                    options={[
                      ...availableYears.map((y) => ({ value: y, label: `Tahun ${y}` })),
                      { value: 'ALL', label: 'Semua Tahun' },
                    ]}
                    placeholder="Pilih Tahun"
                    value={labaRugiYear}
                  />
                </div>
              </header>

              {/* 3 Ringkasan Laba Rugi */}
              <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/40 p-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                  <span className="text-[10px] font-medium text-slate-500">
                    Total Pendapatan (Usaha + Lain-lain)
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-emerald-700">
                    {money(incomeStatement.totalPendapatan + incomeStatement.totalPendapatanLain)}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                  <span className="text-[10px] font-medium text-slate-500">
                    Total Beban (Pokok + Operasional + Lain-lain)
                  </span>
                  <strong className="mt-0.5 block text-sm font-extrabold tabular-nums text-rose-700">
                    {money(
                      incomeStatement.totalBebanPokok +
                        incomeStatement.totalBebanOperasional +
                        incomeStatement.totalBebanLain,
                    )}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                  <span className="text-[10px] font-medium text-slate-500">
                    Laba / (Rugi) Bersih Periode Ini
                  </span>
                  <strong
                    className={`mt-0.5 block text-sm font-extrabold tabular-nums ${
                      incomeStatement.labaBersih >= 0 ? 'text-[var(--primary)]' : 'text-rose-700'
                    }`}
                  >
                    {moneySigned(incomeStatement.labaBersih)}
                  </strong>
                </div>
              </div>

              {/* Tabel Rincian Akun Laba Rugi */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2">Akun / Komponen Laba Rugi</th>
                      <th className="px-4 py-2">Kategori Mutasi</th>
                      <th className="px-4 py-2 text-right">
                        Nilai ({labaRugiYear === 'ALL' ? 'Semua' : labaRugiYear})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-slate-50/70">
                      <td className="px-4 py-1.5 font-bold text-slate-800" colSpan={3}>
                        Pendapatan
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">
                        Penerimaan Angsuran Pembiayaan
                      </td>
                      <td className="px-4 py-1.5 text-slate-500">Angsuran (Debit)</td>
                      <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-emerald-700">
                        {money(incomeStatement.angsuran)}
                      </td>
                    </tr>
                    {incomeStatement.pendapatanProyek > 0 && (
                      <tr className="hover:bg-slate-50/60">
                        <td className="px-4 py-1.5 pl-7 text-slate-700">Pendapatan Proyek Lain</td>
                        <td className="px-4 py-1.5 text-slate-500">Pendapatan Proyek (Debit)</td>
                        <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-emerald-700">
                          {money(incomeStatement.pendapatanProyek)}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-emerald-50/40 font-bold">
                      <td className="px-4 py-1.5 text-slate-900" colSpan={2}>
                        Total Pendapatan
                      </td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-emerald-700">
                        {money(incomeStatement.totalPendapatan)}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/70">
                      <td className="px-4 py-1.5 font-bold text-slate-800" colSpan={3}>
                        Beban Pokok Pendapatan
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">
                        Penyaluran / Pencairan Pembiayaan Siswa
                      </td>
                      <td className="px-4 py-1.5 text-slate-500">Pencairan (Kredit)</td>
                      <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.pencairan)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100/70 font-bold">
                      <td className="px-4 py-1.5 text-slate-900" colSpan={2}>
                        Laba Kotor (Arus Pembiayaan)
                      </td>
                      <td
                        className={`px-4 py-1.5 text-right tabular-nums ${
                          incomeStatement.labaKotor >= 0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {moneySigned(incomeStatement.labaKotor)}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/70">
                      <td className="px-4 py-1.5 font-bold text-slate-800" colSpan={3}>
                        Beban Operasional
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">Biaya Operasional</td>
                      <td className="px-4 py-1.5 text-slate-500">Operation Cost</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.operationCost)}
                      </td>
                    </tr>
                    {incomeStatement.pembayaranKaryawan > 0 && (
                      <tr className="hover:bg-slate-50/60">
                        <td className="px-4 py-1.5 pl-7 text-slate-700">Pembayaran Karyawan</td>
                        <td className="px-4 py-1.5 text-slate-500">Pembayaran Karyawan</td>
                        <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                          {moneyParen(incomeStatement.pembayaranKaryawan)}
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">Bagi Hasil Investasi</td>
                      <td className="px-4 py-1.5 text-slate-500">Bagi Hasil Investasi</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.bagiHasilInvestasi)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">Biaya Marketing</td>
                      <td className="px-4 py-1.5 text-slate-500">Marketing</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.marketing)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">Biaya Transfer Bank</td>
                      <td className="px-4 py-1.5 text-slate-500">Biaya Transfer</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.biayaTransfer)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">Pajak (Tax)</td>
                      <td className="px-4 py-1.5 text-slate-500">Tax</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.tax)}
                      </td>
                    </tr>
                    {incomeStatement.bebanLainOperasional > 0 && (
                      <tr className="hover:bg-slate-50/60">
                        <td className="px-4 py-1.5 pl-7 text-slate-700">Beban Lainnya</td>
                        <td className="px-4 py-1.5 text-slate-500">Lainnya (Kredit)</td>
                        <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                          {moneyParen(incomeStatement.bebanLainOperasional)}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-rose-50/40 font-bold">
                      <td className="px-4 py-1.5 text-slate-900" colSpan={2}>
                        Total Beban Operasional
                      </td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.totalBebanOperasional)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100/70 font-bold">
                      <td className="px-4 py-1.5 text-slate-900" colSpan={2}>
                        Laba Operasional
                      </td>
                      <td
                        className={`px-4 py-1.5 text-right tabular-nums ${
                          incomeStatement.labaOperasional >= 0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {moneySigned(incomeStatement.labaOperasional)}
                      </td>
                    </tr>

                    <tr className="bg-slate-50/70">
                      <td className="px-4 py-1.5 font-bold text-slate-800" colSpan={3}>
                        Pendapatan &amp; Beban Lain-lain
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">
                        Bunga / Jasa Giro Rekening
                      </td>
                      <td className="px-4 py-1.5 text-slate-500">Interest on Account</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-emerald-700">
                        {money(incomeStatement.interestOnAccount)}
                      </td>
                    </tr>
                    {incomeStatement.pendapatanLainnya > 0 && (
                      <tr className="hover:bg-slate-50/60">
                        <td className="px-4 py-1.5 pl-7 text-slate-700">Pendapatan Lainnya</td>
                        <td className="px-4 py-1.5 text-slate-500">Lainnya (Debit)</td>
                        <td className="px-4 py-1.5 text-right tabular-nums text-emerald-700">
                          {money(incomeStatement.pendapatanLainnya)}
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-slate-50/60">
                      <td className="px-4 py-1.5 pl-7 text-slate-700">
                        Bagi Hasil / Cashback Siswa
                      </td>
                      <td className="px-4 py-1.5 text-slate-500">Bagi Hasil Siswa</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-rose-700">
                        {moneyParen(incomeStatement.bagiHasilSiswa)}
                      </td>
                    </tr>

                    <tr className="border-t-2 border-slate-300 bg-blue-50/60 font-extrabold">
                      <td className="px-4 py-2 text-xs text-slate-900" colSpan={2}>
                        Laba / (Rugi) Komprehensif Periode Ini
                      </td>
                      <td
                        className={`px-4 py-2 text-right text-xs tabular-nums ${
                          incomeStatement.labaBersih >= 0
                            ? 'text-[var(--primary)]'
                            : 'text-rose-700'
                        }`}
                      >
                        {moneySigned(incomeStatement.labaBersih)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Rekonsiliasi Arus Pendanaan (Ekuitas / Investor) */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-5 py-3 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  <span>
                    Investasi Masuk:{' '}
                    <strong className="tabular-nums text-emerald-700">
                      {money(incomeStatement.investasiMasuk)}
                    </strong>
                  </span>
                  <span>
                    Penarikan Investasi:{' '}
                    <strong className="tabular-nums text-rose-700">
                      {moneyParen(incomeStatement.penarikanInvestasi)}
                    </strong>
                  </span>
                  <span>
                    Arus Pendanaan Bersih:{' '}
                    <strong className="tabular-nums text-slate-900">
                      {moneySigned(incomeStatement.arusPendanaanBersih)}
                    </strong>
                  </span>
                  {incomeStatement.arusNonLabaRugi !== 0 && (
                    <span>
                      Titipan, pindah rekening, saldo awal &amp; belum dikategorikan:{' '}
                      <strong className="tabular-nums text-slate-900">
                        {moneySigned(incomeStatement.arusNonLabaRugi)}
                      </strong>
                    </span>
                  )}
                </div>
                <span>
                  Perubahan Kas Bersih Periode:{' '}
                  <strong
                    className={`tabular-nums ${
                      incomeStatement.arusKasBersih >= 0 ? 'text-[var(--primary)]' : 'text-rose-700'
                    }`}
                  >
                    {moneySigned(incomeStatement.arusKasBersih)}
                  </strong>
                </span>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: REKAP PERIODE (Catatan Panut) */}
        {activeTab === 'periode' && (
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Rekap Angsuran Periode (Catatan Panut)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Total masuk periode terpilih:{' '}
                  <strong className="text-emerald-700">{money(periodTotal)}</strong> (
                  {periodRows.length} transaksi)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="min-w-[205px] shrink-0 whitespace-nowrap">
                  <BirthDatePicker
                    label="periode mulai"
                    mode="any"
                    onChange={setPeriodFrom}
                    value={periodFrom}
                    valueFormat="iso"
                  />
                </div>
                <span className="text-[var(--muted)]">s/d</span>
                <div className="min-w-[205px] shrink-0 whitespace-nowrap">
                  <BirthDatePicker
                    label="periode selesai"
                    mode="any"
                    onChange={setPeriodTo}
                    value={periodTo}
                    valueFormat="iso"
                  />
                </div>
              </div>
            </header>
            <AccountPeriodTable all={allEntries} from={periodFrom} to={periodTo} />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-1.5">No</th>
                    <th className="px-3 py-1.5">Transaksi</th>
                    <th className="px-3 py-1.5">Tanggal</th>
                    <th className="px-3 py-1.5 text-right">Nominal</th>
                    <th className="px-3 py-1.5 text-right">Proses</th>
                    <th className="px-3 py-1.5">Progres</th>
                    <th className="px-3 py-1.5 text-right">Total Terbayar</th>
                    <th className="px-3 py-1.5 text-right">Sisa Kewajiban</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodRows.length === 0 ? (
                    <tr>
                      <td className="px-3 py-6 text-center text-[var(--muted)]" colSpan={8}>
                        Tidak ada transaksi angsuran pada rentang tanggal ini.
                      </td>
                    </tr>
                  ) : (
                    periodRows.map((row, idx) => (
                      <tr className="hover:bg-slate-50/70" key={row.id}>
                        <td className="px-3 py-1 text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-1 font-semibold text-slate-900">
                          {row.description}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-slate-600">
                          {formatDateShort(row.date)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-bold tabular-nums text-emerald-700">
                          {money(row.debit)}
                        </td>
                        <td className="px-3 py-1 text-right font-semibold text-[var(--primary)]">
                          {row.sequenceCount}x
                        </td>
                        <td className="px-3 py-1">
                          {row.progressPercent !== null ? (
                            <div className="flex items-center gap-1.5">
                              <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600"
                                  style={{ width: `${row.progressPercent}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold tabular-nums text-slate-600">
                                {row.progressPercent}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-[var(--muted)]">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-bold tabular-nums text-emerald-700">
                          {row.totalPaid !== null ? money(row.totalPaid) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1 text-right font-bold tabular-nums text-rose-700">
                          {row.remainingObligation !== null ? money(row.remainingObligation) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 5: ARSIP 2024–2025 */}
        {activeTab === 'arsip' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Arsip Neraca Tahun Buku 2024 &amp; 2025
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Ringkasan historis dari snapshot tab 2024 &amp; 2025 tetap terjaga sebagai referensi
              read-only pada tabel Neraca PT VKB. File Google Sheet asli tetap dipertahankan sebagai
              arsip pembanding.
            </p>
          </section>
        )}

        {/* Modal: Catat Mutasi Baru */}
        {addOpen && (
          <div
            className="sheet fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !submitting) setAddOpen(false)
            }}
          >
            <section
              aria-label="Catat mutasi keuangan"
              aria-modal="true"
              className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
              role="dialog"
            >
              <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-extrabold text-slate-900">Catat Mutasi PT VKB</h2>
                <button
                  className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
                  disabled={submitting}
                  onClick={() => setAddOpen(false)}
                  type="button"
                >
                  ×
                </button>
              </header>
              <div className="space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
                <div>
                  <span className="mb-1 block font-bold text-slate-800">Rekening</span>
                  <FormSelect
                    label="Rekening"
                    onChange={(value) => {
                      setFormAccount(value)
                      setFormCategory(
                        value === VKB_MAIN_ACCOUNT.id ? 'Operation Cost' : VKB_OTHER_CATEGORIES[0],
                      )
                    }}
                    options={VKB_ACCOUNTS.map((item) => ({
                      value: item.id,
                      label: `${item.name} (${item.purpose})`,
                    }))}
                    value={formAccount}
                  />
                </div>
                <div>
                  <span className="mb-1 block font-bold text-slate-800">Tanggal Transaksi</span>
                  <BirthDatePicker
                    disabled={submitting}
                    label="tanggal transaksi"
                    mode="past"
                    onChange={setFormDate}
                    value={formDate}
                    valueFormat="iso"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    className={`h-9 rounded-xl border text-xs font-bold ${
                      formFlowType === 'CREDIT'
                        ? 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                    onClick={() => setFormFlowType('CREDIT')}
                    type="button"
                  >
                    Kredit (Keluar)
                  </button>
                  <button
                    className={`h-9 rounded-xl border text-xs font-bold ${
                      formFlowType === 'DEBIT'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                    onClick={() => setFormFlowType('DEBIT')}
                    type="button"
                  >
                    Debit (Masuk)
                  </button>
                </div>
                <div>
                  <span className="mb-1 block font-bold text-slate-800">Kategori</span>
                  <FormSelect
                    onChange={setFormCategory}
                    options={(formIsMain ? VKB_CATEGORIES : VKB_OTHER_CATEGORIES).map((cat) => ({
                      value: cat,
                      label: cat,
                    }))}
                    placeholder="Pilih kategori"
                    value={formCategory}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-800" htmlFor="vkb-desc">
                    Uraian Transaksi
                  </label>
                  <input
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900"
                    id="vkb-desc"
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Contoh: Gaji Operasional, Investasi, dsb."
                    type="text"
                    value={formDescription}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-800" htmlFor="vkb-amount">
                    Nominal (Rp)
                  </label>
                  <input
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-900"
                    id="vkb-amount"
                    inputMode="numeric"
                    onChange={(e) => setFormAmountRaw(formatNominalInput(e.target.value))}
                    placeholder="0"
                    type="text"
                    value={formAmountRaw}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-bold text-slate-800" htmlFor="vkb-paidby">
                      Dibayar Oleh
                    </label>
                    <input
                      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900"
                      id="vkb-paidby"
                      onChange={(e) => setFormPaidBy(e.target.value)}
                      type="text"
                      value={formPaidBy}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-800" htmlFor="vkb-notes">
                      Catatan
                    </label>
                    <input
                      className="h-9 w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-900"
                      id="vkb-notes"
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Opsional"
                      type="text"
                      value={formNotes}
                    />
                  </div>
                </div>
                {error && <FormAlert>{error}</FormAlert>}
              </div>
              <footer className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
                <button
                  className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600"
                  disabled={submitting}
                  onClick={() => setAddOpen(false)}
                  type="button"
                >
                  Batal
                </button>
                <ProgressButton
                  className="btn-sm"
                  onClick={() => void handleAddSubmit()}
                  pending={submitting}
                  pendingLabel="Menyimpan…"
                  type="button"
                >
                  Simpan Mutasi
                </ProgressButton>
              </footer>
            </section>
          </div>
        )}

        {dialog === 'transfer' && (
          <TransferDialog onClose={closeDialog} onDone={finishDialog} todayIso={todayIso} />
        )}
        {dialog === 'import' && (
          <ImportDialog ledger={other.ledger} onClose={closeDialog} onDone={finishDialog} />
        )}
        {dialog && typeof dialog === 'object' && (
          <ReconcileDialog
            accountId={dialog.reconcile}
            all={allEntries}
            onClose={closeDialog}
            onDone={finishDialog}
            todayIso={todayIso}
          />
        )}

        {/* Modal: Batalkan Transaksi */}
        {voidTarget && (
          <ConfirmDialog
            cancelLabel="Tutup"
            confirmLabel="Tandai Batal"
            disabledReason={!voidReason.trim() && 'Tulis alasannya dulu.'}
            error={error}
            onCancel={() => {
              setVoidTarget(null)
              setError('')
            }}
            onConfirm={() => void handleVoidSubmit()}
            pending={voiding}
            pendingLabel="Memproses…"
            subtitle={voidTarget.description}
            title="Batalkan baris mutasi?"
          >
            <p>
              Baris ditandai batal dan tidak lagi dihitung dalam saldo. Catatannya tetap tersimpan
              untuk jejak audit.
              {voidTarget.transferGroupId && ' Pemindahan ini dibatalkan di kedua rekening.'}
            </p>
            <div className="pt-1">
              <label
                className="mb-1.5 block font-semibold text-[var(--ink)]"
                htmlFor="vkb-void-reason"
              >
                Alasan pembatalan
              </label>
              <textarea
                className="w-full rounded-xl border border-[var(--line-strong)] bg-white px-3 py-2 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                id="vkb-void-reason"
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah input nominal atau duplikat."
                rows={2}
                value={voidReason}
              />
            </div>
          </ConfirmDialog>
        )}
      </div>
    </div>
  )
}
