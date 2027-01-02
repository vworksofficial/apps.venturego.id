'use client'

import { useEffect, useState } from 'react'
import {
  deriveDepartureFinancials,
  getDefaultDepartureTenor,
  getDepartureTenorOptions,
  getDepartureUjrahRate,
  QARDH_LABEL,
} from '@/lib/departure-financing'
import type { ApplicationProduct } from '@/lib/firebase-data'
import {
  calculateFullCoverBudget,
  calculateFullCoverCharges,
  getDefaultFullCoverTenor,
  normalizeFullCoverBudget,
} from '@/lib/full-cover-budget'
import { formatCapitalizedWords } from '@/lib/text-format'

const amountLabel = (amount: number) => `Rp${amount.toLocaleString('id-ID')}`
const formatThousandsInput = (value: string) =>
  value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const parseThousandsInput = (value: string) => Number(value.replace(/\D/g, '')) || 0
const getTodayJakartaIso = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

export function FinanceTermsFields({
  product,
  destination,
  financialPlan,
  departureDetails,
  fullCoverDetails,
  applicantName,
  phone,
  personalDetails,
  issuedAkad,
  lpkName,
}: {
  product: ApplicationProduct
  destination?: string
  financialPlan: Record<string, unknown>
  departureDetails?: Record<string, unknown> | null
  fullCoverDetails?: Record<string, unknown> | null
  applicantName: string
  phone: string
  personalDetails: Record<string, unknown>
  issuedAkad?: { documentNumber?: string; issuedAt?: string } | null
  lpkName: string
}) {
  const defaultDepartureTenor = getDefaultDepartureTenor(destination)
  const departureTenorOptions = getDepartureTenorOptions(destination)
  const departureUjrahRate = getDepartureUjrahRate(destination)
  const departureUjrahRateLabel = Number((departureUjrahRate * 100).toFixed(2)).toLocaleString(
    'id-ID',
  )
  const requestedAmount = Number(departureDetails?.requestedFinancingAmount) || 0
  const savedInvoice = Number(financialPlan.hppLpkInvoiceAmount) || 0
  const fullCoverBudget = normalizeFullCoverBudget(financialPlan.fullCoverBudget)
  const fullCoverBudgetTotals = fullCoverBudget ? calculateFullCoverBudget(fullCoverBudget) : null
  const defaultInvoice =
    savedInvoice ||
    Number(departureDetails?.outstandingLPKAmount ?? fullCoverDetails?.lpkInvoiceAmount) ||
    0
  const savedPrincipal = Number(financialPlan.principal)
  const departurePrincipal =
    Number.isSafeInteger(savedPrincipal) && savedPrincipal > 0 ? savedPrincipal : requestedAmount
  const [hppInvoiceInput, setHppInvoiceInput] = useState(
    defaultInvoice ? defaultInvoice.toLocaleString('id-ID') : '',
  )
  useEffect(() => {
    setHppInvoiceInput(defaultInvoice ? defaultInvoice.toLocaleString('id-ID') : '')
  }, [defaultInvoice])
  const [hppPocketMoneyInput, setHppPocketMoneyInput] = useState(() => {
    if (financialPlan.hppPocketMoneyAmount !== undefined) {
      const saved = Number(financialPlan.hppPocketMoneyAmount) || 0
      return saved ? saved.toLocaleString('id-ID') : ''
    }
    return ''
  })
  const [installmentCount, setInstallmentCount] = useState(() => {
    const raw = Number(
      financialPlan.installmentCount ??
        financialPlan.tenorMonths ??
        departureDetails?.requestedTenorMonths,
    )
    return Number.isInteger(raw) && raw >= 1 && raw <= 36
      ? String(raw)
      : String(defaultDepartureTenor)
  })
  const parsedCountForDerivation = Number(installmentCount)
  const derivedTenorMonths =
    Number.isInteger(parsedCountForDerivation) &&
    parsedCountForDerivation >= 1 &&
    parsedCountForDerivation <= 36
      ? parsedCountForDerivation
      : defaultDepartureTenor
  const hppInvoice = parseThousandsInput(hppInvoiceInput)
  const derivedDeparture = deriveDepartureFinancials({
    principal: departurePrincipal,
    invoice: hppInvoice,
    lpkName,
    destination,
    tenorMonths: derivedTenorMonths,
    ujrahRatePerMonth: departureUjrahRate,
  })
  const hppPocketMoney =
    product === 'DEPARTURE_BRIDGING'
      ? derivedDeparture.pocketMoney
      : parseThousandsInput(hppPocketMoneyInput)
  const [fullCoverNafaqah, setFullCoverNafaqah] = useState(Number(financialPlan.nafaqahTotal) || 0)
  const [qardhDisbursed] = useState(financialPlan.qardhDisbursed === true)
  const [refundTotal] = useState(Number(financialPlan.refundTotal) || 0)
  const initialIdCardAddress = formatCapitalizedWords(
    typeof personalDetails.idCardAddress === 'string' ? personalDetails.idCardAddress : '',
  )
  const [idCardAddressInput, setIdCardAddressInput] = useState(initialIdCardAddress)
  useEffect(() => {
    setIdCardAddressInput(initialIdCardAddress)
  }, [initialIdCardAddress])
  const [akadDate, setAkadDate] = useState(() => {
    const saved = String(financialPlan.akadDate ?? '')
    if (saved) return saved
    if (issuedAkad?.issuedAt) {
      const issuedDate = new Date(issuedAkad.issuedAt)
      if (!Number.isNaN(issuedDate.getTime())) {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Jakarta',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(issuedDate)
      }
    }
    return getTodayJakartaIso()
  })
  const hppTotal = hppInvoice + hppPocketMoney
  const updateHppInvoice = (value: string) => {
    setHppInvoiceInput(formatThousandsInput(value))
  }
  const hppAligned =
    product === 'DEPARTURE_BRIDGING'
      ? derivedDeparture.valid
      : fullCoverNafaqah > 0 && hppTotal === fullCoverNafaqah

  const hppEditor = (
    <section className="space-y-4 border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Alokasi pembiayaan
          </span>
          <h3 className="mt-1 text-sm font-bold text-slate-900">Rincian penggunaan dana</h3>
          <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-600">
            {product === 'DEPARTURE_BRIDGING'
              ? 'Dari total pengajuan dikurangi biaya admin 5%, tanggungan invoice LPK dibayarkan terlebih dahulu dan sisanya menjadi uang saku siswa.'
              : 'Penggunaan dana Full Cover terdiri dari invoice/tagihan LPK dan uang saku siswa. Nilai awal invoice diambil dari estimasi siswa dan perlu diverifikasi admin.'}
          </p>
        </div>
        <span
          className={`text-xs font-semibold ${hppAligned ? 'text-emerald-800' : 'text-amber-800'}`}
        >
          {hppAligned ? 'Sesuai perhitungan' : 'Perlu dicocokkan'}
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Invoice LPK terverifikasi</span>
          <span className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/15">
            <span className="pl-3 text-sm font-medium text-slate-500">Rp</span>
            <input
              className="w-full min-w-0 rounded-r-lg border-0 bg-transparent px-2 py-2 text-sm font-normal text-slate-900 shadow-none outline-none focus:border-0 focus:shadow-none focus:outline-none focus-visible:!outline-none focus-visible:!outline-offset-0 focus-visible:!ring-0"
              inputMode="numeric"
              onChange={(event) => updateHppInvoice(event.target.value)}
              placeholder="0"
              type="text"
              value={hppInvoiceInput}
            />
          </span>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Uang saku siswa</span>
          <span className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/15">
            <span className="pl-3 text-sm font-medium text-slate-500">Rp</span>
            <input
              className={`w-full min-w-0 rounded-r-lg border-0 bg-transparent px-2 py-2 text-sm font-normal text-slate-900 shadow-none outline-none focus:border-0 focus:shadow-none focus:outline-none focus-visible:!outline-none focus-visible:!outline-offset-0 focus-visible:!ring-0 ${product === 'DEPARTURE_BRIDGING' ? 'bg-slate-50' : ''}`}
              inputMode="numeric"
              onChange={(event) => setHppPocketMoneyInput(formatThousandsInput(event.target.value))}
              placeholder="0"
              readOnly={product === 'DEPARTURE_BRIDGING'}
              type="text"
              value={
                product === 'DEPARTURE_BRIDGING'
                  ? derivedDeparture.pocketMoney
                    ? derivedDeparture.pocketMoney.toLocaleString('id-ID')
                    : ''
                  : hppPocketMoneyInput
              }
            />
          </span>
        </label>
      </div>
      {product === 'DEPARTURE_BRIDGING' && (
        <div className="space-y-2 border-y border-slate-200 py-3">
          <dl className="grid divide-y divide-slate-200 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="py-1.5 sm:pr-4">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Total pengajuan
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                {amountLabel(derivedDeparture.principal)}
              </dd>
            </div>
            <div className="py-1.5 sm:px-4">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Admin 5%
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-700">
                {amountLabel(derivedDeparture.adminFee)}
              </dd>
            </div>
            <div className="py-1.5 sm:pl-4">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Dana setelah admin
              </dt>
              <dd className="mt-0.5 text-sm font-bold text-[var(--primary)]">
                {amountLabel(derivedDeparture.netAmount)}
              </dd>
            </div>
          </dl>
          <p className="border-t border-slate-200 pt-2 text-xs text-slate-600">
            Dialokasikan untuk invoice LPK sebesar{' '}
            <strong className="text-slate-900">{amountLabel(derivedDeparture.invoice)}</strong> dan
            sisa{' '}
            <strong className="text-emerald-800">
              {amountLabel(derivedDeparture.pocketMoney)}
            </strong>{' '}
            menjadi uang saku siswa.
          </p>
        </div>
      )}
      {product === 'FULL_COVER' && (
        <p className="border-y border-slate-200 py-2.5 text-xs leading-5 text-slate-600">
          Invoice LPK dan uang saku siswa menjadi komponen Nafaqah dalam Draft 2.
        </p>
      )}
      <input name="hppLpkInvoiceAmount" type="hidden" value={hppInvoice} />
      <input name="hppPocketMoneyAmount" type="hidden" value={hppPocketMoney} />
      {product === 'DEPARTURE_BRIDGING' && departurePrincipal > 0 && !hppAligned && (
        <p className="border-l-2 border-amber-500 pl-3 text-xs font-medium text-amber-800">
          Invoice LPK harus berupa angka dan tidak melebihi dana setelah biaya admin 5% (
          {amountLabel(derivedDeparture.netAmount)}).
        </p>
      )}
      {product === 'FULL_COVER' && fullCoverNafaqah > 0 && !hppAligned && (
        <p className="border-l-2 border-amber-500 pl-3 text-xs font-medium text-amber-800">
          Total HPP harus sama dengan Nafaqah dalam akad ({amountLabel(fullCoverNafaqah)}).
        </p>
      )}
    </section>
  )

  const birthDate = String(personalDetails.birthDate ?? '')
  const birthDateLabel = birthDate
    ? new Date(`${birthDate}T00:00:00Z`).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : ''
  const formattedApplicantName = formatCapitalizedWords(applicantName)
  const formattedBirthPlace = formatCapitalizedWords(
    typeof personalDetails.birthPlace === 'string' ? personalDetails.birthPlace : '',
  )
  const birthPlaceAndDate = [formattedBirthPlace, birthDateLabel]
    .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    .join(', ')
  const formattedGuardianName = formatCapitalizedWords(
    typeof personalDetails.guardianName === 'string' ? personalDetails.guardianName : '',
  )
  const religionLabels: Record<string, string> = {
    ISLAM: 'Islam',
    PROTESTANT: 'Kristen Protestan',
    CATHOLIC: 'Katolik',
    HINDU: 'Hindu',
    BUDDHIST: 'Buddha',
    CONFUCIAN: 'Konghucu',
  }
  const selectedAkadDate = akadDate ? new Date(`${akadDate}T05:00:00Z`) : null
  const akadDateLabel =
    selectedAkadDate && !Number.isNaN(selectedAkadDate.getTime())
      ? selectedAkadDate.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Jakarta',
        })
      : ''
  const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  const romanMonth = selectedAkadDate ? romanMonths[selectedAkadDate.getUTCMonth()] : ''
  const contractScheme = product === 'FULL_COVER' ? 'WKL-JAL-JPN' : 'WKL-JPN'
  const contractNumberPreview =
    issuedAkad?.documentNumber ||
    `Urutan NIS/${contractScheme}/VSV-WSB/${romanMonth}/${selectedAkadDate?.getUTCFullYear() ?? ''}`
  const identityFields = [
    ['Nama PIHAK KEDUA', formattedApplicantName],
    ['Tempat, tanggal lahir', birthPlaceAndDate],
    ['Alamat sesuai KTP', idCardAddressInput],
    ['Agama', religionLabels[String(personalDetails.religion ?? '')] ?? personalDetails.religion],
    ['Nomor KTP', personalDetails.idCardNumber],
    ['Nomor HP', phone],
    ['Nama PIHAK KEDUA di tanda tangan', formattedApplicantName],
  ] as const
  const identityEditor = (
    <section className="space-y-3 border-t border-slate-200 pt-5">
      <div>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Data dokumen
        </span>
        <h3 className="mt-1 text-sm font-bold text-slate-900">Identitas dan tanggal akad</h3>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">
          Identitas mengikuti data pengajuan dengan format huruf kapital di awal kata. Alamat sesuai
          KTP dapat disunting bila ada salah penulisan sebelum naskah diterbitkan.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Nomor kontrak</span>
          <input
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[var(--primary)]"
            readOnly
            value={contractNumberPreview}
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Hari dan tanggal akad</span>
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-900 focus:border-[var(--primary)] focus:outline-none"
            name="akadDate"
            onChange={(event) => setAkadDate(event.target.value)}
            required
            type="date"
            value={akadDate}
          />
          <span className="block text-[11px] font-normal text-slate-500">
            {akadDateLabel || 'Pilih tanggal akad'}
          </span>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Tanggal tanda tangan</span>
          <input
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal text-slate-700"
            readOnly
            value={akadDateLabel || 'Pilih tanggal akad'}
          />
        </label>
        {identityFields.map(([label, value]) =>
          label === 'Alamat sesuai KTP' ? (
            <div
              className="space-y-1 text-xs font-semibold text-slate-700 lg:row-span-2"
              key={label}
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="id-card-address-input">{label}</label>
                {!issuedAkad && (
                  <button
                    className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                    onClick={() => setIdCardAddressInput((prev) => formatCapitalizedWords(prev))}
                    type="button"
                  >
                    Rapikan kapital
                  </button>
                )}
              </div>
              <textarea
                className="min-h-24 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-5 font-normal text-slate-900 focus:border-[var(--primary)] focus:outline-none disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-700"
                disabled={Boolean(issuedAkad)}
                id="id-card-address-input"
                maxLength={500}
                name="idCardAddress"
                onChange={(event) => setIdCardAddressInput(event.target.value)}
                placeholder="Jl. ..., Desa/Kel. ..., Kec. ..., Kab. ..."
                value={idCardAddressInput}
              />
              <span className="block text-[10px] font-normal leading-4 text-slate-500">
                Perbaiki bila ada typo penulisan alamat, lalu klik Simpan Rincian Biaya.
              </span>
            </div>
          ) : (
            <label className="space-y-1 text-xs font-semibold text-slate-700" key={label}>
              <span>{label}</span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal text-slate-700"
                readOnly
                value={
                  typeof value === 'string' && value.trim() ? value : 'Belum diisi pada pengajuan'
                }
              />
            </label>
          ),
        )}
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Nama wali/orang tua</span>
          <input
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal text-slate-700"
            readOnly
            value={formattedGuardianName || 'Belum diisi pada pengajuan'}
          />
        </label>
        {product === 'DEPARTURE_BRIDGING' && (
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Nama perwakilan LPK sebagai saksi</span>
            <input
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-900 focus:border-[var(--primary)] focus:outline-none"
              maxLength={120}
              name="lpkWitnessName"
              defaultValue={String(financialPlan.lpkWitnessName ?? '')}
              placeholder="Nama saksi dari LPK"
            />
            <span className="block text-[10px] font-normal leading-4 text-slate-500">
              Opsional. Jika dikosongkan, naskah mencantumkan Mitra Venturego (LPK).
            </span>
          </label>
        )}
      </div>
    </section>
  )

  if (product === 'FULL_COVER') {
    const nafaqahTotal = fullCoverBudgetTotals?.nafaqahTotal ?? 0
    const storedTenor = Number(financialPlan.tenorMonths)
    const tenorMonths =
      Number.isInteger(storedTenor) && storedTenor >= 1 && storedTenor <= 36
        ? storedTenor
        : getDefaultFullCoverTenor(destination)
    const charges = calculateFullCoverCharges(nafaqahTotal, destination, tenorMonths)
    const commitmentCompensationAmount = Math.round(nafaqahTotal * 0.2)
    const totalObligation = nafaqahTotal + charges.ujrahTotal
    const totalObligationIfCoe = totalObligation + charges.jualaTotal
    const monthlyInstallmentAfterCoe = Math.floor(totalObligationIfCoe / tenorMonths)
    const finalInstallmentAfterCoe =
      totalObligationIfCoe - monthlyInstallmentAfterCoe * (tenorMonths - 1)
    return (
      <div className="flex flex-col gap-6 text-xs text-slate-800">
        {fullCoverBudgetTotals ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Sumber: Budgeting
                </span>
                <h3 className="mt-1 text-sm font-bold text-slate-900">Ringkasan nilai akad</h3>
                <p className="mt-0.5 text-xs leading-5 text-slate-600">
                  Nilai pembiayaan dan tenor mengikuti Budgeting tersimpan. Perubahannya dilakukan
                  dari tab Budgeting.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-800">Tersinkron</span>
            </div>

            <dl className="divide-y divide-slate-200 border-y border-slate-200">
              {[
                ['Total Nafaqah (kebutuhan & uang saku)', amountLabel(nafaqahTotal), false],
                ['Ujrah Wakalah (jasa pengurusan)', amountLabel(charges.ujrahTotal), false],
                ['Ju’alah (jika COE terbit)', amountLabel(charges.jualaTotal), false],
                ['Lama angsuran', `${tenorMonths} bulan`, false],
                ['Total kewajiban tanpa Ju’alah', amountLabel(totalObligation), false],
                ['Total kewajiban jika COE terbit', amountLabel(totalObligationIfCoe), true],
                [
                  'Angsuran per bulan setelah COE',
                  `${amountLabel(monthlyInstallmentAfterCoe)} (akhir ${amountLabel(finalInstallmentAfterCoe)})`,
                  false,
                ],
              ].map(([label, value, highlight]) => (
                <div
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2 ${
                    highlight ? 'font-bold text-slate-950' : ''
                  }`}
                  key={String(label)}
                >
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="text-right font-semibold tabular-nums text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-2">
              <h4 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Rincian kebutuhan dari Budgeting
              </h4>
              <div className="overflow-x-auto border-y border-slate-200">
                <table className="w-full min-w-[560px] border-collapse text-left text-[11px]">
                  <thead className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Komponen kebutuhan</th>
                      <th className="py-2 pr-3">Penerima</th>
                      <th className="py-2 pr-3">Keterangan</th>
                      <th className="py-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {fullCoverBudgetTotals.lines.map((line) => (
                      <tr className="align-top" key={line.label}>
                        <th className="py-2 pr-3 font-medium leading-4 text-slate-800">
                          {line.label}
                        </th>
                        <td className="py-2 pr-3 leading-4 text-slate-600">{line.recipient}</td>
                        <td className="py-2 pr-3 leading-4 text-slate-500">{line.note || '—'}</td>
                        <td className="py-2 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                          {amountLabel(line.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-300 text-[11px]">
                    <tr>
                      <th className="py-2 pr-3 text-left font-bold text-slate-800" colSpan={3}>
                        Total Nafaqah
                      </th>
                      <td className="py-2 text-right font-bold tabular-nums whitespace-nowrap text-slate-950">
                        {amountLabel(fullCoverBudgetTotals.nafaqahTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <input
              name="hppLpkInvoiceAmount"
              type="hidden"
              value={fullCoverBudgetTotals.providerTotal}
            />
            <input
              name="hppPocketMoneyAmount"
              type="hidden"
              value={fullCoverBudgetTotals.studentAllowanceTotal}
            />
          </section>
        ) : (
          <section className="border-l-2 border-amber-500 pl-3 text-xs leading-5 text-amber-900">
            <h3 className="font-bold">Budgeting belum tersimpan</h3>
            <p className="mt-0.5">
              Susun dan simpan enam komponen pada tab Budgeting. Ringkasan nilai akad dan rincian
              lampiran akan tampil dari data tersimpan.
            </p>
          </section>
        )}

        <section className="space-y-3 border-t border-slate-200 pt-5">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Isian manual
            </span>
            <h3 className="mt-1 text-sm font-bold text-slate-900">Ketentuan akad</h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              Nominal ta’widh mengikuti Total Nafaqah. Atur tenggat pelunasannya dan tanggal
              pembayaran bulanan.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Biaya komitmen / ta’widh</span>
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900">
                <span className="mr-2 text-slate-500">Rp</span>
                <input
                  aria-label="Biaya komitmen dihitung otomatis"
                  className="w-full bg-transparent font-semibold tabular-nums outline-none"
                  readOnly
                  type="text"
                  value={commitmentCompensationAmount.toLocaleString('id-ID')}
                />
              </div>
              <input
                name="commitmentCompensationAmount"
                type="hidden"
                value={commitmentCompensationAmount}
              />
              <span className="block text-[10px] font-normal text-slate-500">
                Terhitung otomatis sebesar 20% dari Total Nafaqah.
              </span>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Batas pelunasan biaya komitmen (hari)</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                inputMode="numeric"
                min={1}
                max={90}
                name="commitmentSettlementDays"
                defaultValue={String(financialPlan.commitmentSettlementDays ?? 30)}
                required
                type="number"
              />
              <span className="block text-[10px] font-normal text-slate-500">
                Tenggat untuk melunasi ta’widh setelah kewajiban itu ditagihkan. Contoh: 30 hari.
              </span>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Tanggal pembayaran angsuran bulanan</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                inputMode="numeric"
                min={1}
                max={31}
                name="installmentPaymentDay"
                defaultValue={String(financialPlan.installmentPaymentDay ?? 28)}
                required
                type="number"
              />
              <span className="block text-[10px] font-normal text-slate-500">
                Bawaan tanggal 28, setiap bulan mulai saat siswa bekerja dan menerima penghasilan di
                negara tujuan. Bulan dan tahun mengikuti waktu mulai bekerja.
              </span>
            </label>
          </div>
          <input
            name="languageAllowanceMonthly"
            type="hidden"
            value={String(
              fullCoverBudget?.languageAllowanceMonthly ??
                financialPlan.languageAllowanceMonthly ??
                0,
            )}
          />
          <input
            name="skillAllowanceMonthly"
            type="hidden"
            value={String(
              fullCoverBudget?.skillAllowanceMonthly ?? financialPlan.skillAllowanceMonthly ?? 0,
            )}
          />
          <input
            name="departureAllowanceAmount"
            type="hidden"
            value={String(
              fullCoverBudget?.departureAllowanceAmount ??
                financialPlan.departureAllowanceAmount ??
                0,
            )}
          />
        </section>
        <input name="nafaqahTotal" type="hidden" value={nafaqahTotal} />
        <input name="ujrahTotal" type="hidden" value={charges.ujrahTotal} />
        <input name="jualaTotal" type="hidden" value={charges.jualaTotal} />
        <input name="tenorMonths" type="hidden" value={tenorMonths} />
        <input name="totalObligation" type="hidden" value={totalObligation} />
        <input name="monthlyInstallment" type="hidden" value={monthlyInstallmentAfterCoe} />
        <input name="installmentCount" type="hidden" value={tenorMonths} />
        {identityEditor}
      </div>
    )
  }

  const nafaqahTotal = derivedDeparture.nafaqahTotal
  const ujrahTotal = derivedDeparture.ujrahTotal
  const qardhAmount = derivedDeparture.qardhAmount
  const total = Math.max(0, nafaqahTotal + ujrahTotal + qardhAmount - refundTotal)
  const parsedCount = Number(installmentCount)
  const monthlyEstimate =
    Number.isInteger(parsedCount) && parsedCount > 0 ? Math.floor(total / parsedCount) : null
  const lampiranSectionNo = {
    ujrahStart: derivedDeparture.nafaqahItems.length + 2,
  }

  return (
    <div className="flex flex-col gap-6 text-xs text-slate-800">
      <dl className="grid divide-y divide-slate-200 border-y border-slate-200 sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="py-2.5 sm:pr-4">
          <dt className="text-[11px] text-slate-500">Total Nafaqah (Riil)</dt>
          <dd className="mt-0.5 text-sm font-bold text-slate-900">{amountLabel(nafaqahTotal)}</dd>
        </div>
        <div className="py-2.5 sm:px-4">
          <dt className="text-[11px] text-slate-500">Total Ujrah (Jasa)</dt>
          <dd className="mt-0.5 text-sm font-bold text-slate-900">{amountLabel(ujrahTotal)}</dd>
        </div>
        <div className="py-2.5 sm:px-4">
          <dt className="text-[11px] font-semibold text-[var(--primary)]">Total Kewajiban Akad</dt>
          <dd className="mt-0.5 text-sm font-bold text-[var(--primary)]">{amountLabel(total)}</dd>
        </div>
        <div className="py-2.5 sm:pl-4">
          <dt className="text-[11px] text-slate-500">Estimasi Angsuran / Bulan</dt>
          <dd className="mt-0.5 text-sm font-bold text-emerald-800">
            {monthlyEstimate !== null ? `${amountLabel(monthlyEstimate)} × ${parsedCount}` : '—'}
          </dd>
        </div>
      </dl>

      {hppEditor}
      {identityEditor}
      <input name="qardhDisbursed" type="hidden" value={String(qardhDisbursed)} />

      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rincian Lampiran A · Otomatis</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Nafaqah, Ujrah, dan uang saku dihitung otomatis dari invoice LPK terverifikasi dan
              tidak dapat diedit.
            </p>
          </div>
          <div className="text-right">
            <span className="block text-[10px] uppercase tracking-wider text-slate-500">
              Subtotal komponen
            </span>
            <strong className="text-sm font-bold text-slate-900">
              {amountLabel(nafaqahTotal + ujrahTotal + qardhAmount)}
            </strong>
          </div>
        </div>
        <div className="overflow-x-auto border-y border-slate-200">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">No</th>
                <th className="py-2 pr-3">Komponen</th>
                <th className="py-2 pr-3">Penerima pembayaran</th>
                <th className="py-2 text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {derivedDeparture.nafaqahItems.map((line, index) => (
                <tr key={`nafaqah-${index}`}>
                  <td className="py-2 pr-3 text-slate-500">{index + 1}</td>
                  <td className="py-2 pr-3 font-medium text-slate-800">{line.label}</td>
                  {index === 0 ? (
                    <>
                      <td
                        className="py-2 pr-3 text-slate-600"
                        rowSpan={derivedDeparture.nafaqahItems.length}
                      >
                        LPK Mitra Venturego
                      </td>
                      <td
                        className="py-2 text-right font-semibold text-slate-900"
                        rowSpan={derivedDeparture.nafaqahItems.length}
                      >
                        {amountLabel(nafaqahTotal)}
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
              <tr>
                <td className="py-2 pr-3 text-slate-500">
                  {derivedDeparture.nafaqahItems.length + 1}
                </td>
                <td className="py-2 pr-3 font-medium text-slate-800">{QARDH_LABEL}</td>
                <td className="py-2 pr-3 text-slate-600">
                  {qardhAmount > 0 ? 'Diterima pemohon' : ''}
                </td>
                <td className="py-2 text-right font-semibold text-slate-900">
                  {qardhAmount > 0 ? amountLabel(qardhAmount) : '—'}
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3 font-semibold text-slate-800" colSpan={2}>
                  Subtotal Nafaqah (termasuk uang saku)
                </td>
                <td className="py-2 text-right font-bold text-slate-900">
                  {amountLabel(nafaqahTotal + qardhAmount)}
                </td>
              </tr>
              {derivedDeparture.ujrahItems.map((line, index) => (
                <tr key={`ujrah-${index}`}>
                  <td className="py-2 pr-3 text-slate-500">
                    {lampiranSectionNo.ujrahStart + index}
                  </td>
                  <td className="py-2 pr-3 font-medium text-slate-800">{line.label}</td>
                  <td className="py-2 pr-3 text-slate-600">{line.recipient}</td>
                  <td className="py-2 text-right font-semibold text-slate-900">
                    {line.amount > 0 ? amountLabel(line.amount) : '—'}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50">
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3 font-semibold text-slate-800" colSpan={2}>
                  Subtotal Ujrah
                </td>
                <td className="py-2 text-right font-bold text-slate-900">
                  {amountLabel(ujrahTotal)}
                </td>
              </tr>
              <tr className="border-t-2 border-slate-300">
                <td className="py-2.5 pr-3" />
                <td className="py-2.5 pr-3 font-bold text-[var(--primary)]" colSpan={2}>
                  Total Kewajiban
                  {refundTotal > 0 ? ` (setelah refund ${amountLabel(refundTotal)})` : ''}
                </td>
                <td className="py-2.5 text-right font-bold text-[var(--primary)]">
                  {amountLabel(total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] leading-5 text-slate-500">
          Tiga komponen Nafaqah digabung menjadi satu nominal beban invoice LPK dengan penerima LPK
          Mitra Venturego, dan uang saku (dana bersih) menjadi baris ke-4 pada bagian ini; Ujrah
          dihitung otomatis (wakalah {departureUjrahRateLabel}% × {derivedDeparture.tenorMonths}{' '}
          bulan + administrasi 5%); uang saku = dana bersih − invoice dan selalu ikut dihitung dalam
          Total Kewajiban.
        </p>
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Angsuran
          </span>
          <h3 className="mt-1 text-sm font-bold text-slate-900">Jadwal angsuran</h3>
          <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-600">
            Jadwal angsuran dimulai pada bulan setelah perkiraan keberangkatan — tanggal angsuran
            pertama disusun otomatis, tinggal tentukan jumlah angsurannya.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Jumlah angsuran (1–36 bulan)</span>
            <input
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-900 focus:border-[var(--primary)] focus:outline-none"
              max={36}
              min={1}
              name="installmentCount"
              onChange={(event) => setInstallmentCount(event.target.value)}
              placeholder={`Contoh: ${defaultDepartureTenor}`}
              step={1}
              type="number"
              value={installmentCount}
            />
            <span className="flex flex-wrap items-center gap-1 pt-1 font-normal">
              {departureTenorOptions.map((option) => (
                <button
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                    derivedTenorMonths === option
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-hover)]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                  key={option}
                  onClick={() => setInstallmentCount(String(option))}
                  type="button"
                >
                  {option} bln
                </button>
              ))}
            </span>
          </label>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Nominal angsuran / bulan (otomatis)
            </span>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <strong className="text-sm font-bold text-slate-900">
                {monthlyEstimate !== null ? amountLabel(monthlyEstimate) : '—'}
              </strong>
              <span className="text-[11px] text-slate-500">
                {monthlyEstimate !== null ? `× ${parsedCount} bulan` : 'Isi jumlah angsuran'}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
