'use client'

import { type ReactNode, useEffect, useMemo, useState } from 'react'
import {
  type AccountCheck,
  type AnnualContract,
  type AnnualEntry,
  type AnnualReport,
  REQUIRED_RESERVE,
  TAX_SCHEMES,
  type TaxScheme,
  computeAnnualReport,
  findAnnualIssues,
  simulateDistribution,
  taxSchemesFor,
} from '@/lib/vkb-annual'
import {
  ASSET_LINES,
  CLAIM_LINES,
  PROFIT_LINES,
  type StatementLine,
  annualDate,
  annualMoney,
  buildAnnualReportHtml,
  visibleLines,
} from '@/lib/vkb-annual-print'
import { FormSelect } from '../_components/form-select'

const money = annualMoney
const longDate = annualDate

function Statement({
  title,
  note,
  lines,
  reports,
}: {
  title: string
  note: string
  lines: StatementLine[]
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
            {visibleLines(lines, reports).map((line) => (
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

const SIGNERS_KEY = 'vkb-laporan-pengurus'

/** Salinan @font-face aplikasi dengan alamat lengkap, karena dokumen cetak tidak memuat CSS aplikasi. */
function appFontCss() {
  const heading = getComputedStyle(document.documentElement).getPropertyValue('--font-poppins')
  const rules = [`:root{--judul:${heading || 'Arial'}}`]
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSFontFaceRule)) continue
        const base = sheet.href ?? document.baseURI
        rules.push(
          rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, url) => `url("${new URL(url, base)}")`),
        )
      }
    } catch {
      // Stylesheet dari luar (misalnya ekstensi browser) tidak boleh dibaca.
    }
  }
  return rules.join('\n')
}

/** Mencetak dokumen terpisah lewat bingkai tersembunyi, jadi tampilan aplikasi tidak ikut. */
function printDocument(html: string) {
  document.getElementById('cetak-laporan')?.remove()
  const frame = document.createElement('iframe')
  frame.id = 'cetak-laporan'
  frame.title = 'Laporan untuk dicetak'
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  frame.onload = async () => {
    const view = frame.contentWindow
    if (!view) return
    await frame.contentDocument?.fonts.ready
    // Nama file PDF diambil dari judul halaman.
    const title = document.title
    document.title = frame.contentDocument?.title ?? title
    view.addEventListener('afterprint', () => {
      document.title = title
    })
    view.focus()
    view.print()
  }
  frame.srcdoc = html
  document.body.append(frame)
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
  accounts,
  assetLoaded,
  wholeCompany,
  todayIso,
}: {
  entries: AnnualEntry[]
  contracts: AnnualContract[]
  accountName: string
  accounts: AccountCheck[]
  assetLoaded: boolean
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
  const issues = findAnnualIssues(report, accounts, wholeCompany, assetLoaded)
  const [signers, setSigners] = useState({ director: '', commissioner: '', taxId: '' })
  // Nama pengurus dan NPWP hanya diingat di perangkat ini.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SIGNERS_KEY) ?? 'null')
      if (saved) {
        setSigners({
          director: String(saved.director ?? ''),
          commissioner: String(saved.commissioner ?? ''),
          taxId: String(saved.taxId ?? ''),
        })
      }
    } catch {}
  }, [])
  const updateSigner = (key: keyof typeof signers, value: string) => {
    const next = { ...signers, [key]: value }
    setSigners(next)
    try {
      localStorage.setItem(SIGNERS_KEY, JSON.stringify(next))
    } catch {}
  }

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

      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-[11px] shadow-xs">
        <h3 className="text-xs font-bold text-slate-900">Dokumen untuk RUPS dan notaris</h3>
        <p className="text-slate-500">
          Laba rugi, neraca, perubahan ekuitas, arus kas, dan catatan, dengan pembanding {year - 1}.
        </p>
        {issues.length > 0 ? (
          <div className="mt-3 text-amber-900">
            <p className="font-bold">
              {issues.length} hal belum beres, jadi PDF masih ditandai draf:
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 font-semibold text-emerald-700">
            Semua pemeriksaan lolos. Minta konsultan pajak memeriksanya sebelum ditandatangani.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-3">
          {(
            [
              ['director', 'Nama Direktur'],
              ['commissioner', 'Nama Komisaris'],
              ['taxId', 'NPWP PT (opsional)'],
            ] as const
          ).map(([key, label]) => (
            <label className="block w-full sm:w-56" key={key}>
              <span className="mb-1 block font-bold text-slate-800">{label}</span>
              <input
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                maxLength={80}
                onChange={(event) => updateSigner(key, event.target.value)}
                value={signers[key]}
              />
            </label>
          ))}
          <button
            className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
            onClick={() =>
              printDocument(
                buildAnnualReportHtml({
                  reports,
                  issues,
                  ...signers,
                  printedAt: todayIso,
                  logoUrl: `${location.origin}/brand/venturego-logo.png`,
                  fontCss: appFontCss(),
                }),
              )
            }
            type="button"
          >
            {issues.length > 0 ? 'Unduh draf PDF' : 'Unduh PDF'}
          </button>
        </div>
        <p className="mt-2 text-slate-500">
          Di jendela cetak, pilih tujuan <strong>Simpan sebagai PDF</strong>.
        </p>
      </section>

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
