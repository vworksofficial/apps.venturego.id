import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  computeAnnualReport,
  createContractFinder,
  findAnnualIssues,
  mergeContracts,
  simulateDistribution,
  taxSchemesFor,
} from './vkb-annual.ts'

const row = (date, category, debit, credit, description = '', extra = {}) => ({
  date,
  category,
  debit,
  credit,
  description,
  paidBy: '',
  applicationDocId: null,
  voidedAt: null,
  ...extra,
})
const contracts = [
  { id: 'a', label: 'Angsuran Budi Santoso', name: 'Budi Santoso', cost: 30_000, total: 40_000 },
  {
    id: 'b',
    label: 'Angsuran Budi Santoso Usaha',
    name: 'Budi Santoso',
    cost: 10_000,
    total: 15_000,
  },
]
const entries = [
  row('2025-01-01', 'Investasi', 50_000, 0, 'Investasi X'),
  row('2025-02-01', 'Pencairan', 0, 30_000),
  row('2025-06-01', 'Angsuran', 4_000, 0, 'Angsuran Budi Santoso'),
  row('2025-07-10', 'Aset Tetap', 0, 4_800, 'Laptop'),
  row('2025-12-31', 'Dividen Pemilik', 0, 100),
  row('2026-03-01', 'Angsuran', 8_000, 0, 'Angsuran Budi'),
  row('2026-03-02', 'Angsuran', 500, 0, 'Angsuran Orang Lain'),
  row('2026-04-01', 'Operation Cost', 0, 600),
  row('2026-04-02', 'Operation Cost', 100, 0, 'Pengembalian'),
  row('2026-05-01', 'Gaji & Jasa Pengurus', 0, 200),
  row('2026-06-01', 'Titipan Transfer', 300, 0),
  row('2026-07-01', 'Tax', 0, 50),
  row('2026-08-01', 'Investasi', 9_999, 0, '', { voidedAt: 'x' }),
  row('2027-01-01', 'Angsuran', 4_000, 0, 'Angsuran Budi Santoso'),
]
const balanced = (r) => assert.ok(Math.abs(r.assets - r.liabilities - r.equity) < 0.01, `${r.year}`)

test('hanya margin yang menjadi laba; modal kembali mengurangi piutang', () => {
  const r = computeAnnualReport(entries, contracts, 2026, '2027-01-02')
  assert.equal(r.lines.margin, 2_000)
  assert.equal(r.lines.operasional, 500)
  assert.equal(r.lines.penyusutan, 1_200)
  assert.equal(r.profitBeforeTax, 2_000 - 500 - 200 - 1_200)
  assert.equal(r.profit, 50)
  assert.equal(r.receivable, 30_000 - 3_000 - 6_000)
  assert.deepEqual(r.unmatched, [{ label: 'Angsuran Orang Lain', amount: 500 }])
  assert.equal(r.marginOutstanding, 28_000 / 4)
  assert.deepEqual(r.guessed, [{ label: 'Angsuran Budi', contract: 'Angsuran Budi Santoso' }])
})

test('neraca seimbang dan laba ditahan bersambung antar tahun', () => {
  const years = [2025, 2026, 2027].map((y) =>
    computeAnnualReport(entries, contracts, y, '2027-01-02'),
  )
  years.forEach(balanced)
  assert.equal(years[0].dividends, 100)
  assert.equal(years[0].retained, 1_000 - 600 - 100)
  assert.equal(years[1].retainedBefore, years[0].retained)
  assert.equal(years[2].retainedBefore, years[1].retained)
  assert.equal(years[2].asOf, '2027-01-02')
})

test('kontrak ganda yang marginnya beda tidak ditebak', () => {
  const find = createContractFinder(contracts)
  const of = (description, paidBy = '', applicationDocId = null) =>
    find(row('2026-01-01', 'Angsuran', 1, 0, description, { paidBy, applicationDocId }))?.id ?? null
  assert.equal(of('Angsuran Budi Santoso'), 'a')
  assert.equal(of('angsuran budi santoso  usaha'), 'b')
  assert.equal(of('apa saja', '', 'b'), 'b')
  assert.equal(of('Cicilan', 'Budi Santoso'), 'a')
  assert.equal(of('Angsuran B'), null)
  const twin = createContractFinder([...contracts, { ...contracts[0], id: 'c', cost: 20_000 }])
  assert.equal(twin(row('2026-01-01', 'Angsuran', 1, 0, 'Angsuran Budi Santoso')), null)
})

test('simulasi dividen dibatasi laba ditahan dan kas', () => {
  const r = { ...computeAnnualReport([], [], 2026, '2027-01-02') }
  Object.assign(r, { profitBeforeTax: 1_000, retained: 1_000, cash: 500, held: 100 })
  const s = simulateDistribution(r, 'reduced', 100)
  assert.equal(s.taxDue, 110)
  assert.equal(s.distributable, 890)
  assert.equal(s.payout, 290)
  assert.ok(s.limitedByCash)
  assert.equal(s.retainedAfter, 600)
  assert.equal(simulateDistribution(r, 'reduced', 10, 390).payout, 50)
  assert.deepEqual(taxSchemesFor(2026), ['reduced', 'normal'])
  assert.equal(taxSchemesFor(2025)[0], 'final')
  assert.equal(simulateDistribution({ ...r, retained: -5 }, 'normal', 50).payout, 0)
})

test('arus kas sama dengan perubahan kas, dan hal yang belum beres terdeteksi', () => {
  const entries = [
    row('2025-01-02', 'Modal Pemilik', 12_500_000, 0),
    row('2026-01-02', 'Investasi', 500_000, 0),
    row('2026-01-03', 'Pencairan', 0, 30_000),
    row('2026-02-03', 'Angsuran', 40_000, 0, 'Angsuran Budi Santoso'),
    row('2026-03-03', 'Operation Cost', 0, 2_000),
    row('2026-03-04', 'Kategori Asing', 700, 300),
    row('2026-03-05', 'Aset Tetap', 0, 4_800),
    row('2026-03-06', 'Tax', 0, 100),
    row('2026-03-07', 'Dividen Pemilik', 0, 50),
    row('2026-03-08', 'Titipan Transfer', 900, 400),
    row('2026-03-09', 'Interest on Account', 20, 0),
  ]
  const r = computeAnnualReport(entries, contracts, 2026, '2027-01-02')
  const flow = Object.values(r.cashFlow).reduce((a, b) => a + b, 0)
  assert.equal(r.cashBefore + flow, r.cash)
  assert.equal(r.cashFlow.beban, -2_300)
  const account = { name: 'A', count: 1, book: 10, bank: { balance: 10, date: '2026-12-31' } }
  assert.deepEqual(findAnnualIssues(r, [account], true), [])
  assert.equal(findAnnualIssues(r, [{ ...account, book: 15 }], true).length, 1)
  assert.equal(findAnnualIssues(r, [{ ...account, count: 0 }], false).length, 2)
})

test('kontrak tab Asset diutamakan dan nama yang disingkat tetap cocok', () => {
  const app = [
    { id: 'x', label: 'Angsuran Akhmad Budi P', name: 'Akhmad Budi P', cost: 90, total: 0 },
    { id: 'y', label: 'Angsuran Citra Dewi', name: 'Citra Dewi', cost: 60, total: 80 },
  ]
  const merged = mergeContracts(app, [
    { label: 'angsuran akhmad budi p', cost: 75, total: 100 },
    { label: 'Eka Fajar', cost: 50, total: 100 },
  ])
  assert.equal(merged.length, 3)
  assert.deepEqual([merged[0].id, merged[0].cost, merged[0].total], ['x', 75, 100])
  const find = createContractFinder(merged)
  assert.equal(find(row('2026-01-01', 'Angsuran', 1, 0, 'Angsuran Ahmad Budi Prasetyo'))?.id, 'x')
  assert.equal(find(row('2026-01-01', 'Angsuran', 1, 0, 'Angsuran Ahmad Budi Santoso')), null)
  assert.equal(
    find(row('2026-01-01', 'Angsuran', 1, 0, 'Angsuran Eka', { paidBy: 'Eka Fajar' }))?.id,
    'sheet:Eka Fajar',
  )
})

test('satu nama dengan dua akad: tautan akad didahulukan, sisanya ikut tab Asset', () => {
  const label = 'Angsuran Gita Hadi'
  const find = createContractFinder(
    mergeContracts(
      [
        { id: 'lama', label, name: 'Gita Hadi', cost: 80, total: 100 },
        { id: 'baru', label, name: 'Gita Hadi', cost: 50, total: 100 },
      ],
      [{ label, cost: 70, total: 100 }],
    ),
  )
  assert.equal(
    find(row('2026-01-01', 'Angsuran', 1, 0, label, { applicationDocId: 'baru' }))?.cost,
    50,
  )
  assert.equal(find(row('2026-01-01', 'Angsuran', 1, 0, label))?.cost, 70)
})
