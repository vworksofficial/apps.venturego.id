import 'server-only'

import { FieldValue } from 'firebase-admin/firestore'
import { getFirebaseFirestore } from './firebase-admin'
import { getDriveAccessToken } from './gdrive'
import { getVkbMutasiLabel, normalizeVkbCategory } from './vkb-finance'

export const VKB_SHEET_FILE_ID =
  process.env.VKB_GSHEET_ID?.trim() || '1GnMsN8V73ItfZPvLK3XNZGaI1iVmEJGCMIIvmIHOXLo'

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const isoToExcelSerial = (iso: string): number | string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const ms = Date.parse(`${iso}T00:00:00Z`)
  if (!Number.isFinite(ms)) return iso
  return Math.round(ms / 86_400_000 + 25569)
}

const excelSerialToIso = (raw: unknown): string => {
  if (raw === '' || raw === null || raw === undefined) return ''
  const str = String(raw).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
  const num = Number(str)
  if (!Number.isFinite(num) || num < 30000 || num > 65000) return ''
  const d = new Date(Math.round((num - 25569) * 86_400_000))
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}

const toNumber = (raw: unknown): number => {
  if (raw === '' || raw === null || raw === undefined) return 0
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : 0
  const num = Number(String(raw).replace(/,/g, '').trim())
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0
}

const isNumericValue = (raw: unknown): boolean => {
  if (typeof raw === 'number') return Number.isFinite(raw)
  return /^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(String(raw ?? '').trim())
}

export const sheetsFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const token = await getDriveAccessToken()
  const headers = new Headers(init?.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(`${SHEETS_API}/${VKB_SHEET_FILE_ID}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Google Sheets API error (${res.status}): ${text.slice(0, 200)}`)
  }
  return (await res.json()) as T
}

type ValuesResponse = {
  values?: unknown[][]
}

type BatchValuesResponse = {
  valueRanges?: Array<{
    range?: string
    values?: unknown[][]
  }>
}

/**
 * Appends or updates a single `vkbLedger` document into `Mutasi` on the Google Sheet.
 * Idempotent: if `sheetRowNumber` is already set on the doc, updates that row in place;
 * otherwise appends to the first empty row after the last populated row.
 */
export async function syncVkbDocToSheet(docId: string): Promise<{ rowNumber: number } | null> {
  const db = getFirebaseFirestore()
  const docRef = db.collection('vkbLedger').doc(docId)
  const snap = await docRef.get()
  if (!snap.exists) return null
  const data = snap.data() ?? {}

  const dateIso = typeof data.date === 'string' ? data.date : ''
  const description = String(data.description ?? '').trim()
  const category = normalizeVkbCategory(String(data.category ?? ''))
  const proofRef = String(data.proofRef ?? '').trim()
  const proofFileId = String(data.proofFileId ?? '').trim()
  const hasValidDriveFileId = Boolean(proofFileId && /^[A-Za-z0-9_-]{10,128}$/.test(proofFileId))
  const isVoided = Boolean(data.voidedAt)
  const debit = isVoided ? 0 : toNumber(data.debit)
  const credit = isVoided ? 0 : toNumber(data.credit)
  const paidBy = String(data.paidBy ?? '').trim()
  const baseNotes = String(data.notes ?? '').trim()
  const notes = isVoided
    ? `[BATAL${data.voidReason ? `: ${String(data.voidReason)}` : ''}] ${baseNotes}`.trim()
    : baseNotes

  let targetRow =
    typeof data.sheetRowNumber === 'number' &&
    Number.isInteger(data.sheetRowNumber) &&
    data.sheetRowNumber >= 2
      ? data.sheetRowNumber
      : 0

  if (!targetRow) {
    const existing = await sheetsFetch<ValuesResponse>(
      `/values/${encodeURIComponent('Mutasi!A1:I')}?valueRenderOption=UNFORMATTED_VALUE`,
    )
    const rows = existing.values ?? []
    let lastPopulatedRow = 1
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i] ?? []
      const hasContent = r.some((cell) => cell !== '' && cell !== null && cell !== undefined)
      if (hasContent) lastPopulatedRow = i + 1
    }
    targetRow = lastPopulatedRow + 1
  }

  const rowValues = [
    description,
    category,
    hasValidDriveFileId ? '' : proofRef,
    debit,
    credit,
    `=F${targetRow - 1}+D${targetRow}-E${targetRow}`,
    isoToExcelSerial(dateIso),
    paidBy,
    notes,
  ]

  await sheetsFetch(
    `/values/${encodeURIComponent(`Mutasi!A${targetRow}:I${targetRow}`)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [rowValues] }),
    },
  )

  if (hasValidDriveFileId) {
    await sheetsFetch(`:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            updateCells: {
              range: {
                sheetId: 0,
                startRowIndex: targetRow - 1,
                endRowIndex: targetRow,
                startColumnIndex: 2,
                endColumnIndex: 3,
              },
              rows: [
                {
                  values: [
                    {
                      userEnteredValue: { stringValue: '@' },
                      chipRuns: [
                        {
                          startIndex: 0,
                          chip: {
                            richLinkProperties: {
                              uri: `https://drive.google.com/open?id=${proofFileId}`,
                            },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
              fields: 'userEnteredValue,chipRuns',
            },
          },
        ],
      }),
    })
  }

  if (data.sheetRowNumber !== targetRow) {
    await docRef.update({
      sheetRowNumber: targetRow,
      updatedAt: FieldValue.serverTimestamp(),
    })
  }

  return { rowNumber: targetRow }
}

/**
 * Bidirectional sync:
 * 1. Reads all rows from `Mutasi` & `Neraca PT VKB` in Google Sheets and updates Firestore.
 * 2. Pushes any local `vkbLedger` entries (`AUTO_INSTALLMENT` / `ADMIN_MANUAL`) that don't have
 *    `sheetRowNumber` yet into `Mutasi` on the Google Sheet.
 */
export async function syncVkbBidirectional(): Promise<{
  pulledRows: number
  pushedRows: number
  neracaRows: number
}> {
  const db = getFirebaseFirestore()

  // Step 1: Pull from Google Sheet -> Firestore
  const batch = await sheetsFetch<BatchValuesResponse>(
    `/values:batchGet?ranges=${encodeURIComponent('Mutasi!A1:I')}&ranges=${encodeURIComponent('Neraca PT VKB!A1:J35')}&ranges=${encodeURIComponent('Asset!A1:I200')}&valueRenderOption=UNFORMATTED_VALUE`,
  )

  const mutasiValues = batch.valueRanges?.[0]?.values ?? []
  const neracaValues = batch.valueRanges?.[1]?.values ?? []

  // Map existing Firestore docs by sheetRowNumber AND id so unchanged migrated rows are skipped
  const ledgerSnap = await db.collection('vkbLedger').limit(3000).get()
  const docByRowNumber = new Map<number, { id: string; data: Record<string, unknown> }>()
  const docById = new Map<string, { id: string; data: Record<string, unknown> }>()
  const unpushedAppDocIds: string[] = []

  for (const d of ledgerSnap.docs) {
    const data = d.data() as Record<string, unknown>
    docById.set(d.id, { id: d.id, data })
    if (typeof data.sheetRowNumber === 'number' && data.sheetRowNumber >= 2) {
      docByRowNumber.set(data.sheetRowNumber, { id: d.id, data })
    } else if (
      (data.source === 'AUTO_INSTALLMENT' || data.source === 'ADMIN_MANUAL') &&
      !data.voidedAt
    ) {
      unpushedAppDocIds.push(d.id)
    }
  }

  let lastValidDate = '2023-01-01'
  const seenSheetRows = new Set<number>()
  const upserts: Array<{ id: string; payload: Record<string, unknown> }> = []

  for (let i = 1; i < mutasiValues.length; i++) {
    const rowNumber = i + 1
    const r = mutasiValues[i] ?? []
    const description = String(r[0] ?? '').trim()
    const category = normalizeVkbCategory(String(r[1] ?? '').trim() || 'Lainnya')
    const proofRaw = r[2] ?? ''
    const colD = toNumber(r[3])
    const colCNum = proofRaw !== '' && isNumericValue(proofRaw) ? toNumber(proofRaw) : 0
    const debit = colD > 0 ? colD : colCNum
    const credit = toNumber(r[4])
    const proofRef = proofRaw !== '' && !isNumericValue(proofRaw) ? String(proofRaw).trim() : ''
    const parsedDate = excelSerialToIso(r[6])
    const date = parsedDate || lastValidDate
    if (parsedDate) lastValidDate = parsedDate
    const paidBy = String(r[7] ?? '').trim()
    const notes = String(r[8] ?? '').trim()

    if (!description && debit === 0 && credit === 0) continue
    seenSheetRows.add(rowNumber)

    const defaultId = `gsheet-mutasi-${String(rowNumber).padStart(4, '0')}`
    const existingOwner = docByRowNumber.get(rowNumber) ?? docById.get(defaultId)
    const targetDocId = existingOwner?.id ?? defaultId

    if (existingOwner) {
      // Update only if content or sheetRowNumber actually changed in GSheet
      const cur = existingOwner.data
      const changed =
        cur.sheetRowNumber !== rowNumber ||
        cur.date !== date ||
        cur.description !== (description || category) ||
        cur.category !== category ||
        toNumber(cur.debit) !== debit ||
        toNumber(cur.credit) !== credit ||
        String(cur.paidBy ?? '') !== paidBy ||
        String(cur.notes ?? '') !== notes ||
        String(cur.proofRef ?? '') !== proofRef

      if (changed) {
        upserts.push({
          id: targetDocId,
          payload: {
            date,
            description: description || category,
            category,
            debit,
            credit,
            paidBy,
            notes,
            proofRef,
            sheetRowNumber: rowNumber,
            updatedAt: FieldValue.serverTimestamp(),
          },
        })
      }
    } else {
      upserts.push({
        id: targetDocId,
        payload: {
          sourceKey: `gsheet:mutasi-row-${String(rowNumber).padStart(4, '0')}`,
          date,
          description: description || category,
          category,
          debit,
          credit,
          paidBy,
          notes,
          proofRef,
          source: 'GSHEET_MIGRATION',
          sheetRowNumber: rowNumber,
          applicationDocId: null,
          paymentId: null,
          voidedAt: null,
          voidedBy: null,
          voidReason: null,
          createdBy: 'gsheet-sync',
          updatedAt: FieldValue.serverTimestamp(),
        },
      })
    }
  }

  // Write pulled updates in Firestore batches
  for (let i = 0; i < upserts.length; i += 400) {
    const writeBatch = db.batch()
    for (const item of upserts.slice(i, i + 400)) {
      writeBatch.set(db.collection('vkbLedger').doc(item.id), item.payload, { merge: true })
    }
    await writeBatch.commit()
  }

  // Update Neraca snapshot
  const neracaRows = neracaValues
    .slice(1)
    .filter((r) => String(r[0] ?? '').trim() || String(r[5] ?? '').trim())
    .map((r) => ({
      aktivaLabel: String(r[0] ?? '').trim(),
      aktiva2026: r[1] !== undefined && r[1] !== '' && isNumericValue(r[1]) ? toNumber(r[1]) : null,
      aktiva2025: r[2] !== undefined && r[2] !== '' && isNumericValue(r[2]) ? toNumber(r[2]) : null,
      aktiva2024: r[3] !== undefined && r[3] !== '' && isNumericValue(r[3]) ? toNumber(r[3]) : null,
      aktivaNote: String(r[4] ?? '').trim(),
      pasivaLabel: String(r[5] ?? '').trim(),
      pasiva2026: r[6] !== undefined && r[6] !== '' && isNumericValue(r[6]) ? toNumber(r[6]) : null,
      pasiva2025: r[7] !== undefined && r[7] !== '' && isNumericValue(r[7]) ? toNumber(r[7]) : null,
      pasiva2024: r[8] !== undefined && r[8] !== '' && isNumericValue(r[8]) ? toNumber(r[8]) : null,
      pasivaNote: String(r[9] ?? '').trim(),
    }))

  if (neracaRows.length > 0) {
    await db.collection('vkbSnapshots').doc('neraca-pt-vkb').set(
      {
        title: 'Neraca PT VKB (Live GSheet)',
        sourceFileId: VKB_SHEET_FILE_ID,
        rows: neracaRows,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    )
  }

  // Modal (kolom H) dan total kewajiban (kolom F) per siswa, dipakai Laporan Tahunan.
  const assetRows = (batch.valueRanges?.[2]?.values ?? [])
    .map((r) => ({
      label: String(r[1] ?? '').trim(),
      total: toNumber(r[5]),
      cost: toNumber(r[7]),
    }))
    .filter((row) => row.label && !/^total\b/i.test(row.label) && row.total > 0 && row.cost > 0)
  if (assetRows.length > 0) {
    await db
      .collection('vkbSnapshots')
      .doc('asset-siswa')
      .set({ rows: assetRows, updatedAt: FieldValue.serverTimestamp() })
  }

  // Step 2: Push any unpushed app entries to GSheet
  let pushedRows = 0
  for (const docId of unpushedAppDocIds) {
    const res = await syncVkbDocToSheet(docId)
    if (res) pushedRows++
  }

  return {
    pulledRows: seenSheetRows.size,
    pushedRows,
    neracaRows: neracaRows.length,
  }
}

const ASSET_SHEET_ID = 1248837517

/**
 * Ensures a student (or Alumni Modal Usaha) has a tracking row in the `Asset` tab
 * when their akad is issued. Inserts a row in the appropriate block (`Jepang` or `Turki`)
 * via `insertDimension` so all formulas below (`Total`, monthly cashflow) shift safely.
 */
export async function ensureStudentAssetRowInSheet(input: {
  applicantName: string
  product?: string
  destination?: string
  totalObligation: number
  principal: number
  tenorMonths: number
}): Promise<{ rowNumber: number; created: boolean }> {
  const label = getVkbMutasiLabel(input.applicantName, input.product)
  const isAlumni = input.product === 'ALUMNI_FINANCING'
  const isTurkey = !isAlumni && input.destination === 'TURKEY'
  const tenor = Math.max(1, Math.round(input.tenorMonths || 12))
  const totalObligation = Math.max(0, Math.round(input.totalObligation || 0))
  const principal = Math.max(0, Math.round(input.principal || 0))

  const res = await sheetsFetch<ValuesResponse>(
    `/values/${encodeURIComponent('Asset!A1:I120')}?valueRenderOption=UNFORMATTED_VALUE`,
  )
  const rows = res.values ?? []

  // 1. Check if a matching row already exists (case-insensitive)
  const targetLower = label.toLowerCase()
  for (let i = 0; i < rows.length; i++) {
    const cellB = String(rows[i]?.[1] ?? '').trim()
    if (cellB.toLowerCase() === targetLower) {
      const rowNumber = i + 1
      const curF = toNumber(rows[i]?.[5])
      const curH = toNumber(rows[i]?.[7])
      if ((curF === 0 && totalObligation > 0) || (curH === 0 && principal > 0)) {
        await sheetsFetch(
          `/values/${encodeURIComponent(`Asset!F${rowNumber}:H${rowNumber}`)}?valueInputOption=USER_ENTERED`,
          {
            method: 'PUT',
            body: JSON.stringify({
              values: [
                [totalObligation || curF, `=E${rowNumber}-F${rowNumber}`, principal || curH],
              ],
            }),
          },
        )
      }
      return { rowNumber, created: false }
    }
  }

  // 2. Locate section boundaries (`Jepang`, `Turki`, `Total`)
  let jepangIdx = -1
  let turkiIdx = -1
  let totalIdx = -1
  for (let i = 0; i < rows.length; i++) {
    const colA = String(rows[i]?.[0] ?? '')
      .trim()
      .toLowerCase()
    if (colA === 'jepang') jepangIdx = i
    else if (colA === 'turki') turkiIdx = i
    else if (colA === 'total') {
      totalIdx = i
      break
    }
  }

  let insertAfterZeroIdx = jepangIdx >= 0 ? jepangIdx : 20
  let maxSeq = 0

  if (isTurkey && turkiIdx >= 0) {
    const endLimit = totalIdx > turkiIdx ? totalIdx : rows.length
    insertAfterZeroIdx = turkiIdx
    for (let i = turkiIdx + 1; i < endLimit; i++) {
      const colA = String(rows[i]?.[0] ?? '').trim()
      const colB = String(rows[i]?.[1] ?? '').trim()
      if (colB) insertAfterZeroIdx = i
      const m = colA.match(/^Siswa\s+(\d+)/i)
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]))
    }
  } else {
    const startIdx = jepangIdx >= 0 ? jepangIdx + 1 : 21
    const endLimit = turkiIdx > startIdx ? turkiIdx : totalIdx > startIdx ? totalIdx : rows.length
    insertAfterZeroIdx = startIdx - 1
    for (let i = startIdx; i < endLimit; i++) {
      const colA = String(rows[i]?.[0] ?? '').trim()
      const colB = String(rows[i]?.[1] ?? '').trim()
      if (colB) insertAfterZeroIdx = i
      const m = colA.match(/^Siswa\s+(\d+)/i)
      if (m) maxSeq = Math.max(maxSeq, Number(m[1]))
    }
  }

  const insertZeroIdx = insertAfterZeroIdx + 1
  const rowNumber = insertZeroIdx + 1

  await sheetsFetch(`:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          insertDimension: {
            range: {
              sheetId: ASSET_SHEET_ID,
              dimension: 'ROWS',
              startIndex: insertZeroIdx,
              endIndex: insertZeroIdx + 1,
            },
            inheritFromBefore: true,
          },
        },
      ],
    }),
  })

  const escapedLabel = label.replace(/"/g, '""')
  const roleLabel = isAlumni ? '' : `Siswa ${maxSeq + 1}`
  const newRowValues = [
    roleLabel,
    label,
    `=COUNTIF(Mutasi!A:A,"${escapedLabel}")`,
    '',
    `=SUMIF(Mutasi!A:A,"${escapedLabel}",Mutasi!D:E)`,
    totalObligation,
    `=E${rowNumber}-F${rowNumber}`,
    principal,
    `=H${rowNumber}*(${tenor}-C${rowNumber}-D${rowNumber})/${tenor}`,
  ]

  await sheetsFetch(
    `/values/${encodeURIComponent(`Asset!A${rowNumber}:I${rowNumber}`)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [newRowValues] }),
    },
  )

  return { rowNumber, created: true }
}
