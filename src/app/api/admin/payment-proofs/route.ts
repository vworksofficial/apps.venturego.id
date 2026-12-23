import { NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { getFirebaseFirestore } from '@/lib/firebase-admin'
import { getStaffSession } from '@/lib/firebase-session'
import { resolveInstallmentSchedule } from '@/lib/installment-schedule'
import {
  hasValidDocumentSignature,
  isAcceptedDocumentType,
  MAX_DOCUMENT_SIZE_BYTES,
  sanitizeUploadFileName,
} from '@/lib/documents'
import { ensureApplicationDriveFolder } from '@/lib/drive-folders'
import { GDriveError, deleteDriveFile, getOrCreateChildFolder, uploadDriveFile } from '@/lib/gdrive'

export const runtime = 'nodejs'
export const maxDuration = 60

const normalizeUploadMimeType = (file: File): string => {
  const raw = file.type.trim().toLowerCase()
  if (raw === 'image/jpg') return 'image/jpeg'
  if (isAcceptedDocumentType(raw)) return raw
  const ext = file.name.match(/\.([A-Za-z0-9]{1,8})$/)?.[1]?.toLowerCase()
  if (ext === 'pdf') return 'application/pdf'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  return raw
}

const errorResponse = (message: string, status = 400) =>
  NextResponse.json({ ok: false, message }, { status })

export async function POST(request: Request) {
  const staff = await getStaffSession()
  if (!staff) {
    return errorResponse('Sesi admin tidak valid atau telah berakhir.', 401)
  }

  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_DOCUMENT_SIZE_BYTES + 256_000) {
    return errorResponse('Ukuran bukti transaksi maksimal 10 MB.', 413)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return errorResponse('Form laporan pembayaran tidak valid.')
  }

  const applicationDocId = String(form.get('applicationDocId') ?? '').trim()
  const installmentNumber = Number(form.get('installmentNumber'))
  const amount = Number(form.get('amount'))
  const rawAdminNote = String(form.get('adminNote') ?? '').trim()
  const adminNote = rawAdminNote ? rawAdminNote.slice(0, 300) : ''
  const rawTransferDate = String(form.get('transferDate') ?? '').trim()
  let transferDate = ''
  if (rawTransferDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawTransferDate)) {
      return errorResponse('Format tanggal transfer tidak valid.')
    }
    const parsedDate = new Date(`${rawTransferDate}T00:00:00Z`)
    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== rawTransferDate
    ) {
      return errorResponse('Tanggal transfer tidak valid.')
    }
    transferDate = rawTransferDate
  }
  const file = form.get('file')

  if (!/^[A-Za-z0-9_-]{1,128}$/.test(applicationDocId)) {
    return errorResponse('Pilih siswa yang valid.')
  }
  if (!Number.isSafeInteger(installmentNumber) || installmentNumber < 1) {
    return errorResponse('Nomor angsuran tidak valid.')
  }
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1_000_000_000) {
    return errorResponse('Masukkan nominal transfer yang valid (minimal Rp1).')
  }
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return errorResponse('Pilih berkas bukti transaksi maksimal 10 MB.')
  }
  const mimeType = normalizeUploadMimeType(file)
  if (!isAcceptedDocumentType(mimeType)) {
    return errorResponse('Bukti harus berupa PDF, JPG, atau PNG.')
  }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch {
    return errorResponse('Berkas bukti pembayaran tidak dapat dibaca.')
  }
  if (!hasValidDocumentSignature(mimeType, bytes.subarray(0, 8))) {
    return errorResponse('Isi berkas tidak sesuai dengan format yang dipilih.')
  }

  let uploadedFileId = ''
  try {
    const db = getFirebaseFirestore()
    const applicationRef = db.collection('applications').doc(applicationDocId)
    const applicationSnapshot = await applicationRef.get()
    const application = applicationSnapshot.data()
    if (!applicationSnapshot.exists || !application) {
      return errorResponse('Data siswa tidak ditemukan.', 404)
    }
    if (application.status !== 'ACTIVE') {
      return errorResponse(
        'Laporan manual hanya tersedia untuk siswa berstatus Menunggu Bayar atau Siswa Aktif.',
        409,
      )
    }

    const plan =
      application.financialPlan && typeof application.financialPlan === 'object'
        ? (application.financialPlan as Record<string, unknown>)
        : {}
    const schedule = resolveInstallmentSchedule(application.product, plan, application.destination)
    const scheduledRow = schedule.find((entry) => entry.installment === installmentNumber)
    if (
      !scheduledRow ||
      !Number.isSafeInteger(Number(scheduledRow.amount)) ||
      scheduledRow.amount < 1
    ) {
      return errorResponse('Jadwal angsuran tidak valid untuk pembayaran ini.', 409)
    }

    const paymentsSnapshot = await db
      .collection('payments')
      .where('applicationDocId', '==', applicationDocId)
      .limit(200)
      .get()
    const paidInstallments = new Set<number>(
      Array.isArray(application.paidInstallments)
        ? application.paidInstallments.filter(
            (value): value is number => Number.isInteger(value) && Number(value) > 0,
          )
        : [],
    )
    const paymentRows = paymentsSnapshot.docs.map((payment) => payment.data())
    for (const payment of paymentRows) {
      if (payment.status === 'PAID') {
        const num = Number(payment.installmentNumber)
        if (Number.isInteger(num) && num > 0) paidInstallments.add(num)
      }
    }

    const totalPaid = paymentRows
      .filter((payment) => payment.status === 'PAID')
      .reduce(
        (sum, payment) => sum + (Number.isSafeInteger(payment.amount) ? payment.amount : 0),
        0,
      )

    const scheduleTotal = schedule.reduce((sum, row) => sum + row.amount, 0)
    const totalObligation =
      application.product === 'FULL_COVER'
        ? Number(plan.totalObligationIfCoe) || scheduleTotal || Number(plan.totalObligation)
        : Number(plan.totalObligation) || scheduleTotal

    const remainingObligation = Math.max(0, totalObligation - totalPaid)
    if (remainingObligation <= 0) {
      return errorResponse('Seluruh kewajiban angsuran siswa ini telah lunas.', 409)
    }
    if (amount > remainingObligation) {
      return errorResponse(
        `Nominal transfer (Rp${amount.toLocaleString('id-ID')}) melebihi sisa kewajiban angsuran (Rp${remainingObligation.toLocaleString('id-ID')}).`,
      )
    }

    const firstUnpaidInstallment = schedule.find(
      (entry) => !paidInstallments.has(entry.installment),
    )?.installment
    if (firstUnpaidInstallment !== installmentNumber) {
      return errorResponse('Laporan hanya dapat dibuat untuk angsuran yang sedang berjalan.', 409)
    }

    const existingProofs = await db
      .collection('paymentProofs')
      .where('applicationDocId', '==', applicationDocId)
      .limit(100)
      .get()
    const pendingProofExists = existingProofs.docs.some((document) => {
      const data = document.data()
      return data.status === 'PENDING_REVIEW'
    })
    if (pendingProofExists) {
      return errorResponse(
        'Siswa ini sudah memiliki bukti pembayaran yang sedang menunggu pemeriksaan.',
        409,
      )
    }

    const studentFolderId =
      typeof application.driveFolderId === 'string' && application.driveFolderId
        ? application.driveFolderId
        : await ensureApplicationDriveFolder(application)
    if (!application.driveFolderId) {
      await applicationRef.update({
        driveFolderId: studentFolderId,
        updatedAt: FieldValue.serverTimestamp(),
      })
    }
    const proofFolderId = await getOrCreateChildFolder(
      studentFolderId,
      'Bukti Transaksi Pembayaran',
    )
    const rawExtension = file.name.match(/\.[A-Za-z0-9]{1,8}$/)?.[0]?.toLowerCase() ?? ''
    const extension =
      rawExtension ||
      (mimeType === 'application/pdf' ? '.pdf' : mimeType === 'image/png' ? '.png' : '.jpg')
    const amountLabel = `Rp${amount.toLocaleString('id-ID')}`
    const fileDateLabel = transferDate || new Date().toISOString().slice(0, 10)
    const fileName = sanitizeUploadFileName(
      `Angsuran ${installmentNumber} - ${amountLabel} - ${fileDateLabel} - Manual Admin${extension}`,
    )
    const uploaded = await uploadDriveFile({
      parentFolderId: proofFolderId,
      fileName,
      mimeType,
      bytes,
    })
    uploadedFileId = uploaded.fileId

    const proofRef = db.collection('paymentProofs').doc()
    const submittedAt = new Date().toISOString()
    await proofRef.set({
      applicationDocId,
      applicationId: application.applicationId,
      ownerFirebaseUid:
        typeof application.ownerFirebaseUid === 'string' ? application.ownerFirebaseUid : '',
      applicantName: application.applicantName,
      installmentNumber,
      amount,
      status: 'PENDING_REVIEW',
      fileId: uploaded.fileId,
      fileName,
      mimeType,
      size: uploaded.size,
      driveFolderId: proofFolderId,
      submittedAt,
      submissionSource: 'ADMIN_MANUAL',
      submittedByAdminEmail: staff.email ?? '',
      ...(transferDate ? { transferDate } : {}),
      ...(adminNote ? { adminNote } : {}),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    return NextResponse.json({ ok: true, id: proofRef.id, submittedAt })
  } catch (error) {
    console.error('[admin-payment-proofs] manual upload failed', error)
    if (uploadedFileId) await deleteDriveFile(uploadedFileId).catch(() => {})
    if (error instanceof GDriveError) {
      const status =
        error.code === 'NOT_CONFIGURED'
          ? 503
          : error.code === 'FORBIDDEN'
            ? 403
            : error.code === 'INVALID'
              ? 422
              : 502
      return errorResponse(error.message, status)
    }
    return errorResponse('Laporan pembayaran manual belum dapat disimpan. Silakan coba lagi.', 500)
  }
}
