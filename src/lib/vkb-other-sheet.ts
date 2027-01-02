import 'server-only'

import { getFirebaseFirestore } from './firebase-admin'
import { computeVkbRunningBalances, type VkbLedgerRecord } from './vkb-finance'
import { sheetsFetch } from './vkb-gsheet-sync'

const HEADER = [
  'Uraian Transaksi',
  'Kategori',
  'Debit (Masuk)',
  'Kredit (Keluar)',
  'Saldo',
  'Tanggal',
  'Dibayar Oleh',
  'Catatan',
]

const toSerial = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25569)

/**
 * Menyalin buku satu rekening lain ke tab sendiri (`Mutasi 6562`). Searah, aplikasi ke GSheet,
 * dan selalu seluruh isi tab. Tab `Mutasi` beserta rumusnya tidak disentuh.
 */
export async function mirrorVkbAccountToSheet(account: { id: string; last4: string }) {
  const title = `Mutasi ${account.last4}`
  const snapshot = await getFirebaseFirestore()
    .collection('vkbLedgerLain')
    .where('accountId', '==', account.id)
    .get()
  const entries = snapshot.docs.map(
    (document) => ({ ...document.data(), id: document.id, createdAt: null }) as VkbLedgerRecord,
  )
  const { rows } = computeVkbRunningBalances(entries)

  const meta = await sheetsFetch<{ sheets?: { properties?: { title?: string } }[] }>(
    '?fields=sheets.properties.title',
  )
  if (!meta.sheets?.some((sheet) => sheet.properties?.title === title)) {
    const created = await sheetsFetch<{
      replies: { addSheet: { properties: { sheetId: number } } }[]
    }>(':batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title,
                gridProperties: { rowCount: 6000, columnCount: 8, frozenRowCount: 1 },
              },
            },
          },
        ],
      }),
    })
    const { sheetId } = created.replies[0].addSheet.properties
    const format = (
      startColumnIndex: number,
      endColumnIndex: number,
      type: string,
      pattern: string,
    ) => ({
      repeatCell: {
        range: { sheetId, startRowIndex: 1, startColumnIndex, endColumnIndex },
        cell: { userEnteredFormat: { numberFormat: { type, pattern } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    })
    await sheetsFetch(':batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        requests: [format(2, 5, 'NUMBER', '#,##0'), format(5, 6, 'DATE', 'dd/mm/yyyy')],
      }),
    })
  }

  const values = [
    HEADER,
    ...rows.map((row) => [
      row.description,
      row.category,
      row.voidedAt ? 0 : row.debit,
      row.voidedAt ? 0 : row.credit,
      row.runningBalance,
      toSerial(row.date),
      row.paidBy ?? '',
      row.voidedAt
        ? `[BATAL: ${row.voidReason ?? ''}] ${row.notes ?? ''}`.trim()
        : (row.notes ?? ''),
    ]),
  ]
  // RAW: uraian dari bank tidak boleh terbaca sebagai rumus.
  await sheetsFetch(
    `/values/${encodeURIComponent(`${title}!A1:H${values.length}`)}?valueInputOption=RAW`,
    { method: 'PUT', body: JSON.stringify({ values }) },
  )
  await sheetsFetch(`/values/${encodeURIComponent(`${title}!A${values.length + 1}:H`)}:clear`, {
    method: 'POST',
    body: '{}',
  })
}
