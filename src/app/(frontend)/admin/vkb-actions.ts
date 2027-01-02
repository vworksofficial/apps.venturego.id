'use server'

import { FieldValue } from 'firebase-admin/firestore'
import { getFirebaseFirestore } from '@/lib/firebase-admin'
import { getStaffSession } from '@/lib/firebase-session'
import { isValidIsoDate, normalizeVkbCategory } from '@/lib/vkb-finance'
import { syncVkbBidirectional, syncVkbDocToSheet } from '@/lib/vkb-gsheet-sync'

type ActionResult = { ok: true; id?: string } | { ok: false; message: string }

const DOC_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

const requireStaff = async () => {
  const staff = await getStaffSession()
  if (!staff) return { staff: null, error: { ok: false as const, message: 'Tidak diizinkan.' } }
  return { staff, error: null }
}

const parseAmount = (raw: number): number | null => {
  if (!Number.isFinite(raw) || raw < 0 || raw > 100_000_000_000) return null
  return Math.round(raw * 100) / 100
}

export async function addVkbEntry(input: {
  date: string
  description: string
  category: string
  debit: number
  credit: number
  paidBy?: string
  notes?: string
  proofRef?: string
}): Promise<ActionResult> {
  const { staff, error } = await requireStaff()
  if (error) return error

  const date = String(input.date ?? '').trim()
  const description = String(input.description ?? '')
    .trim()
    .slice(0, 240)
  const category = normalizeVkbCategory(input.category)
  const debit = parseAmount(Number(input.debit ?? 0))
  const credit = parseAmount(Number(input.credit ?? 0))
  const paidBy = String(input.paidBy ?? '')
    .trim()
    .slice(0, 120)
  const notes = String(input.notes ?? '')
    .trim()
    .slice(0, 400)
  const proofRef = String(input.proofRef ?? '')
    .trim()
    .slice(0, 240)

  if (!isValidIsoDate(date)) {
    return { ok: false, message: 'Tanggal transaksi tidak valid (gunakan YYYY-MM-DD).' }
  }
  if (!description) {
    return { ok: false, message: 'Uraian transaksi wajib diisi.' }
  }
  if (debit === null || credit === null) {
    return { ok: false, message: 'Nominal debit/kredit tidak valid.' }
  }
  if (debit === 0 && credit === 0) {
    return { ok: false, message: 'Isi minimal nominal Debit (Masuk) atau Kredit (Keluar).' }
  }

  try {
    const db = getFirebaseFirestore()
    const ref = db.collection('vkbLedger').doc()
    await ref.set({
      date,
      description,
      category,
      debit,
      credit,
      paidBy,
      notes,
      proofRef,
      source: 'ADMIN_MANUAL',
      sourceKey: `manual:${ref.id}`,
      applicationDocId: null,
      paymentId: null,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
      createdBy: staff.email ?? staff.uid ?? 'admin',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    await syncVkbDocToSheet(ref.id).catch((err) => {
      console.error('[vkb-actions] addVkbEntry GSheet sync failed', err)
    })
    return { ok: true, id: ref.id }
  } catch (err) {
    console.error('[vkb-actions] addVkbEntry failed', err)
    return { ok: false, message: 'Transaksi belum dapat disimpan. Silakan coba lagi.' }
  }
}

export async function voidVkbEntry(id: string, reason: string): Promise<ActionResult> {
  const { staff, error } = await requireStaff()
  if (error) return error
  if (!DOC_ID_PATTERN.test(id)) {
    return { ok: false, message: 'ID transaksi tidak valid.' }
  }
  const cleanReason = String(reason ?? '')
    .trim()
    .slice(0, 300)
  if (!cleanReason) {
    return { ok: false, message: 'Alasan pembatalan wajib diisi untuk jejak audit.' }
  }

  try {
    const db = getFirebaseFirestore()
    const ref = db.collection('vkbLedger').doc(id)
    const snap = await ref.get()
    if (!snap.exists) {
      return { ok: false, message: 'Transaksi tidak ditemukan.' }
    }
    if (snap.data()?.voidedAt) {
      return { ok: false, message: 'Transaksi ini sudah dibatalkan sebelumnya.' }
    }
    if (snap.data()?.transferGroupId) {
      return { ok: false, message: 'Pemindahan harus dibatalkan di kedua rekening sekaligus.' }
    }
    await ref.update({
      voidedAt: new Date().toISOString(),
      voidedBy: staff.email ?? staff.uid ?? 'admin',
      voidReason: cleanReason,
      updatedAt: FieldValue.serverTimestamp(),
    })
    await syncVkbDocToSheet(id).catch((err) => {
      console.error('[vkb-actions] voidVkbEntry GSheet sync failed', err)
    })
    return { ok: true, id }
  } catch (err) {
    console.error('[vkb-actions] voidVkbEntry failed', err)
    return { ok: false, message: 'Pembatalan transaksi gagal disimpan.' }
  }
}

export async function syncVkbWithSheet(): Promise<
  | { ok: true; pulledRows: number; pushedRows: number; neracaRows: number }
  | { ok: false; message: string }
> {
  const { error } = await requireStaff()
  if (error) return error
  try {
    const result = await syncVkbBidirectional()
    return { ok: true, ...result }
  } catch (err) {
    console.error('[vkb-actions] syncVkbWithSheet failed', err)
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Sinkronisasi dengan Google Sheet belum berhasil. Coba lagi.',
    }
  }
}
