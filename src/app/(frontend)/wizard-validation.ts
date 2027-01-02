/**
 * Aturan tiap langkah formulir pengajuan. Modul murni: tanpa React dan tanpa jaringan, sehingga bisa
 * diuji dengan `npm test`. Kuncinya nama kolom, isinya cara memperbaiki. Objek kosong = boleh lanjut.
 * Validasi server di actions.ts dan dashboard/actions.ts tetap berlaku.
 */
import type { AlumniBusinessSector, ItemProcurementPlan } from '@/lib/murabahah-financing'
import type { ApplicationInput } from './actions'

export type FieldErrors = Record<string, string>

export type AlumniWizardForm = {
  businessName: string
  businessSector: AlumniBusinessSector
  businessAddress: string
  businessCity: string
  businessProvince: string
  businessDescription: string
  items: ItemProcurementPlan[]
  requestedAmount: string
  downPaymentAmount: string
  tenorMonths: number
  phone: string
  disbursementBankName: string
  disbursementBankAccount: string
  disbursementAccountHolder: string
  understandsMurabahah: boolean
  acceptsDataProcessing: boolean
}

export const ALUMNI_ONLY_MESSAGE =
  'Program Modal Usaha Alumni hanya tersedia bagi alumni yang telah melunasi program sebelumnya.'

const UNREADABLE = 'Nominal belum terbaca. Ketik angkanya, misalnya 1.250.000.'
const MONTHS =
  'januari februari maret april mei juni juli agustus september oktober november desember'.split(
    ' ',
  )

const isPhone = (value: string) => /^([+]?62|0)[0-9]{8,14}$/.test(value.replace(/[\s-]/g, ''))
const isAccountNumber = (value: string) => /^\d{6,30}$/.test(value)
const isMonths = (value: string) =>
  /^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= 60

export const isIndonesianDate = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (!match) return false
  const month = MONTHS.indexOf(match[2].toLowerCase())
  if (month < 0) return false
  const date = new Date(Number(match[3]), month, Number(match[1]))
  return (
    date.getFullYear() === Number(match[3]) &&
    date.getMonth() === month &&
    date.getDate() === Number(match[1])
  )
}

/**
 * Nomor yang belum diterima tetapi jelas maksudnya ("812 3456 7890", "(0812) 3456.7890",
 * "62 0812…") dirapikan menjadi "08…". Nomor yang sudah sah atau tidak jelas dibiarkan.
 */
export const tidyPhone = (raw: string) => {
  const text = raw.trim()
  if (isPhone(text) && !text.replace(/\D/g, '').startsWith('620')) return raw
  if (!/^[\d\s().+-]+$/.test(text)) return raw
  const digits = text.replace(/\D/g, '')
  const candidate = digits.startsWith('620')
    ? digits.slice(2)
    : digits.startsWith('8') && !text.startsWith('+')
      ? `0${digits}`
      : digits
  return isPhone(candidate) ? candidate : raw
}

const phoneError = (value: string) =>
  !value.trim()
    ? 'Isi nomor WhatsApp yang aktif.'
    : isPhone(value)
      ? ''
      : 'Nomor belum sesuai. Tulis nomor Indonesia, misalnya 081234567890.'

const accountError = (value: string) =>
  !value
    ? 'Isi nomor rekening.'
    : isAccountNumber(value)
      ? ''
      : 'Nomor rekening harus 6 sampai 30 digit. Periksa lagi di buku tabungan.'

/** Buang kolom yang tidak bermasalah. */
const only = (entries: [string, string | false | undefined][]): FieldErrors =>
  Object.fromEntries(entries.filter((entry): entry is [string, string] => !!entry[1]))

/** Full Cover dan Dana Keberangkatan. */
export function checkApplicationStep(
  step: number,
  form: ApplicationInput,
  context: {
    ktpMissing: boolean
    financingAmountValid: boolean
    unreadable: Record<string, boolean>
  },
): FieldErrors {
  const departure = form.product === 'DEPARTURE_BRIDGING'
  const text = (value?: string) => (value ?? '').trim()
  if (step === 2)
    return only([
      [
        'trainingCompleted',
        departure &&
          !form.trainingCompleted &&
          'Dana Keberangkatan mensyaratkan pelatihan sudah selesai. Centang bila sudah, atau kembali dan pilih Full Cover.',
      ],
    ])
  if (step === 3)
    return only([
      ['ktp', context.ktpMissing && 'Unggah scan KTP dulu (PDF, JPG, atau PNG).'],
      ['applicantName', !text(form.applicantName) && 'Isi nama lengkap sesuai KTP.'],
      ['guardianName', !text(form.guardianName) && 'Isi nama orang tua atau wali.'],
      ['phone', phoneError(form.phone)],
      ['birthPlace', !text(form.birthPlace) && 'Isi kota atau kabupaten tempat lahir.'],
      [
        'birthDate',
        !text(form.birthDate)
          ? 'Pilih tanggal lahir.'
          : !isIndonesianDate(form.birthDate) &&
            'Tanggal belum sesuai. Pilih lagi, misalnya 12 Februari 2000.',
      ],
      ['idCardAddress', !text(form.idCardAddress) && 'Isi alamat sesuai KTP.'],
      [
        'domicileAddress',
        !form.domicileSameAsIdCard &&
          !text(form.domicileAddress) &&
          'Isi alamat korespondensi, atau aktifkan "sama dengan KTP" di atas.',
      ],
    ])
  if (step === 4)
    return only([
      ['lpkName', !text(form.lpkName) && 'Isi nama LPK.'],
      ...(departure
        ? ([
            ['outstandingLPKAmount', context.unreadable.outstandingLPKAmount && UNREADABLE],
            [
              'financingAmount',
              !context.financingAmountValid && 'Pilih nilai pembiayaan untuk negara tujuan ini.',
            ],
          ] as [string, string | false][])
        : ([
            [
              'languageTrainingMonths',
              !isMonths(form.languageTrainingMonths) && 'Isi 1 sampai 60 bulan.',
            ],
            [
              'skillTrainingMonths',
              !isMonths(form.skillTrainingMonths) && 'Isi 1 sampai 60 bulan.',
            ],
            [
              'fullCoverInvoiceAmount',
              context.unreadable.fullCoverInvoiceAmount
                ? UNREADABLE
                : !(Number(form.fullCoverInvoiceAmount) > 0) &&
                  'Isi nominal tagihan dari LPK, lebih dari Rp0.',
            ],
          ] as [string, string | false][])),
    ])
  if (step === 5)
    return only([
      ['personalBankName', !text(form.personalBankName) && 'Isi nama bank pribadi.'],
      ['personalBankAccountNumber', accountError(form.personalBankAccountNumber ?? '')],
      [
        'personalBankAccountName',
        !text(form.personalBankAccountName) && 'Isi nama pemilik sesuai buku tabungan.',
      ],
      ['lpkBankName', !text(form.lpkBankName) && 'Isi nama bank LPK.'],
      ['lpkBankAccountNumber', accountError(form.lpkBankAccountNumber ?? '')],
      [
        'lpkBankAccountName',
        !text(form.lpkBankAccountName) && 'Isi nama pemilik sesuai buku tabungan LPK.',
      ],
    ])
  if (step === 6)
    return only([
      ['understandsWakalah', !form.understandsWakalah && 'Baca lalu centang pernyataan akad ini.'],
      ['acceptsDataProcessing', !form.acceptsDataProcessing && 'Centang persetujuan data ini.'],
    ])
  return {}
}

/** Modal Usaha Alumni. */
export function checkAlumniStep(
  step: number,
  form: AlumniWizardForm,
  context: { eligible: boolean; unreadable: Record<string, boolean> },
): FieldErrors {
  if (step === 1) return only([['product', !context.eligible && ALUMNI_ONLY_MESSAGE]])
  if (step === 2)
    return only([
      [
        'businessName',
        form.businessName.trim().length < 2 && 'Isi nama unit usaha, minimal 2 huruf.',
      ],
      [
        'businessAddress',
        form.businessAddress.trim().length < 5 && 'Isi alamat usaha lengkap dengan kecamatan.',
      ],
    ])
  if (step === 3) return only([['phone', phoneError(form.phone)]])
  if (step === 4) {
    const principal = Number(form.requestedAmount.replace(/\D/g, '')) || 0
    return only([
      ...form.items.flatMap((item, index): [string, string | false][] => [
        [
          `items.${index}.itemName`,
          item.itemName.trim().length < 3 && 'Isi nama barang, minimal 3 huruf.',
        ],
        [`items.${index}.quantity`, !(item.quantity ?? '').trim() && 'Isi jumlah dan satuannya.'],
        [
          `items.${index}.specification`,
          (item.specification ?? '').trim().length < 2 && 'Isi spesifikasi, merek, atau ukuran.',
        ],
        [
          `items.${index}.supplierName`,
          (item.supplierName ?? '').trim().length < 3 &&
            'Isi nama toko atau penjual, minimal 3 huruf.',
        ],
        [
          `items.${index}.estimatedCost`,
          context.unreadable[`items.${index}.estimatedCost`] && UNREADABLE,
        ],
      ]),
      [
        'requestedAmount',
        context.unreadable.requestedAmount
          ? UNREADABLE
          : (principal < 1_000_000 || principal > 100_000_000) &&
            'Isi pagu antara Rp1.000.000 dan Rp100.000.000.',
      ],
      ['downPaymentAmount', context.unreadable.downPaymentAmount && UNREADABLE],
    ])
  }
  if (step === 5) {
    const account = form.disbursementBankAccount.trim()
    return only([
      [
        'disbursementBankName',
        !!account &&
          !form.disbursementBankName.trim() &&
          'Isi nama bank untuk nomor rekening di bawah.',
      ],
      ['disbursementBankAccount', !!account && accountError(account)],
    ])
  }
  if (step === 6)
    return only([
      [
        'understandsMurabahah',
        !form.understandsMurabahah && 'Baca lalu centang pernyataan akad ini.',
      ],
      ['acceptsDataProcessing', !form.acceptsDataProcessing && 'Centang persetujuan data ini.'],
    ])
  return {}
}
