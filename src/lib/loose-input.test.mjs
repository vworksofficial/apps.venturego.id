import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextRupiahDraft, normalizePhoneId, parseRupiahLoose } from './loose-input.ts'

const type = (text, start = '') =>
  [...text].reduce((draft, char) => nextRupiahDraft(draft, draft + char), start)

test('nominal yang jelas terbaca', () => {
  for (const [input, expected] of [
    ['1250000', 1_250_000],
    ['1.250.000', 1_250_000],
    ['1,250,000', 1_250_000],
    ['Rp 1.250.000', 1_250_000],
    ['Rp. 1.250.000,00', 1_250_000],
    ['IDR 5,000,000.00', 5_000_000],
    ['1,5jt', 1_500_000],
    ['1.5 juta', 1_500_000],
    ['500rb', 500_000],
    ['750K', 750_000],
    ['1.250rb', 1_250_000],
    ['1,25 miliar', 1_250_000_000],
    ['0', 0],
  ])
    assert.equal(parseRupiahLoose(input), expected, input)
})

test('nominal kosong, salah, atau bermakna ganda ditolak', () => {
  for (const input of [
    '',
    'abc',
    '12a34',
    '1.25',
    '1.250.00',
    '1250.50',
    '2M',
    '1,2,3',
    '-5000',
    '9999miliar',
  ])
    assert.equal(parseRupiahLoose(input), null, input)
})

test('titik ribuan mengikuti ketikan', () => {
  assert.equal(type('1250000'), '1.250.000')
  assert.equal(nextRupiahDraft('1.250.000', '1.250.00'), '125.000')
  assert.equal(nextRupiahDraft('1.250', '1.25'), '125')
  assert.equal(nextRupiahDraft('', '0500'), '500')
  assert.equal(parseRupiahLoose(type('1.5jt')), 1_500_000)
  assert.equal(parseRupiahLoose(type('1,5jt')), 1_500_000)
  assert.equal(parseRupiahLoose(type('1250rb')), 1_250_000)
  assert.equal(parseRupiahLoose(type('Rp 1.250.000')), 1_250_000)
})

test('nomor WhatsApp dirapikan', () => {
  for (const input of ['0812-3456-7890', '+62 812 3456 7890', '812 3456 7890', '62 0812 3456 7890'])
    assert.equal(normalizePhoneId(input), '6281234567890', input)
  assert.equal(normalizePhoneId('+81 90 1234 5678'), '819012345678')
  assert.equal(normalizePhoneId(''), '')
})
