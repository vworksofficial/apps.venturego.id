import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkAlumniStep, checkApplicationStep, tidyPhone } from './wizard-validation.ts'

const context = { ktpMissing: false, financingAmountValid: true, unreadable: {} }
const form = {
  product: 'FULL_COVER',
  trainingCompleted: false,
  applicantName: 'Contoh',
  guardianName: 'Wali',
  phone: '0812-3456-7890',
  birthPlace: 'Salatiga',
  birthDate: '29 Februari 2000',
  idCardAddress: 'Jl. Contoh 1',
  domicileSameAsIdCard: true,
  domicileAddress: '',
  lpkName: 'LPK Contoh',
  languageTrainingMonths: '3',
  skillTrainingMonths: '60',
  fullCoverInvoiceAmount: '25000000',
  personalBankName: 'BCA',
  personalBankAccountNumber: '123456',
  personalBankAccountName: 'Contoh',
  lpkBankName: 'BRI',
  lpkBankAccountNumber: '1234567890',
  lpkBankAccountName: 'LPK Contoh',
  understandsWakalah: true,
  acceptsDataProcessing: true,
}
const alumni = {
  businessName: 'Toko',
  businessAddress: 'Jl. Contoh',
  phone: '+6281234567890',
  items: [
    {
      itemName: 'Mesin',
      quantity: '1',
      specification: 'XL',
      supplierName: 'Toko A',
      estimatedCost: 1,
    },
  ],
  requestedAmount: '1000000',
  downPaymentAmount: '0',
  disbursementBankName: '',
  disbursementBankAccount: '',
  understandsMurabahah: true,
  acceptsDataProcessing: true,
}
const keys = (errors) => Object.keys(errors).join()
const regular = (step, change = {}, more = {}) =>
  keys(checkApplicationStep(step, { ...form, ...change }, { ...context, ...more }))
const alum = (step, change = {}, more = {}) =>
  keys(checkAlumniStep(step, { ...alumni, ...change }, { eligible: true, unreadable: {}, ...more }))

test('isian lengkap boleh lanjut di semua langkah', () => {
  for (const step of [1, 2, 3, 4, 5, 6]) {
    assert.equal(regular(step), '', `reguler ${step}`)
    assert.equal(alum(step), '', `alumni ${step}`)
  }
})

test('aturan Full Cover dan Dana Keberangkatan', () => {
  const departure = { product: 'DEPARTURE_BRIDGING' }
  assert.equal(regular(2, departure), 'trainingCompleted')
  assert.equal(regular(2, { ...departure, trainingCompleted: true }), '')
  assert.equal(regular(3, {}, { ktpMissing: true }), 'ktp')
  assert.equal(regular(3, { applicantName: ' ', phone: '123' }), 'applicantName,phone')
  assert.equal(regular(3, { birthDate: '30 Februari 2000' }), 'birthDate')
  assert.equal(regular(3, { domicileSameAsIdCard: false }), 'domicileAddress')
  assert.equal(regular(4, { skillTrainingMonths: '61' }), 'skillTrainingMonths')
  assert.equal(regular(4, { fullCoverInvoiceAmount: '0' }), 'fullCoverInvoiceAmount')
  assert.equal(regular(4, departure, { financingAmountValid: false }), 'financingAmount')
  assert.equal(
    regular(4, departure, { unreadable: { outstandingLPKAmount: true } }),
    'outstandingLPKAmount',
  )
  assert.equal(regular(5, { lpkBankAccountNumber: '12345' }), 'lpkBankAccountNumber')
  assert.equal(regular(6, { understandsWakalah: false }), 'understandsWakalah')
})

test('aturan Modal Usaha Alumni', () => {
  assert.equal(alum(1, {}, { eligible: false }), 'product')
  assert.equal(alum(4, { requestedAmount: '999999' }), 'requestedAmount')
  assert.equal(alum(4, { requestedAmount: '100000001' }), 'requestedAmount')
  assert.equal(alum(4, { items: [{ ...alumni.items[0], itemName: 'ab' }] }), 'items.0.itemName')
  assert.equal(
    alum(4, {}, { unreadable: { 'items.0.estimatedCost': true } }),
    'items.0.estimatedCost',
  )
  assert.equal(
    alum(5, { disbursementBankAccount: '123' }),
    'disbursementBankName,disbursementBankAccount',
  )
})

test('nomor WhatsApp yang jelas dirapikan, yang tidak jelas dibiarkan', () => {
  assert.equal(tidyPhone('812 3456 7890'), '081234567890')
  assert.equal(tidyPhone('(0812) 3456.7890'), '081234567890')
  assert.equal(tidyPhone('62 0812 3456 7890'), '081234567890')
  for (const same of [
    '0812-3456-7890',
    '+62 812 3456 7890',
    '+81 90 1234 5678',
    '0812x',
    '',
    '812',
  ])
    assert.equal(tidyPhone(same), same)
})
