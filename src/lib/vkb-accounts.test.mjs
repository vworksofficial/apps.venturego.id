import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  parseBankAmount,
  parseBankDate,
  parseBankStatement,
  suggestBankCategory,
} from './bank-statement.ts'
import {
  computeVkbAccountPeriod,
  computeVkbBalance,
  computeVkbCategoryNet,
  computeVkbIncomeStatement,
  normalizeVkbCategory,
} from './vkb-finance.ts'

const row = (date, category, debit, credit, extra = {}) => ({
  id: `${date}${category}${debit}${credit}`,
  date,
  category,
  debit,
  credit,
  description: '',
  voidedAt: null,
  ...extra,
})

test('nominal dan tanggal mutasi bank', () => {
  for (const [input, expected] of [
    ['1.234.567,89', 1234567.89],
    ['1,234,567.89', 1234567.89],
    ['1.000', 1000],
    ['Rp 4.000.000', 4_000_000],
    ['0.00', 0],
    ['', 0],
    ['abc', null],
  ])
    assert.equal(parseBankAmount(input), expected, input)
  for (const input of ['31/12/26', '31-12-2026 10:20:30', '2026-12-31', '31 Des 2026', '31-Dec-26'])
    assert.equal(parseBankDate(input), '2026-12-31', input)
  assert.equal(parseBankDate('31/02/2026'), '')
})

test('CSV bank: debet = keluar, terbaru di atas dibalik', () => {
  const result = parseBankStatement(
    'BRI;;;;\nTanggal;Uraian;Debet;Kredit;Saldo\n03/12/2026;"Biaya; adm";5.000,00;0,00;1.095.000,00\n02/12/2026;Masuk;0,00;100.000,00;1.100.000,00\nTotal;;5.000,00;100.000,00;\n',
  )
  assert.equal(result.opening, 1_000_000)
  assert.equal(result.closing, 1_095_000)
  assert.equal(result.breaks, 0)
  assert.deepEqual(
    result.rows.map((r) => [r.date, r.description, r.moneyIn, r.moneyOut]),
    [
      ['2026-12-02', 'Masuk', 100_000, 0],
      ['2026-12-03', 'Biaya; adm', 0, 5_000],
    ],
  )
})

test('arah terbalik dikenali dari kolom saldo', () => {
  const result = parseBankStatement(
    'Tanggal\tKeterangan\tDebit\tKredit\tSaldo\n01/12/2026\tA\t100\t0\t100\n02/12/2026\tB\t50\t0\t150\n',
  )
  assert.equal(result.breaks, 0)
  assert.equal(computeTotal(result.rows), 150)
})
const computeTotal = (rows) => rows.reduce((sum, r) => sum + r.moneyIn - r.moneyOut, 0)

test('teks PDF, baris tak terbaca dilaporkan, saldo putus dihitung', () => {
  const result = parseBankStatement(
    '01/12/26 08:00:01 TRANSFER A 888 0.00 500,000.00 1,500,000.00\n02/12/26 09:00:00 baris terpotong\n03/12/26 08:00:01 TRANSFER B 888 100,000.00 0.00 1,300,000.00\n',
  )
  assert.equal(result.rows.length, 2)
  assert.equal(result.skipped.length, 1)
  assert.equal(result.breaks, 1)
  assert.equal(parseBankStatement('halo'), null)
})

test('uang masuk tak jelas tidak ditebak sebagai pendapatan', () => {
  assert.equal(suggestBankCategory('TRSF DARI BUDI', 100), 'Belum Dikategorikan')
  assert.equal(suggestBankCategory('GAJI DES', 0), 'Pembayaran Karyawan')
  assert.equal(suggestBankCategory('BIAYA ADM', 0), 'Biaya Transfer')
})

test('titipan, pindah, dan saldo awal tidak masuk laba rugi', () => {
  const entries = [
    row('2026-01-01', 'Saldo Awal', 1000, 0),
    row('2026-02-01', 'Titipan Transfer', 500, 0),
    row('2026-02-02', 'Titipan Transfer', 0, 300),
    row('2026-02-03', 'Pindah Antar Rekening', 50, 0),
    row('2026-02-04', 'Belum Dikategorikan', 70, 0),
    row('2026-02-05', 'Pendapatan Proyek', 900, 0),
    row('2026-02-06', 'Pembayaran Karyawan', 0, 400),
    row('2026-02-07', 'Pendapatan Proyek', 9999, 0, { voidedAt: 'x' }),
  ]
  const report = computeVkbIncomeStatement(entries, '2026')
  assert.equal(report.labaBersih, 500)
  assert.equal(report.belumDikategorikan, 1)
  assert.equal(report.arusKasBersih, computeVkbBalance(entries))
  assert.equal(computeVkbCategoryNet(entries, 'Titipan Transfer'), 200)
  const period = computeVkbAccountPeriod(entries, '2026-02-02', '2026-02-05')
  assert.deepEqual(period, {
    opening: 1500,
    moneyIn: 970,
    moneyOut: 300,
    transferIn: 50,
    transferOut: 0,
    closing: 2220,
  })
  assert.equal(period.closing, computeVkbBalance(entries, '2026-02-05'))
})

test('kategori lama tetap dibaca sama', () => {
  assert.equal(normalizeVkbCategory('biaya transfer bank'), 'Biaya Transfer')
  assert.equal(normalizeVkbCategory('ANGSURAN'), 'Angsuran')
  assert.equal(normalizeVkbCategory('titipan transfer'), 'Titipan Transfer')
})
