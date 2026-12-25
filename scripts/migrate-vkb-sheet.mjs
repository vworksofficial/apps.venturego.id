/**
 * Migrates "Copy of Keuangan PT VKB" from Google Drive into Firestore:
 *   - vkbLedger      (rows from tab "Mutasi", idempotent via sourceKey `gsheet:mutasi-row-N`)
 *   - vkbSnapshots   (summary snapshot from tab "Neraca PT VKB")
 *
 * Usage:
 *   node --env-file=.env.local scripts/migrate-vkb-sheet.mjs            # --dry-run (safe, no writes)
 *   node --env-file=.env.local scripts/migrate-vkb-sheet.mjs --apply    # writes to Firestore
 *
 * Never modifies or deletes the original Google Sheet in Drive.
 */

import JSZip from 'jszip'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const DEFAULT_FILE_ID = '1GnMsN8V73ItfZPvLK3XNZGaI1iVmEJGCMIIvmIHOXLo' // Copy of Keuangan PT VKB
const applyMode = process.argv.includes('--apply')
const fileIdArg = process.argv.find((arg) => arg.startsWith('--file-id='))
const sheetFileId = fileIdArg ? fileIdArg.split('=')[1].trim() : DEFAULT_FILE_ID

const excelSerialToIso = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return ''
  const str = String(raw).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
  const num = Number(str)
  if (!Number.isFinite(num) || num < 30000 || num > 65000) return ''
  // Excel epoch: 1899-12-30
  const utcMs = Math.round((num - 25569) * 86400 * 1000)
  const d = new Date(utcMs)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

const toNumber = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return 0
  const num = Number(String(raw).replace(/,/g, '').trim())
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0
}

const decodeXml = (str) =>
  str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")

const parseSharedStrings = (xml) => {
  const out = []
  for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const text = [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1])).join('')
    out.push(text)
  }
  return out
}

const isNumericString = (raw) => /^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(String(raw ?? '').trim())

const parseRows = (xml, ss) => {
  const rows = []
  for (const rm of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(rm[1])
    const cells = {}
    // Handle both self-closing <c .../> and full <c ...>...</c> without bleeding across cells
    for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1]
      const inner = cm[2] ?? ''
      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/)
      if (!refMatch) continue
      const col = refMatch[1]
      const typeMatch = attrs.match(/\bt="([^"]+)"/)
      const type = typeMatch ? typeMatch[1] : ''
      const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/)
      const inlineMatch = inner.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/)
      let val = vMatch ? decodeXml(vMatch[1]) : inlineMatch ? decodeXml(inlineMatch[1]) : ''
      if (type === 's' && val !== '') {
        val = ss[Number(val)] ?? val
      }
      cells[col] = val
    }
    rows.push({ rowNumber, cells })
  }
  return rows
}

const getDriveAccessToken = async () => {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: process.env.GDRIVE_REFRESH_TOKEN ?? '',
      client_id: process.env.GDRIVE_OAUTH_CLIENT_ID ?? '',
      client_secret: process.env.GDRIVE_OAUTH_CLIENT_SECRET ?? '',
    }),
  })
  const tok = await res.json()
  if (!res.ok || !tok.access_token) {
    throw new Error(`Failed to obtain Drive token: ${tok.error || res.status}`)
  }
  return tok.access_token
}

const initDb = () => {
  if (!getApps().length) {
    const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n')
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey,
      }),
    })
  }
  return getFirestore()
}

async function main() {
  console.log(`Mode: ${applyMode ? 'APPLY (writing to Firestore)' : 'DRY-RUN (read-only)'}`)
  console.log(`Source Drive File ID: ${sheetFileId}`)

  const token = await getDriveAccessToken()
  const exp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${sheetFileId}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!exp.ok) {
    throw new Error(`Drive export failed (HTTP ${exp.status})`)
  }
  const buf = Buffer.from(await exp.arrayBuffer())
  const zip = await JSZip.loadAsync(buf)
  const ssFile = zip.file('xl/sharedStrings.xml')
  const ss = ssFile ? parseSharedStrings(await ssFile.async('string')) : []
  const wbXml = await zip.file('xl/workbook.xml').async('string')
  const sheets = [...wbXml.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*sheetId="([^"]+)"/g)].map(
    (m, idx) => ({ name: decodeXml(m[1]), file: `xl/worksheets/sheet${idx + 1}.xml` }),
  )

  const mutasiSheet = sheets.find((s) => s.name.toLowerCase() === 'mutasi')
  const neracaSheet = sheets.find((s) => s.name.toLowerCase().includes('neraca'))
  if (!mutasiSheet) throw new Error('Sheet "Mutasi" not found in workbook.')

  const mutasiRows = parseRows(await zip.file(mutasiSheet.file).async('string'), ss)
  const entries = []
  let lastValidDate = '2023-01-01'
  let sumDebit = 0
  let sumCredit = 0
  let lastSheetBalance = null
  const categories = new Map()

  for (const { rowNumber, cells } of mutasiRows) {
    if (rowNumber === 1) continue
    const description = String(cells.A ?? '').trim()
    const category = String(cells.B ?? '').trim() || 'Lainnya'
    const proofRaw = String(cells.C ?? '').trim()
    const colD = toNumber(cells.D)
    const colCNum = isNumericString(proofRaw) ? toNumber(proofRaw) : 0
    const debit = colD > 0 ? colD : colCNum
    const credit = toNumber(cells.E)
    const proofRef = proofRaw && !isNumericString(proofRaw) ? proofRaw : ''
    const balanceVal = cells.F !== undefined && cells.F !== '' ? toNumber(cells.F) : null
    const dateIso = excelSerialToIso(cells.G) || lastValidDate
    const paidBy = String(cells.H ?? '').trim()
    const notes = String(cells.I ?? '').trim()

    if (!description && debit === 0 && credit === 0) continue
    if (excelSerialToIso(cells.G)) lastValidDate = dateIso

    sumDebit += debit
    sumCredit += credit
    if (balanceVal !== null) lastSheetBalance = balanceVal
    categories.set(category, (categories.get(category) ?? 0) + 1)

    entries.push({
      docId: `gsheet-mutasi-${String(rowNumber).padStart(4, '0')}`,
      sourceKey: `gsheet:mutasi-row-${String(rowNumber).padStart(4, '0')}`,
      date: dateIso,
      description: description || category,
      category,
      debit,
      credit,
      paidBy,
      notes,
      proofRef,
      source: 'GSHEET_MIGRATION',
      applicationDocId: null,
      paymentId: null,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
      createdBy: 'migration-script',
    })
  }

  console.log('\n--- Mutasi Summary ---')
  console.log(`Parsed entries: ${entries.length}`)
  console.log(`Date range: ${entries[0]?.date} -> ${entries[entries.length - 1]?.date}`)
  console.log(`Total DEBIT:  Rp${sumDebit.toLocaleString('id-ID')}`)
  console.log(`Total KREDIT: Rp${sumCredit.toLocaleString('id-ID')}`)
  console.log(`Computed Net: Rp${(sumDebit - sumCredit).toLocaleString('id-ID')}`)
  console.log(
    `Last Sheet F (Saldo): ${lastSheetBalance !== null ? `Rp${lastSheetBalance.toLocaleString('id-ID')}` : '—'}`,
  )
  console.log(
    'Categories:',
    Object.fromEntries([...categories.entries()].sort((a, b) => b[1] - a[1])),
  )

  const neracaRows = neracaSheet
    ? parseRows(await zip.file(neracaSheet.file).async('string'), ss)
        .filter((r) => r.rowNumber > 1 && (r.cells.A || r.cells.F))
        .map((r) => ({
          aktivaLabel: String(r.cells.A ?? '').trim(),
          aktiva2026: r.cells.B !== undefined && r.cells.B !== '' ? toNumber(r.cells.B) : null,
          aktiva2025: r.cells.C !== undefined && r.cells.C !== '' ? toNumber(r.cells.C) : null,
          aktiva2024: r.cells.D !== undefined && r.cells.D !== '' ? toNumber(r.cells.D) : null,
          aktivaNote: String(r.cells.E ?? '').trim(),
          pasivaLabel: String(r.cells.F ?? '').trim(),
          pasiva2026: r.cells.G !== undefined && r.cells.G !== '' ? toNumber(r.cells.G) : null,
          pasiva2025: r.cells.H !== undefined && r.cells.H !== '' ? toNumber(r.cells.H) : null,
          pasiva2024: r.cells.I !== undefined && r.cells.I !== '' ? toNumber(r.cells.I) : null,
          pasivaNote: String(r.cells.J ?? '').trim(),
        }))
    : []
  console.log(`Neraca snapshot rows: ${neracaRows.length}`)

  if (!applyMode) {
    console.log('\nDry-run finished. Run with --apply to write to Firestore.')
    return
  }

  const db = initDb()
  const BATCH_SIZE = 400
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = db.batch()
    for (const entry of entries.slice(i, i + BATCH_SIZE)) {
      const { docId, ...data } = entry
      batch.set(
        db.collection('vkbLedger').doc(docId),
        {
          ...data,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
    }
    await batch.commit()
    console.log(`Committed ${Math.min(i + BATCH_SIZE, entries.length)} / ${entries.length}`)
  }

  await db.collection('vkbSnapshots').doc('neraca-pt-vkb').set({
    title: 'Neraca PT VKB (Snapshot GSheet)',
    sourceFileId: sheetFileId,
    rows: neracaRows,
    updatedAt: FieldValue.serverTimestamp(),
  })
  console.log('Saved vkbSnapshots/neraca-pt-vkb')
  console.log('Migration complete.')
}

main().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
