'use client'

import { type ReactNode, useMemo, useState } from 'react'
import {
  type AnnualContract,
  type AnnualEntry,
  type AnnualReport,
  REQUIRED_RESERVE,
  TAX_SCHEMES,
  type TaxScheme,
  computeAnnualReport,
  simulateDistribution,
  taxSchemesFor,
} from '@/lib/vkb-annual'
import { FormSelect } from '../_components/form-select'

const money = (amount: number) => {
  const rounded = Math.round(amount)
  const text = `Rp${Math.abs(rounded).toLocaleString('id-ID')}`
  return rounded < 0 ? `(${text})` : text
}
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

type Line = {
  label: string
  value: (report: AnnualReport) => number
  kind?: 'head' | 'total'
  /** Disembunyikan bila nol di kedua tahun. */
  optional?: boolean
}

const PROFIT_LINES: Line[] = [
  { label: 'Margin jasa dari angsuran siswa', value: (r) => r.lines.margin },
  { label: 'Pendapatan proyek lain', value: (r) => r.lines.proyek, optional: true },
  { label: 'Bunga rekening', value: (r) => r.lines.bunga, optional: true },
  { label: 'Pendapatan lain', value: (r) => r.lines.pendapatanLain, optional: true },
  { label: 'Jumlah pendapatan', value: (r) => r.revenue, kind: 'total' },
  { label: 'Biaya operasional', value: (r) => -r.lines.operasional },
  { label: 'Gaji dan jasa pengurus', value: (r) => -r.lines.pengurus, optional: true },
  { label: 'Pembayaran karyawan', value: (r) => -r.lines.karyawan, optional: true },
  { label: 'Bagi hasil investor', value: (r) => -r.lines.bagiHasilInvestor },
  { label: 'Bagi hasil siswa', value: (r) => -r.lines.bagiHasilSiswa, optional: true },
  { label: 'Marketing', value: (r) => -r.lines.marketing, optional: true },
  { label: 'Biaya transfer bank', value: (r) => -r.lines.biayaTransfer, optional: true },
  { label: 'Penyusutan aset tetap', value: (r) => -r.lines.penyusutan, optional: true },
  { label: 'Beban lain', value: (r) => -r.lines.bebanLain, optional: true },
  { label: 'Jumlah beban', value: (r) => -r.expense, kind: 'total' },
  { label: 'Laba sebelum pajak', value: (r) => r.profitBeforeTax, kind: 'total' },
  { label: 'Pajak yang sudah dibayar', value: (r) => -r.lines.pajak },
  { label: 'Laba bersih', value: (r) => r.profit, kind: 'head' },
]

const ASSET_LINES: Line[] = [
  { label: 'Kas dan bank', value: (r) => r.cash },
  { label: 'Piutang siswa (modal yang belum kembali)', value: (r) => r.receivable },
  { label: 'Aset tetap setelah penyusutan', value: (r) => r.fixedAssets, optional: true },
  { label: 'Jumlah aset', value: (r) => r.assets, kind: 'head' },
]

const CLAIM_LINES: Line[] = [
  { label: 'Dana investor', value: (r) => r.investorFunds },
  { label: 'Titipan yang belum diteruskan', value: (r) => r.held, optional: true },
  { label: 'Angsuran yang belum terurai', value: (r) => r.unsplit, optional: true },
  { label: 'Transaksi belum dikategorikan', value: (r) => r.unsorted, optional: true },
  { label: 'Pindahan dari rekening lain', value: (r) => r.otherAccount, optional: true },
  { label: 'Jumlah kewajiban', value: (r) => r.liabilities, kind: 'total' },
  { label: 'Modal pemilik dan saldo awal', value: (r) => r.ownerCapital },
  { label: 'Laba ditahan awal tahun', value: (r) => r.retainedBefore },
  { label: 'Laba bersih tahun ini', value: (r) => r.profit },
  { label: 'Dividen tahun ini', value: (r) => -r.dividends, optional: true },
  { label: 'Jumlah ekuitas', value: (r) => r.equity, kind: 'total' },
  { label: 'Jumlah kewajiban dan ekuitas', value: (r) => r.liabilities + r.equity, kind: 'head' },
]

function Statement({
  title,
  note,
  lines,
  reports,
}: {
  title: string
  note: string
  lines: Line[]
  reports: AnnualReport[]
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <header className="border-b border-slate-100 px-4 py-3">
        <h3 className="text-xs font-bold text-slate-900">{title}</h3>
        <p className="text-[11px] text-slate-500">{note}</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-500">
              <th className="px-4 py-1.5">Akun</th>
              {reports.map((report) => (
                <th className="px-4 py-1.5 text-right" key={report.year}>
                  {report.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines
              .filter(
                (line) =>
                  !line.optional || reports.some((report) => Math.abs(line.value(report)) >= 1),
              )
              .map((line) => (
                <tr
                  className={
                    line.kind === 'head'
                      ? 'bg-blue-50 font-bold text-slate-900'
                      : line.kind === 'total'
                        ? 'bg-slate-50 font-bold text-slate-900'
                        : 'text-slate-700'
                  }
                  key={line.label}
                >
                  <td className="px-4 py-1.5">{line.label}</td>
                  {reports.map((report) => (
                    <td
                      className="whitespace-nowrap px-4 py-1.5 text-right tabular-nums"
                      key={report.year}
                    >
                      {money(line.value(report))}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-slate-600">{label}</dt>
      <dd className="whitespace-nowrap font-bold tabular-nums text-slate-900">{children}</dd>
    </div>
  )
}

export function AnnualReportPanel({
  entries,
  contracts,
  accountName,
  wholeCompany,
  todayIso,
}: {
  entries: AnnualEntry[]
  contracts: AnnualContract[]
  accountName: string
  wholeCompany: boolean
  todayIso: string
}) {
  const thisYear = Number(todayIso.slice(0, 4))
  // Di awal tahun yang dicari biasanya laporan tahun lalu.
  const [year, setYear] = useState(todayIso.slice(5, 7) <= '03' ? thisYear - 1 : thisYear)
  const [scheme, setScheme] = useState<TaxScheme | null>(null)
  const [percent, setPercent] = useState(30)
  const years = useMemo(() => {
    const first = entries.reduce(
      (min, entry) => (entry.voidedAt ? min : Math.min(min, Number(entry.date.slice(0, 4)) || min)),
      thisYear - 1,
    )
    return Array.from({ length: thisYear - first + 1 }, (_, index) => thisYear - index)
  }, [entries, thisYear])
  const reports = useMemo(
    () => [year, year - 1].map((y) => computeAnnualReport(entries, contracts, y, todayIso)),
    [entries, contracts, year, todayIso],
  )
  const report = reports[0]
  const schemes = taxSchemesFor(year)
  const activeScheme = scheme && schemes.includes(scheme) ? scheme : schemes[0]
  const plan = simulateDistribution(report, activeScheme, percent, REQUIRED_RESERVE)
  const running = report.asOf < `${year}-12-31`
  const gaps = report.unsplit + report.unsorted

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Laporan Tahunan {year} · {accountName}
          </h2>
          <p className="text-[11px] text-slate-500">
            {running ? `Tahun berjalan, sampai ${longDate(report.asOf)}` : 'Setahun penuh'}. Angka
            tahun lain yang sudah lewat tidak berubah kecuali mutasinya diubah.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-36">
            <FormSelect
              label="Tahun laporan"
              onChange={(value) => setYear(Number(value))}
              options={years.map((item) => ({ value: String(item), label: `Tahun ${item}` }))}
              value={String(year)}
            />
          </div>
          <button
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => window.print()}
            type="button"
          >
            Cetak
          </button>
        </div>
      </div>

      {(Math.abs(gaps) >= 1 || report.receivable < -1) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">
          <p className="font-bold">Laba ini belum final.</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {Math.abs(report.unsplit) >= 1 && (
              <li>
                Angsuran {money(report.unsplit)} belum bisa dipecah menjadi modal dan margin karena
                kontraknya tidak ditemukan, jadi belum dihitung sebagai laba.{' '}
                <details className="inline">
                  <summary className="inline cursor-pointer font-bold underline">
                    Lihat {report.unmatched.length} nama
                  </summary>
                  <span className="mt-1 block">
                    {report.unmatched
                      .map((item) => `${item.label}: ${money(item.amount)}`)
                      .join(' · ')}
                  </span>
                </details>{' '}
                Isi Total Kewajiban dan Plafon siswa itu di tab Asset GSheet, lalu tekan Sinkron
                GSheet.
              </li>
            )}
            {Math.abs(report.unsorted) >= 1 && (
              <li>Ada {money(report.unsorted)} yang belum dikategorikan.</li>
            )}
            {report.receivable < -1 && (
              <li>
                Piutang siswa minus: modal yang kembali lebih besar daripada pencairan yang
                tercatat. Periksa pencairan yang belum masuk buku.
              </li>
            )}
          </ul>
        </div>
      )}

      {report.guessed.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[11px] text-slate-700">
          <summary className="cursor-pointer font-semibold">
            {report.guessed.length} uraian angsuran dicocokkan dari nama yang mirip. Periksa apakah
            benar.
          </summary>
          <ul className="mt-2 space-y-1">
            {report.guessed.map((item) => (
              <li key={item.label}>
                {item.label} → {item.contract}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Statement
          lines={PROFIT_LINES}
          note="Modal yang kembali dari siswa tidak dihitung sebagai pendapatan."
          reports={reports}
          title="Laba rugi"
        />
        <div className="space-y-4">
          <Statement
            lines={ASSET_LINES}
            note={`Per ${longDate(report.asOf)}`}
            reports={reports}
            title="Neraca: aset"
          />
          <Statement
            lines={CLAIM_LINES}
            note="Dari mana aset itu dibiayai"
            reports={reports}
            title="Neraca: kewajiban dan ekuitas"
          />
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-[11px] shadow-xs">
        <h3 className="text-xs font-bold text-slate-900">Simulasi pembagian laba</h3>
        <p className="text-slate-500">
          Hanya hitungan, tidak mencatat apa pun. Penarikan laba yang sungguhan dicatat dengan
          kategori Dividen Pemilik.
        </p>
        <div className="mt-3 grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <div>
              <span className="mb-1 block font-bold text-slate-800">Skema pajak</span>
              <FormSelect
                label="Skema pajak"
                onChange={(value) => setScheme(value as TaxScheme)}
                options={schemes.map((value) => ({ value, label: TAX_SCHEMES[value] }))}
                value={activeScheme}
              />
            </div>
            <label className="block">
              <span className="mb-1 flex justify-between font-bold text-slate-800">
                Bagian laba yang ditarik <span className="tabular-nums">{percent}%</span>
              </span>
              <input
                className="w-full accent-[var(--primary)]"
                max={100}
                min={0}
                onChange={(event) => setPercent(Number(event.target.value))}
                step={5}
                type="range"
                value={percent}
              />
            </label>
            <p className="text-slate-500">
              Perkiraan kasar; laba menurut pajak bisa berbeda. Skema 0,5% hanya tersedia sampai
              tahun 2025 karena PT terdaftar pajak pada 2023. Pastikan dengan konsultan pajak.
            </p>
          </div>
          <dl className="divide-y divide-slate-100">
            <Row label="Perkiraan pajak yang masih harus dibayar">{money(plan.taxDue)}</Row>
            <Row label="Cadangan wajib (20% modal disetor)">{money(REQUIRED_RESERVE)}</Row>
            <Row label="Laba yang boleh dibagi">{money(plan.distributable)}</Row>
            <Row label="Kas yang bebas dipakai">{money(plan.freeCash)}</Row>
            <Row label="Ditarik sebagai dividen">{money(plan.payout)}</Row>
            <Row label="Laba ditahan untuk modal">{money(plan.retainedAfter)}</Row>
            <Row label="Pajak dividen 10% bila tidak diinvestasikan lagi">
              {money(plan.dividendTax)}
            </Row>
          </dl>
        </div>
        {!wholeCompany && (
          <p className="mt-2 font-semibold text-amber-700">
            Pajak dan dividen dihitung untuk seluruh PT. Pilih Semua rekening di atas sebelum
            memakai angka simulasi ini.
          </p>
        )}
        {plan.limitedByCash && (
          <p className="mt-2 font-semibold text-amber-700">
            Dibatasi kas: sebagian laba masih berada di piutang siswa.
          </p>
        )}
        <p className="mt-2 text-slate-600">
          Margin yang masih ada di sisa tagihan siswa:{' '}
          <strong className="tabular-nums text-slate-900">{money(report.marginOutstanding)}</strong>
          . Ini menjadi laba setelah angsurannya diterima.
        </p>
      </section>
    </div>
  )
}
