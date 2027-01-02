import 'server-only'

import { getFirebaseAuth, getFirebaseFirestore } from '@/lib/firebase-admin'
import type {
  AdminPaymentProofRecord,
  AdminPaymentRecord,
  FinancingApplicationRecord,
} from '@/lib/firebase-data'
import {
  VKB_OTHER_ACCOUNTS,
  type VkbBalanceSheetSnapshot,
  type VkbLedgerRecord,
  type VkbOtherAccounts,
} from '@/lib/vkb-finance'
import { buildVkbSampleLedger } from '@/lib/vkb-sample'

const toPlainValue = (value: unknown): unknown => {
  if (!value || typeof value !== 'object') return value
  if (typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toPlainValue)
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      toPlainValue(entry),
    ]),
  )
}

const toVkbLedgerRecord = (document: {
  id: string
  data: () => Record<string, unknown>
}): VkbLedgerRecord => {
  const data = toPlainValue(document.data()) as Record<string, unknown>
  return {
    id: document.id,
    date: typeof data.date === 'string' ? data.date : '',
    description: typeof data.description === 'string' ? data.description : '',
    category: typeof data.category === 'string' ? data.category : 'Lainnya',
    debit: typeof data.debit === 'number' && Number.isFinite(data.debit) ? data.debit : 0,
    credit: typeof data.credit === 'number' && Number.isFinite(data.credit) ? data.credit : 0,
    paidBy: typeof data.paidBy === 'string' ? data.paidBy : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    proofRef: typeof data.proofRef === 'string' ? data.proofRef : '',
    source:
      data.source === 'AUTO_INSTALLMENT' ||
      data.source === 'ADMIN_MANUAL' ||
      data.source === 'BANK_IMPORT'
        ? data.source
        : 'GSHEET_MIGRATION',
    sourceKey: typeof data.sourceKey === 'string' ? data.sourceKey : document.id,
    applicationDocId: typeof data.applicationDocId === 'string' ? data.applicationDocId : null,
    accountId: typeof data.accountId === 'string' ? data.accountId : undefined,
    transferGroupId: typeof data.transferGroupId === 'string' ? data.transferGroupId : null,
    paymentId: typeof data.paymentId === 'string' ? data.paymentId : null,
    sheetRowNumber:
      typeof data.sheetRowNumber === 'number' && Number.isInteger(data.sheetRowNumber)
        ? data.sheetRowNumber
        : null,
    voidedAt: typeof data.voidedAt === 'string' ? data.voidedAt : null,
    voidedBy: typeof data.voidedBy === 'string' ? data.voidedBy : null,
    voidReason: typeof data.voidReason === 'string' ? data.voidReason : null,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : null,
  }
}

export type AdminDashboardData = {
  applications: FinancingApplicationRecord[]
  payments: AdminPaymentRecord[]
  paymentProofs: AdminPaymentProofRecord[]
  vkbLedger: VkbLedgerRecord[]
  vkbNeracaSnapshot: VkbBalanceSheetSnapshot | null
  vkbOther: VkbOtherAccounts
  todayIso: string
}

export async function loadAdminDashboardData(): Promise<AdminDashboardData> {
  const db = getFirebaseFirestore()
  const [
    snapshot,
    paymentSnapshot,
    paymentProofSnapshot,
    vkbLedgerSnapshot,
    vkbNeracaDoc,
    vkbOtherSnapshot,
    vkbBankDoc,
    vkbAssetDoc,
  ] = await Promise.all([
    db.collection('applications').orderBy('createdAt', 'desc').limit(500).get(),
    db
      .collection('payments')
      .orderBy('createdAt', 'desc')
      .limit(500)
      .get()
      .catch(() => null),
    db
      .collection('paymentProofs')
      .where('status', '==', 'PENDING_REVIEW')
      .limit(500)
      .get()
      .catch(() => null),
    db
      .collection('vkbLedger')
      .orderBy('date', 'asc')
      .limit(2500)
      .get()
      .catch(() => null),
    db
      .collection('vkbSnapshots')
      .doc('neraca-pt-vkb')
      .get()
      .catch(() => null),
    db
      .collection('vkbLedgerLain')
      .orderBy('date', 'asc')
      .limit(5000)
      .get()
      .catch(() => null),
    db
      .collection('vkbSnapshots')
      .doc('saldo-bank')
      .get()
      .catch(() => null),
    db
      .collection('vkbSnapshots')
      .doc('asset-siswa')
      .get()
      .catch(() => null),
  ])

  const rawApplications = snapshot.docs.map((document) => {
    const data = toPlainValue(document.data()) as Record<string, unknown>
    const createdAt = typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString()
    return {
      ...data,
      id: document.id,
      createdAt,
    } as FinancingApplicationRecord
  })

  const uniqueUids = Array.from(
    new Set(
      rawApplications
        .map((app) => (typeof app.ownerFirebaseUid === 'string' ? app.ownerFirebaseUid.trim() : ''))
        .filter(Boolean),
    ),
  )
  const emailByUid = new Map<string, string>()
  if (uniqueUids.length > 0) {
    const auth = getFirebaseAuth()
    const chunks: string[][] = []
    for (let i = 0; i < uniqueUids.length; i += 100) {
      chunks.push(uniqueUids.slice(i, i + 100))
    }
    const results = await Promise.all(
      chunks.map((chunk) => auth.getUsers(chunk.map((uid) => ({ uid }))).catch(() => null)),
    )
    for (const res of results) {
      if (!res) continue
      for (const user of res.users) {
        if (user.email) emailByUid.set(user.uid, user.email)
      }
    }
  }

  const applications = rawApplications.map((app) => {
    const uid = typeof app.ownerFirebaseUid === 'string' ? app.ownerFirebaseUid.trim() : ''
    const pdEmail =
      app.personalDetails && typeof app.personalDetails.email === 'string'
        ? app.personalDetails.email.trim()
        : ''
    const resolvedEmail =
      (uid ? emailByUid.get(uid) : undefined) ||
      (typeof app.applicantEmail === 'string' && app.applicantEmail.trim()) ||
      pdEmail ||
      null
    return {
      ...app,
      applicantEmail: resolvedEmail,
    }
  })

  const payments: AdminPaymentRecord[] = (paymentSnapshot?.docs ?? []).map((document) => {
    const data = toPlainValue(document.data()) as Record<string, unknown>
    return {
      id: document.id,
      applicationDocId: typeof data.applicationDocId === 'string' ? data.applicationDocId : '',
      applicationId: typeof data.applicationId === 'string' ? data.applicationId : '',
      type: data.type === 'CUSTOM' ? 'CUSTOM' : 'INSTALLMENT',
      installmentNumber: Number.isInteger(data.installmentNumber)
        ? (data.installmentNumber as number)
        : null,
      amount:
        typeof data.amount === 'number' && Number.isSafeInteger(data.amount) ? data.amount : 0,
      description: typeof data.description === 'string' ? data.description : '',
      status:
        data.status === 'PAID' || data.status === 'EXPIRED' || data.status === 'FAILED'
          ? data.status
          : 'PENDING',
      invoiceUrl: typeof data.invoiceUrl === 'string' ? data.invoiceUrl : null,
      paidAt: typeof data.paidAt === 'string' ? data.paidAt : null,
      paidMethod: typeof data.paidMethod === 'string' ? data.paidMethod : null,
      paidChannel: typeof data.paidChannel === 'string' ? data.paidChannel : null,
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
    }
  })

  const paymentProofs: AdminPaymentProofRecord[] = (paymentProofSnapshot?.docs ?? []).flatMap(
    (document) => {
      const data = toPlainValue(document.data()) as Record<string, unknown>
      if (
        typeof data.applicationDocId !== 'string' ||
        typeof data.ownerFirebaseUid !== 'string' ||
        typeof data.applicantName !== 'string' ||
        !Number.isInteger(data.installmentNumber) ||
        !Number.isSafeInteger(data.amount) ||
        typeof data.fileName !== 'string' ||
        typeof data.mimeType !== 'string'
      ) {
        return []
      }
      return [
        {
          id: document.id,
          applicationDocId: data.applicationDocId,
          ownerFirebaseUid: data.ownerFirebaseUid,
          applicantName: data.applicantName,
          installmentNumber: Number(data.installmentNumber),
          amount: Number(data.amount),
          originalAmount: Number.isSafeInteger(data.originalAmount)
            ? Number(data.originalAmount)
            : null,
          status: 'PENDING_REVIEW' as const,
          fileName: data.fileName,
          mimeType: data.mimeType,
          size: Number.isSafeInteger(data.size) ? Number(data.size) : 0,
          submittedAt: typeof data.submittedAt === 'string' ? data.submittedAt : '',
          transferDate:
            typeof data.transferDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.transferDate)
              ? data.transferDate
              : null,
          submissionSource: data.submissionSource === 'ADMIN_MANUAL' ? 'ADMIN_MANUAL' : 'APPLICANT',
          submittedByAdminEmail:
            typeof data.submittedByAdminEmail === 'string' ? data.submittedByAdminEmail : null,
          adminNote: typeof data.adminNote === 'string' ? data.adminNote : null,
        },
      ]
    },
  )

  const vkbLedger = (vkbLedgerSnapshot?.docs ?? []).map(toVkbLedgerRecord)

  const neracaPlain = vkbNeracaDoc?.exists
    ? (toPlainValue(vkbNeracaDoc.data()) as Record<string, unknown>)
    : null
  const vkbNeracaSnapshot: VkbBalanceSheetSnapshot | null = neracaPlain
    ? {
        id: vkbNeracaDoc!.id,
        title:
          typeof neracaPlain.title === 'string'
            ? neracaPlain.title
            : 'Neraca PT VKB (Snapshot GSheet)',
        updatedAt: typeof neracaPlain.updatedAt === 'string' ? neracaPlain.updatedAt : null,
        rows: Array.isArray(neracaPlain.rows)
          ? (neracaPlain.rows as VkbBalanceSheetSnapshot['rows'])
          : [],
      }
    : null

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())

  const otherLedger = (vkbOtherSnapshot?.docs ?? []).map(toVkbLedgerRecord)
  // Versi uji coba memakai basis data yang sama, jadi contohnya hanya ditampilkan, tidak disimpan.
  const sample = process.env.VERCEL_ENV === 'preview' && otherLedger.length === 0
  const bankBalances: VkbOtherAccounts['bankBalances'] = {}
  for (const [accountId, value] of Object.entries(vkbBankDoc?.data() ?? {})) {
    if (typeof value?.balance === 'number' && typeof value?.date === 'string') {
      bankBalances[accountId] = { balance: value.balance, date: value.date }
    }
  }
  const vkbOther: VkbOtherAccounts = {
    ledger: sample ? buildVkbSampleLedger(VKB_OTHER_ACCOUNTS[0].id, todayIso) : otherLedger,
    bankBalances,
    sheetContracts: Array.isArray(vkbAssetDoc?.data()?.rows)
      ? (vkbAssetDoc!.data()!.rows as VkbOtherAccounts['sheetContracts'])
      : [],
    sample,
  }

  return {
    applications,
    payments,
    paymentProofs,
    vkbOther,
    vkbLedger,
    vkbNeracaSnapshot,
    todayIso,
  }
}
