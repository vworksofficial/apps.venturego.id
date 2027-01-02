'use server'

import { createHash } from 'node:crypto'
import { FieldValue, type WriteBatch } from 'firebase-admin/firestore'
import { getFirebaseFirestore } from '@/lib/firebase-admin'
import { getStaffSession } from '@/lib/firebase-session'
import {
  VKB_ACCOUNTS,
  VKB_MAIN_ACCOUNT,
  VKB_OPENING_CATEGORY,
  VKB_OTHER_ACCOUNTS,
  VKB_OTHER_CATEGORIES,
  VKB_TRANSFER_CATEGORY,
  isValidIsoDate,
} from '@/lib/vkb-finance'
import { syncVkbDocToSheet } from '@/lib/vkb-gsheet-sync'
import { mirrorVkbAccountToSheet } from '@/lib/vkb-other-sheet'

type ActionResult = { ok: true } | { ok: false; message: string }

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const MAX_IMPORT = 3000
const FAILED = { ok: false as const, message: 'Belum dapat disimpan. Silakan coba lagi.' }

const openLedger = async () => {
  const staff = await getStaffSession()
  if (!staff) return { error: { ok: false as const, message: 'Tidak diizinkan.' } }
  // Versi uji coba memakai basis data dan GSheet asli, jadi penyimpanan ditutup di sana.
  if (process.env.VERCEL_ENV === 'preview') {
    return {
      error: { ok: false as const, message: 'Versi uji coba: data tidak disimpan.' },
    }
  }
  return { by: staff.email ?? staff.uid ?? 'admin', db: getFirebaseFirestore() }
}

const clean = (value: unknown, max: number) =>
  String(value ?? '')
    .trim()
    .slice(0, max)

const amountOf = (value: unknown): number | null => {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000_000) return null
  return Math.round(amount * 100) / 100
}

const otherAccount = (id: string) => VKB_OTHER_ACCOUNTS.find((account) => account.id === id)
const isOtherCategory = (value: string) =>
  (VKB_OTHER_CATEGORIES as readonly string[]).includes(value)

const entryBase = (by: string) => ({
  paidBy: '',
  notes: '',
  proofRef: '',
  applicationDocId: null,
  paymentId: null,
  voidedAt: null,
  voidedBy: null,
  voidReason: null,
  createdBy: by,
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
})

const mirror = async (accountId: string) => {
  const account = otherAccount(accountId)
  if (!account) return
  await mirrorVkbAccountToSheet(account).catch((err) => {
    console.error('[vkb-account-actions] salin ke GSheet gagal', err)
  })
}

export async function addVkbAccountEntry(input: {
  accountId: string
  date: string
  description: string
  category: string
  debit: number
  credit: number
  paidBy?: string
  notes?: string
}): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  const account = otherAccount(input.accountId)
  const description = clean(input.description, 240)
  const debit = amountOf(input.debit)
  const credit = amountOf(input.credit)
  if (!account) return { ok: false, message: 'Rekening tidak dikenal.' }
  if (!isValidIsoDate(input.date)) return { ok: false, message: 'Tanggal transaksi tidak valid.' }
  if (!description) return { ok: false, message: 'Uraian transaksi wajib diisi.' }
  if (!isOtherCategory(input.category)) return { ok: false, message: 'Kategori tidak dikenal.' }
  if (debit === null || credit === null || debit > 0 === credit > 0) {
    return { ok: false, message: 'Isi satu nominal: masuk atau keluar.' }
  }
  try {
    const ref = ledger.db.collection('vkbLedgerLain').doc()
    await ref.set({
      ...entryBase(ledger.by),
      accountId: account.id,
      date: input.date,
      description,
      category: input.category,
      debit,
      credit,
      paidBy: clean(input.paidBy, 120),
      notes: clean(input.notes, 400),
      source: 'ADMIN_MANUAL',
      sourceKey: `manual:${ref.id}`,
    })
    await mirror(account.id)
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] addVkbAccountEntry', err)
    return FAILED
  }
}

export async function transferVkbAccounts(input: {
  from: string
  to: string
  date: string
  amount: number
  notes?: string
}): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  const from = VKB_ACCOUNTS.find((account) => account.id === input.from)
  const to = VKB_ACCOUNTS.find((account) => account.id === input.to)
  const amount = amountOf(input.amount)
  if (!from || !to || from.id === to.id) {
    return { ok: false, message: 'Pilih dua rekening yang berbeda.' }
  }
  if (!isValidIsoDate(input.date)) return { ok: false, message: 'Tanggal transaksi tidak valid.' }
  if (!amount) return { ok: false, message: 'Isi nominal yang dipindahkan.' }
  try {
    const { db } = ledger
    const group = db.collection('vkbLedgerLain').doc().id
    const batch = db.batch()
    let mainId = ''
    for (const [account, debit, credit] of [
      [from, 0, amount],
      [to, amount, 0],
    ] as const) {
      const isMain = account.id === VKB_MAIN_ACCOUNT.id
      const id = `pindah-${group}-${account.last4}`
      if (isMain) mainId = id
      batch.set(db.collection(isMain ? 'vkbLedger' : 'vkbLedgerLain').doc(id), {
        ...entryBase(ledger.by),
        accountId: account.id,
        date: input.date,
        description: `Pindah rekening ··${from.last4} ke ··${to.last4}`,
        category: VKB_TRANSFER_CATEGORY,
        debit,
        credit,
        notes: clean(input.notes, 400),
        source: 'ADMIN_MANUAL',
        sourceKey: `manual:${id}`,
        transferGroupId: group,
      })
    }
    await batch.commit()
    if (mainId) {
      await syncVkbDocToSheet(mainId).catch((err) => {
        console.error('[vkb-account-actions] GSheet rekening utama gagal', err)
      })
    }
    for (const account of [from, to]) await mirror(account.id)
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] transferVkbAccounts', err)
    return FAILED
  }
}

/** Membatalkan satu baris rekening lain, atau kedua sisi pemindahan sekaligus. */
export async function voidVkbAccountEntry(
  target: { id: string } | { transferGroupId: string },
  reason: string,
): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  const { db } = ledger
  const voidReason = clean(reason, 300)
  const key = 'id' in target ? target.id : target.transferGroupId
  if (!ID_PATTERN.test(String(key))) return { ok: false, message: 'ID transaksi tidak valid.' }
  if (!voidReason) return { ok: false, message: 'Alasan pembatalan wajib diisi.' }
  try {
    const docs =
      'id' in target
        ? [await db.collection('vkbLedgerLain').doc(key).get()].filter((doc) => doc.exists)
        : (
            await Promise.all(
              ['vkbLedger', 'vkbLedgerLain'].map((name) =>
                db.collection(name).where('transferGroupId', '==', key).get(),
              ),
            )
          ).flatMap((snapshot) => snapshot.docs)
    if (docs.length === 0) return { ok: false, message: 'Transaksi tidak ditemukan.' }
    if (docs.every((doc) => doc.data()?.voidedAt)) {
      return { ok: false, message: 'Transaksi ini sudah dibatalkan sebelumnya.' }
    }
    if ('id' in target && docs[0].data()?.transferGroupId) {
      return { ok: false, message: 'Pemindahan harus dibatalkan di kedua rekening sekaligus.' }
    }
    const batch = db.batch()
    for (const doc of docs) {
      batch.update(doc.ref, {
        voidedAt: new Date().toISOString(),
        voidedBy: ledger.by,
        voidReason,
        updatedAt: FieldValue.serverTimestamp(),
      })
    }
    await batch.commit()
    for (const doc of docs) {
      if (doc.ref.parent.id === 'vkbLedger') {
        await syncVkbDocToSheet(doc.id).catch((err) => {
          console.error('[vkb-account-actions] GSheet rekening utama gagal', err)
        })
      } else await mirror(String(doc.data()?.accountId ?? ''))
    }
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] voidVkbAccountEntry', err)
    return FAILED
  }
}

export async function setVkbAccountCategory(id: string, category: string): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  if (!ID_PATTERN.test(String(id))) return { ok: false, message: 'ID transaksi tidak valid.' }
  if (!isOtherCategory(category)) return { ok: false, message: 'Kategori tidak dikenal.' }
  try {
    const ref = ledger.db.collection('vkbLedgerLain').doc(id)
    const data = (await ref.get()).data()
    if (!data) return { ok: false, message: 'Transaksi tidak ditemukan.' }
    if (data.transferGroupId) {
      return { ok: false, message: 'Kategori pemindahan antar rekening tidak bisa diganti.' }
    }
    await ref.update({
      category,
      updatedBy: ledger.by,
      updatedAt: FieldValue.serverTimestamp(),
    })
    await mirror(String(data.accountId ?? ''))
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] setVkbAccountCategory', err)
    return FAILED
  }
}

export async function importVkbStatement(input: {
  accountId: string
  /** Hanya dipakai pada unggahan pertama, selama saldo awal belum ada. */
  opening: number | null
  rows: {
    date: string
    description: string
    category: string
    moneyIn: number
    moneyOut: number
    balance: number | null
  }[]
}): Promise<{ ok: true; added: number; existing: number } | { ok: false; message: string }> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  const { db, by } = ledger
  const account = otherAccount(input.accountId)
  if (!account) return { ok: false, message: 'Rekening tidak dikenal.' }
  if (!Array.isArray(input.rows) || input.rows.length === 0 || input.rows.length > MAX_IMPORT) {
    return { ok: false, message: `Jumlah transaksi harus 1 sampai ${MAX_IMPORT} per unggahan.` }
  }

  const seen = new Map<string, number>()
  const entries: { id: string; data: Record<string, unknown> }[] = []
  for (const [index, row] of input.rows.entries()) {
    const debit = amountOf(row.moneyIn)
    const credit = amountOf(row.moneyOut)
    if (
      !isValidIsoDate(row.date) ||
      !isOtherCategory(row.category) ||
      debit === null ||
      credit === null ||
      debit > 0 === credit > 0
    ) {
      return { ok: false, message: `Baris ${index + 1} tidak valid. Tidak ada yang disimpan.` }
    }
    const description = clean(row.description, 240) || 'Tanpa keterangan'
    // ID tetap: mutasi yang sama tidak tercatat dua kali walau diunggah ulang.
    const key = [row.date, description, debit, credit, row.balance ?? ''].join('|')
    const turn = (seen.get(key) ?? 0) + 1
    seen.set(key, turn)
    const hash = createHash('sha1').update(`${account.id}|${key}|${turn}`).digest('hex')
    entries.push({
      id: `bank-${hash}`,
      data: {
        ...entryBase(by),
        accountId: account.id,
        date: row.date,
        description,
        category: row.category,
        debit,
        credit,
        source: 'BANK_IMPORT',
        sourceKey: `bank:${row.date}:${String(index).padStart(5, '0')}`,
      },
    })
  }

  try {
    const collection = db.collection('vkbLedgerLain')
    const opening = Number(input.opening ?? 0)
    if (Number.isFinite(opening) && opening !== 0) {
      const own = collection.where('accountId', '==', account.id)
      const [imported, opened] = await Promise.all([
        own.where('source', '==', 'BANK_IMPORT').limit(1).get(),
        own.where('category', '==', VKB_OPENING_CATEGORY).limit(1).get(),
      ])
      if (imported.empty && opened.empty) {
        entries.unshift({
          id: `awal-${account.id}`,
          data: {
            ...entryBase(by),
            accountId: account.id,
            date: input.rows[0].date,
            description: 'Saldo awal rekening',
            category: VKB_OPENING_CATEGORY,
            debit: opening > 0 ? opening : 0,
            credit: opening < 0 ? -opening : 0,
            source: 'BANK_IMPORT',
            sourceKey: 'awal:0',
          },
        })
      }
    }
    const found = new Set<string>()
    for (let i = 0; i < entries.length; i += 400) {
      const refs = entries.slice(i, i + 400).map((entry) => collection.doc(entry.id))
      for (const doc of await db.getAll(...refs)) if (doc.exists) found.add(doc.id)
    }
    const fresh = entries.filter((entry) => !found.has(entry.id))
    for (let i = 0; i < fresh.length; i += 400) {
      const batch: WriteBatch = db.batch()
      for (const entry of fresh.slice(i, i + 400))
        batch.create(collection.doc(entry.id), entry.data)
      await batch.commit()
    }
    if (fresh.length > 0) await mirror(account.id)
    return { ok: true, added: fresh.length, existing: found.size }
  } catch (err) {
    console.error('[vkb-account-actions] importVkbStatement', err)
    return {
      ok: false,
      message: 'Unggahan terputus. Ulangi dengan berkas yang sama; yang sudah masuk akan dilewati.',
    }
  }
}

export async function saveVkbBankBalance(
  accountId: string,
  balance: number,
  date: string,
): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  const value = amountOf(balance)
  if (!VKB_ACCOUNTS.some((account) => account.id === accountId)) {
    return { ok: false, message: 'Rekening tidak dikenal.' }
  }
  if (value === null || !isValidIsoDate(date)) {
    return { ok: false, message: 'Saldo atau tanggal tidak valid.' }
  }
  try {
    await ledger.db
      .collection('vkbSnapshots')
      .doc('saldo-bank')
      .set({ [accountId]: { balance: value, date, updatedBy: ledger.by } }, { merge: true })
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] saveVkbBankBalance', err)
    return FAILED
  }
}

export async function mirrorVkbOtherSheets(): Promise<ActionResult> {
  const ledger = await openLedger()
  if (ledger.error) return ledger.error
  try {
    for (const account of VKB_OTHER_ACCOUNTS) await mirrorVkbAccountToSheet(account)
    return { ok: true }
  } catch (err) {
    console.error('[vkb-account-actions] mirrorVkbOtherSheets', err)
    return { ok: false, message: 'Rekening lain belum tersalin ke GSheet.' }
  }
}
