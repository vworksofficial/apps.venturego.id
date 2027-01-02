import type { VkbLedgerRecord } from './vkb-finance'

/** Data contoh untuk versi uji coba. Nama dan nominalnya karangan. */
export function buildVkbSampleLedger(accountId: string, todayIso: string): VkbLedgerRecord[] {
  const day = (ago: number) =>
    new Date(Date.parse(`${todayIso}T00:00:00Z`) - ago * 86_400_000).toISOString().slice(0, 10)
  const rows: [number, string, string, number, number][] = [
    [60, 'Saldo awal rekening', 'Saldo Awal', 10_000_000, 0],
    [52, 'Titipan transfer dari Mitra Contoh', 'Titipan Transfer', 7_500_000, 0],
    [51, 'Diteruskan ke tujuan Mitra Contoh', 'Titipan Transfer', 0, 7_500_000],
    [40, 'Pembayaran Proyek Contoh A', 'Pendapatan Proyek', 25_000_000, 0],
    [34, 'Gaji karyawan Proyek Contoh A', 'Pembayaran Karyawan', 0, 12_000_000],
    [20, 'Titipan transfer dari Klien Contoh', 'Titipan Transfer', 3_000_000, 0],
    [10, 'Biaya administrasi bank', 'Biaya Transfer', 0, 15_000],
    [5, 'Transfer masuk tanpa keterangan', 'Belum Dikategorikan', 1_250_000, 0],
  ]
  return rows.map(([ago, description, category, debit, credit], index) => ({
    id: `contoh-${index}`,
    date: day(ago),
    description,
    category,
    debit,
    credit,
    paidBy: '',
    notes: '',
    proofRef: '',
    source: 'BANK_IMPORT',
    sourceKey: `contoh:${index}`,
    accountId,
    applicationDocId: null,
    paymentId: null,
    voidedAt: null,
    voidedBy: null,
    voidReason: null,
    createdAt: null,
    createdBy: null,
  }))
}
