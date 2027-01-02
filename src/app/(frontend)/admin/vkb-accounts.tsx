'use client'

import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { parseBankStatement, suggestBankCategory } from '@/lib/bank-statement'
import {
  VKB_ACCOUNTS,
  VKB_HELD_CATEGORY,
  VKB_MAIN_ACCOUNT,
  VKB_OPENING_CATEGORY,
  VKB_OTHER_ACCOUNTS,
  VKB_OTHER_CATEGORIES,
  VKB_TRANSFER_CATEGORY,
  VKB_UNSORTED_CATEGORY,
  type VkbBankBalance,
  type VkbLedgerRecord,
  computeVkbAccountPeriod,
  computeVkbBalance,
  computeVkbCategoryNet,
  vkbAccountOf,
} from '@/lib/vkb-finance'
import { importVkbStatement, saveVkbBankBalance, transferVkbAccounts } from './vkb-account-actions'
import { BirthDatePicker } from '../_components/date-picker'
import { FormSelect } from '../_components/form-select'
import { FormAlert, ProgressButton } from '../_components/ui'

export type AccountView = 'ALL' | (typeof VKB_ACCOUNTS)[number]['id']

const money = (amount: number) => {
  const text = `Rp${Math.abs(Math.round(amount)).toLocaleString('id-ID')}`
  return Math.round(amount) < 0 ? `-${text}` : text
}
const digits = (raw: string) => Number.parseInt(raw.replace(/\D/g, ''), 10) || 0
const grouped = (raw: string) => (digits(raw) ? digits(raw).toLocaleString('id-ID') : '')
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

const INPUT =
  'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15'
const SECONDARY =
  'h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50'
const TH =
  'border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500'

export function AccountSwitch({
  value,
  onChange,
}: {
  value: AccountView
  onChange: (value: AccountView) => void
}) {
  const options = [
    { id: 'ALL' as const, name: 'Semua rekening', purpose: 'Gabungan' },
    ...VKB_ACCOUNTS,
  ]
  return (
    <div aria-label="Pilih rekening" className="flex gap-2 overflow-x-auto p-0.5" role="group">
      {options.map((option) => {
        const active = option.id === value
        return (
          <button
            aria-pressed={active}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition ${
              active
                ? 'border-[var(--primary)] bg-blue-50 text-[var(--primary)]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            key={option.id}
            onClick={() => onChange(option.id)}
            type="button"
          >
            <span className="block text-xs font-bold">{option.name}</span>
            <span className="block text-[10px] text-slate-500">{option.purpose}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Saldo buku tiap rekening, dibandingkan dengan saldo yang terakhir dilihat di bank. */
export function AccountBalances({
  all,
  bankBalances,
  onReconcile,
}: {
  all: VkbLedgerRecord[]
  bankBalances: Record<string, VkbBankBalance>
  onReconcile: (accountId: string) => void
}) {
  const held = computeVkbCategoryNet(all, VKB_HELD_CATEGORY)
  const unpaired = computeVkbCategoryNet(all, VKB_TRANSFER_CATEGORY)
  const unsorted = all.filter(
    (row) => !row.voidedAt && row.category === VKB_UNSORTED_CATEGORY,
  ).length
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto rounded-t-2xl">
        <table className="w-full min-w-[620px] border-collapse text-left text-[11px]">
          <caption className="sr-only">Saldo per rekening</caption>
          <thead>
            <tr className={TH}>
              <th className="px-4 py-2">Rekening</th>
              <th className="px-4 py-2 text-right">Saldo di buku</th>
              <th className="px-4 py-2 text-right">Saldo di bank</th>
              <th className="px-4 py-2 text-right">Selisih</th>
              <th className="px-4 py-2">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {VKB_ACCOUNTS.map((account) => {
              const rows = all.filter((row) => vkbAccountOf(row).id === account.id)
              const bank = bankBalances[account.id]
              // Bandingkan pada tanggal yang sama, bukan dengan mutasi sesudahnya.
              const gap = bank ? computeVkbBalance(rows, bank.date) - bank.balance : 0
              return (
                <tr key={account.id}>
                  <td className="px-4 py-2">
                    <span className="font-bold text-slate-900">{account.name}</span>
                    <span className="ml-1.5 text-slate-500">{account.purpose}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right font-bold tabular-nums text-slate-900">
                    {money(computeVkbBalance(rows))}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-slate-600">
                    {bank ? (
                      <>
                        {money(bank.balance)}
                        <span className="block text-[10px] text-slate-500">
                          per {shortDate(bank.date)}
                        </span>
                      </>
                    ) : (
                      'Belum diisi'
                    )}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-2 text-right font-bold tabular-nums ${
                      Math.abs(gap) < 1 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {!bank ? '—' : Math.abs(gap) < 1 ? 'Cocok' : money(gap)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      aria-label={`Cocokkan saldo bank ${account.name}`}
                      className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50"
                      onClick={() => onReconcile(account.id)}
                      type="button"
                    >
                      Cocokkan
                    </button>
                  </td>
                </tr>
              )
            })}
            <tr className="bg-slate-50 font-bold text-slate-900">
              <td className="px-4 py-2">Total semua rekening</td>
              <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">
                {money(computeVkbBalance(all))}
              </td>
              <td colSpan={3} />
            </tr>
          </tbody>
        </table>
      </div>
      {(Math.abs(held) >= 1 || Math.abs(unpaired) >= 1 || unsorted > 0) && (
        <ul className="space-y-1 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-600">
          {Math.abs(held) >= 1 && (
            <li>
              {held > 0 ? 'Titipan yang belum diteruskan: ' : 'Titipan yang terlanjur ditalangi: '}
              <strong className="text-slate-900">{money(Math.abs(held))}</strong>
            </li>
          )}
          {unsorted > 0 && (
            <li>
              <strong className="text-amber-700">{unsorted} transaksi belum dikategorikan</strong>,
              jadi belum masuk laba rugi.
            </li>
          )}
          {Math.abs(unpaired) >= 1 && (
            <li>
              <strong className="text-rose-700">
                Pindah antar rekening belum berpasangan: {money(unpaired)}
              </strong>
              . Satu sisinya belum tercatat atau kategorinya berbeda.
            </li>
          )}
        </ul>
      )}
    </section>
  )
}

export function AccountPeriodTable({
  all,
  from,
  to,
}: {
  all: VkbLedgerRecord[]
  from: string
  to: string
}) {
  const rows = [
    ...VKB_ACCOUNTS.map((account) => ({
      name: account.name,
      total: false,
      period: computeVkbAccountPeriod(
        all.filter((row) => vkbAccountOf(row).id === account.id),
        from,
        to,
      ),
    })),
    { name: 'Total', total: true, period: computeVkbAccountPeriod(all, from, to) },
  ]
  return (
    <div className="border-b border-slate-200">
      <h3 className="px-5 pb-2 pt-3.5 text-xs font-bold text-slate-900">
        Arus kas per rekening pada periode ini
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-[11px]">
          <thead>
            <tr className={`border-t ${TH}`}>
              <th className="px-3 py-1.5">Rekening</th>
              <th className="px-3 py-1.5 text-right">Saldo awal</th>
              <th className="px-3 py-1.5 text-right">Masuk</th>
              <th className="px-3 py-1.5 text-right">Keluar</th>
              <th className="px-3 py-1.5 text-right">Pindah rekening</th>
              <th className="px-3 py-1.5 text-right">Saldo akhir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ name, total, period }) => (
              <tr
                className={`whitespace-nowrap tabular-nums ${total ? 'bg-slate-50 font-bold' : ''}`}
                key={name}
              >
                <td className="px-3 py-1.5 font-semibold text-slate-900">{name}</td>
                <td className="px-3 py-1.5 text-right text-slate-700">{money(period.opening)}</td>
                <td className="px-3 py-1.5 text-right text-emerald-700">{money(period.moneyIn)}</td>
                <td className="px-3 py-1.5 text-right text-rose-700">{money(period.moneyOut)}</td>
                <td className="px-3 py-1.5 text-right text-slate-700">
                  {money(period.transferIn - period.transferOut)}
                </td>
                <td className="px-3 py-1.5 text-right font-bold text-slate-900">
                  {money(period.closing)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Modal({
  title,
  wide = false,
  busy,
  onClose,
  footer,
  children,
}: {
  title: string
  wide?: boolean
  busy: boolean
  onClose: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const box = useRef<HTMLElement>(null)
  const state = useRef({ busy, onClose })
  state.current = { busy, onClose }
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      // Kalender atau pilihan yang terbuka menutup dirinya sendiri lebih dulu.
      if (event.key === 'Escape' && !event.defaultPrevented && !state.current.busy) {
        state.current.onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [])
  return (
    <div
      className="sheet fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <section
        aria-label={title}
        aria-modal="true"
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl ${wide ? 'max-w-5xl' : 'max-w-lg'}`}
        ref={box}
        role="dialog"
        tabIndex={-1}
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-slate-900">{title}</h2>
          <button
            aria-label="Tutup"
            className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
            disabled={busy}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>
        <div className="space-y-3.5 overflow-y-auto px-5 py-4 text-xs text-slate-700">
          {children}
        </div>
        <footer className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          {footer}
        </footer>
      </section>
    </div>
  )
}

/** Menjalankan satu aksi simpan: status sibuk, pesan galat, lalu selesai. */
const useSave = (onDone: (message: string) => void) => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async (
    run: () => Promise<{ ok: true; message: string } | { ok: false; message: string }>,
  ) => {
    setError('')
    setBusy(true)
    try {
      const result = await run()
      if (result.ok) onDone(result.message)
      else setError(result.message)
    } catch {
      setError('Belum tersimpan. Periksa koneksi lalu coba lagi.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, save }
}

const withMessage = <T extends { ok: true } | { ok: false; message: string }>(
  result: T,
  message: string,
) => (result.ok ? { ok: true as const, message } : (result as { ok: false; message: string }))

type DialogProps = { todayIso: string; onClose: () => void; onDone: (message: string) => void }

export function TransferDialog({ todayIso, onClose, onDone }: DialogProps) {
  const id = useId()
  const [from, setFrom] = useState<string>(VKB_OTHER_ACCOUNTS[0].id)
  const [to, setTo] = useState<string>(VKB_MAIN_ACCOUNT.id)
  const [date, setDate] = useState(todayIso)
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const { busy, error, setError, save } = useSave(onDone)
  const options = VKB_ACCOUNTS.map((account) => ({
    value: account.id as string,
    label: account.name,
  }))
  const submit = () => {
    if (from === to) return setError('Pilih dua rekening yang berbeda.')
    if (!digits(amount)) return setError('Isi nominal yang dipindahkan.')
    void save(async () =>
      withMessage(
        await transferVkbAccounts({ from, to, date, amount: digits(amount), notes }),
        'Pemindahan tercatat di kedua rekening.',
      ),
    )
  }
  return (
    <Modal
      busy={busy}
      footer={
        <>
          <button className={SECONDARY} disabled={busy} onClick={onClose} type="button">
            Batal
          </button>
          <ProgressButton
            className="btn-sm"
            onClick={submit}
            pending={busy}
            pendingLabel="Menyimpan…"
            type="button"
          >
            Simpan Pemindahan
          </ProgressButton>
        </>
      }
      onClose={onClose}
      title="Pindah Antar Rekening"
    >
      <p>Tercatat keluar dan masuk sekaligus, tanpa dihitung sebagai pendapatan atau beban.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1 block font-bold text-slate-800">Dari</span>
          <FormSelect label="Dari rekening" onChange={setFrom} options={options} value={from} />
        </div>
        <div>
          <span className="mb-1 block font-bold text-slate-800">Ke</span>
          <FormSelect label="Ke rekening" onChange={setTo} options={options} value={to} />
        </div>
      </div>
      <div>
        <span className="mb-1 block font-bold text-slate-800">Tanggal</span>
        <BirthDatePicker
          disabled={busy}
          label="tanggal pemindahan"
          mode="past"
          onChange={setDate}
          value={date}
          valueFormat="iso"
        />
      </div>
      <div>
        <label className="mb-1 block font-bold text-slate-800" htmlFor={`${id}-amount`}>
          Nominal (Rp)
        </label>
        <input
          className={INPUT}
          id={`${id}-amount`}
          inputMode="numeric"
          onChange={(event) => {
            setError('')
            setAmount(grouped(event.target.value))
          }}
          placeholder="0"
          value={amount}
        />
      </div>
      <div>
        <label className="mb-1 block font-bold text-slate-800" htmlFor={`${id}-notes`}>
          Catatan
        </label>
        <input
          className={INPUT}
          id={`${id}-notes`}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Opsional"
          value={notes}
        />
      </div>
      {error && <FormAlert>{error}</FormAlert>}
    </Modal>
  )
}

export function ReconcileDialog({
  accountId,
  all,
  todayIso,
  onClose,
  onDone,
}: DialogProps & { accountId: string; all: VkbLedgerRecord[] }) {
  const id = useId()
  const account = VKB_ACCOUNTS.find((item) => item.id === accountId) ?? VKB_MAIN_ACCOUNT
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso)
  const { busy, error, setError, save } = useSave(onDone)
  const book = computeVkbBalance(
    all.filter((row) => vkbAccountOf(row).id === account.id),
    date,
  )
  const gap = book - digits(amount)
  return (
    <Modal
      busy={busy}
      footer={
        <>
          <button className={SECONDARY} disabled={busy} onClick={onClose} type="button">
            Batal
          </button>
          <ProgressButton
            className="btn-sm"
            onClick={() => {
              if (!amount) return setError('Isi saldo yang terlihat di bank.')
              void save(async () =>
                withMessage(
                  await saveVkbBankBalance(account.id, digits(amount), date),
                  `Saldo bank ${account.name} tersimpan.`,
                ),
              )
            }}
            pending={busy}
            pendingLabel="Menyimpan…"
            type="button"
          >
            Simpan Saldo Bank
          </ProgressButton>
        </>
      }
      onClose={onClose}
      title={`Cocokkan ${account.name}`}
    >
      <div>
        <span className="mb-1 block font-bold text-slate-800">Saldo bank per tanggal</span>
        <BirthDatePicker
          disabled={busy}
          label="tanggal saldo bank"
          mode="past"
          onChange={setDate}
          value={date}
          valueFormat="iso"
        />
      </div>
      <div>
        <label className="mb-1 block font-bold text-slate-800" htmlFor={`${id}-balance`}>
          Saldo di bank (Rp, tanpa sen)
        </label>
        <input
          className={INPUT}
          id={`${id}-balance`}
          inputMode="numeric"
          onChange={(event) => setAmount(grouped(event.target.value))}
          placeholder="0"
          value={amount}
        />
      </div>
      <p>
        Saldo di buku pada tanggal itu: <strong className="text-slate-900">{money(book)}</strong>
        {amount && (
          <>
            {'. '}
            <strong className={Math.abs(gap) < 1 ? 'text-emerald-700' : 'text-rose-700'}>
              {Math.abs(gap) < 1
                ? 'Cocok.'
                : `Buku ${gap > 0 ? 'lebih besar' : 'lebih kecil'} ${money(Math.abs(gap))}.`}
            </strong>
          </>
        )}
      </p>
      {error && <FormAlert>{error}</FormAlert>}
    </Modal>
  )
}

type Draft = {
  date: string
  description: string
  moneyIn: number
  moneyOut: number
  balance: number | null
  category: string
  include: boolean
  twin: boolean
}

export function ImportDialog({
  ledger,
  onClose,
  onDone,
}: Omit<DialogProps, 'todayIso'> & { ledger: VkbLedgerRecord[] }) {
  const id = useId()
  const account = VKB_OTHER_ACCOUNTS[0]
  const own = useMemo(
    () => ledger.filter((row) => row.accountId === account.id && !row.id.startsWith('contoh-')),
    [ledger, account.id],
  )
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [info, setInfo] = useState<{
    opening: number | null
    closing: number | null
    breaks: number
    skipped: string[]
  } | null>(null)
  const { busy, error, setError, save } = useSave(onDone)

  const read = (raw: string) => {
    setError('')
    const statement = parseBankStatement(raw)
    if (!statement || statement.rows.length === 0) {
      setError(
        'Mutasi belum terbaca. Sertakan baris judul kolomnya: Tanggal, Uraian, Debet, Kredit, dan Saldo.',
      )
      return
    }
    // Yang sudah dicatat tangan (misalnya lewat Pindah Antar Rekening) jangan masuk dua kali.
    const manual = own.filter((row) => !row.voidedAt && row.source !== 'BANK_IMPORT')
    setDrafts(
      statement.rows.map((row) => {
        const index = manual.findIndex(
          (item) =>
            item.date === row.date && item.debit === row.moneyIn && item.credit === row.moneyOut,
        )
        if (index >= 0) manual.splice(index, 1)
        return {
          ...row,
          category: suggestBankCategory(row.description, row.moneyIn),
          include: index < 0,
          twin: index >= 0,
        }
      }),
    )
    setInfo(statement)
  }

  const chosen = drafts?.filter((row) => row.include) ?? []
  const totalIn = chosen.reduce((sum, row) => sum + row.moneyIn, 0)
  const totalOut = chosen.reduce((sum, row) => sum + row.moneyOut, 0)
  const unsorted = chosen.filter((row) => row.category === VKB_UNSORTED_CATEGORY).length
  const isFirst = !own.some(
    (row) => row.source === 'BANK_IMPORT' || row.category === VKB_OPENING_CATEGORY,
  )
  const startsBefore = !isFirst && drafts && own.some((row) => row.date > drafts[0].date)
  const patch = (index: number, change: Partial<Draft>) =>
    setDrafts((rows) => rows?.map((row, i) => (i === index ? { ...row, ...change } : row)) ?? null)

  return (
    <Modal
      busy={busy}
      footer={
        drafts ? (
          <>
            <button
              className={SECONDARY}
              disabled={busy}
              onClick={() => {
                setDrafts(null)
                setError('')
              }}
              type="button"
            >
              Ganti data
            </button>
            <ProgressButton
              className="btn-sm"
              disabledReason={chosen.length === 0 && 'Pilih minimal satu transaksi.'}
              onClick={() =>
                void save(async () => {
                  const result = await importVkbStatement({
                    accountId: account.id,
                    opening: info?.opening ?? null,
                    rows: chosen.map(
                      ({ date, description, category, moneyIn, moneyOut, balance }) => ({
                        date,
                        description,
                        category,
                        moneyIn,
                        moneyOut,
                        balance,
                      }),
                    ),
                  })
                  return result.ok
                    ? {
                        ok: true,
                        message: `${result.added} transaksi masuk ke ${account.name}${result.existing ? `, ${result.existing} sudah ada sehingga dilewati` : ''}.`,
                      }
                    : result
                })
              }
              pending={busy}
              pendingLabel="Menyimpan…"
              type="button"
            >
              {`Simpan ${chosen.length} transaksi`}
            </ProgressButton>
          </>
        ) : (
          <>
            <button className={SECONDARY} onClick={onClose} type="button">
              Batal
            </button>
            <ProgressButton
              className="btn-sm"
              disabledReason={!text.trim() && 'Unggah atau tempel mutasinya dulu.'}
              onClick={() => read(text)}
              pending={false}
              type="button"
            >
              Baca mutasi
            </ProgressButton>
          </>
        )
      }
      onClose={onClose}
      title={`Masukkan Mutasi Bank ${account.name}`}
      wide={Boolean(drafts)}
    >
      {!drafts ? (
        <>
          <p>
            Unggah CSV dari bank, atau salin tabel mutasi dari Excel maupun PDF lalu tempel di
            bawah. Mulai dari periode paling lama supaya saldo awalnya benar. Belum ada yang
            disimpan sampai Anda memeriksa hasilnya.
          </p>
          <div>
            <label className="mb-1 block font-bold text-slate-800" htmlFor={`${id}-file`}>
              Berkas CSV
            </label>
            <input
              accept=".csv,.txt,.tsv,text/csv,text/plain"
              className="block w-full rounded-xl border border-slate-200 p-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:font-semibold file:text-slate-700"
              id={`${id}-file`}
              onChange={async (event) => {
                const file = event.target.files?.[0]
                if (!file) return
                if (file.size > 2_000_000) return setError('Berkas lebih dari 2 MB.')
                const content = await file.text()
                setText(content)
                read(content)
              }}
              type="file"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-800" htmlFor={`${id}-text`}>
              Atau tempel di sini
            </label>
            <textarea
              className={`${INPUT} h-44 py-2 font-mono`}
              id={`${id}-text`}
              onChange={(event) => setText(event.target.value)}
              placeholder={'Tanggal\tUraian\tDebet\tKredit\tSaldo'}
              value={text}
            />
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(
              [
                [
                  'Saldo awal',
                  info?.opening === null || !info ? 'Tidak terbaca' : money(info.opening),
                ],
                ['Masuk', money(totalIn)],
                ['Keluar', money(totalOut)],
                [
                  'Saldo akhir di bank',
                  info?.closing === null || !info ? 'Tidak terbaca' : money(info.closing),
                ],
              ] as const
            ).map(([label, value]) => (
              <div className="rounded-xl border border-slate-200 px-3 py-2" key={label}>
                <span className="text-[10px] text-slate-500">{label}</span>
                <strong className="block text-sm tabular-nums text-slate-900">{value}</strong>
              </div>
            ))}
          </div>
          <ul className="space-y-1">
            {info && info.breaks > 0 && (
              <li className="font-semibold text-rose-700">
                Saldo tidak nyambung di {info.breaks} tempat. Kemungkinan ada baris yang tidak ikut
                tersalin.
              </li>
            )}
            {info && info.skipped.length > 0 && (
              <li className="font-semibold text-rose-700">
                {info.skipped.length} baris tidak terbaca, misalnya: {info.skipped[0].slice(0, 90)}
              </li>
            )}
            {info && info.breaks === 0 && info.skipped.length === 0 && info.closing !== null && (
              <li className="font-semibold text-emerald-700">
                Semua baris nyambung dengan kolom saldo bank.
              </li>
            )}
            {info && info.opening === null && (
              <li className="text-amber-700">
                Kolom saldo tidak ada, jadi kelengkapannya tidak bisa diperiksa dan saldo awal perlu
                dicatat sendiri.
              </li>
            )}
            {startsBefore && (
              <li className="text-amber-700">
                Ada mutasi yang lebih baru di buku. Jika periode ini mendahului saldo awal yang
                tersimpan, batalkan saldo awal lama lalu catat yang baru.
              </li>
            )}
            {isFirst && info?.opening ? (
              <li>Saldo awal {money(info.opening)} ikut dicatat karena ini unggahan pertama.</li>
            ) : null}
            {unsorted > 0 && (
              <li>
                {unsorted} transaksi belum dikategorikan. Boleh disimpan dulu dan diperbaiki nanti.
              </li>
            )}
          </ul>
          <div className="max-h-[46dvh] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[760px] border-collapse text-left text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr className={TH}>
                  <th className="px-2 py-1.5">Pakai</th>
                  <th className="px-2 py-1.5">Tanggal</th>
                  <th className="px-2 py-1.5">Uraian</th>
                  <th className="px-2 py-1.5 text-right">Masuk</th>
                  <th className="px-2 py-1.5 text-right">Keluar</th>
                  <th className="px-2 py-1.5">Kategori</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drafts.map((row, index) => (
                  <tr className={row.include ? '' : 'bg-slate-50 text-slate-500'} key={index}>
                    <td className="px-2 py-1 text-center">
                      <input
                        aria-label={`Pakai baris ${index + 1}`}
                        checked={row.include}
                        disabled={busy}
                        onChange={(event) => patch(index, { include: event.target.checked })}
                        type="checkbox"
                      />
                    </td>
                    <td className="whitespace-nowrap px-2 py-1">{shortDate(row.date)}</td>
                    <td className="px-2 py-1">
                      {row.description || 'Tanpa keterangan'}
                      {row.twin && (
                        <span className="ml-1.5 font-semibold text-amber-700">
                          Mungkin sudah dicatat
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-right font-semibold tabular-nums text-emerald-700">
                      {row.moneyIn ? money(row.moneyIn) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-right font-semibold tabular-nums text-rose-700">
                      {row.moneyOut ? money(row.moneyOut) : '—'}
                    </td>
                    <td className="px-2 py-1">
                      <CategoryPicker
                        disabled={busy}
                        label={`Kategori baris ${index + 1}`}
                        onChange={(category) => patch(index, { category })}
                        value={row.category}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {error && <FormAlert>{error}</FormAlert>}
    </Modal>
  )
}

export function CategoryPicker({
  value,
  label,
  disabled,
  onChange,
}: {
  value: string
  label: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  return (
    <select
      aria-label={label}
      className={`h-7 max-w-44 rounded-lg border bg-white px-1.5 text-[11px] font-medium ${
        value === VKB_UNSORTED_CATEGORY
          ? 'border-amber-500 text-amber-700'
          : 'border-slate-200 text-slate-700'
      }`}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      {VKB_OTHER_CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {category}
        </option>
      ))}
    </select>
  )
}
