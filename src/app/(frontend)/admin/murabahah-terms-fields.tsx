'use client'

import { useState, useMemo } from 'react'
import {
  calculateAlumniMarginAmount,
  calculateMurabahahFinancials,
  type ItemProcurementPlan,
} from '@/lib/murabahah-financing'

const formatRupiah = (amount: number) => `Rp${Math.round(amount || 0).toLocaleString('id-ID')}`

const formatThousandsInput = (value: string) =>
  value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const parseThousandsInput = (value: string) => Number(value.replace(/\D/g, '')) || 0

export function MurabahahTermsFields({
  financialPlan,
  disabled = false,
}: {
  financialPlan: Record<string, unknown>
  disabled?: boolean
}) {
  const initialPrincipal = Number(financialPlan.principal) || 40_000_000
  const initialDownPayment = Math.max(0, Number(financialPlan.downPaymentAmount) || 0)
  const initialTenor = Number(financialPlan.tenorMonths) || 12
  const initialMargin =
    financialPlan.pricingStatus === 'AGREED' || financialPlan.pricingStatus === 'VERIFIED'
      ? Number(financialPlan.marginAmount) ||
        calculateAlumniMarginAmount(initialPrincipal, initialTenor)
      : calculateAlumniMarginAmount(initialPrincipal, initialTenor)
  const initialAdminPct = 0

  const [principalInput, setPrincipalInput] = useState(
    formatThousandsInput(String(initialPrincipal)),
  )
  const [downPaymentInput, setDownPaymentInput] = useState(
    initialDownPayment > 0 ? formatThousandsInput(String(initialDownPayment)) : '',
  )
  const [marginInput, setMarginInput] = useState(formatThousandsInput(String(initialMargin)))
  const [tenorMonths, setTenorMonths] = useState<number>(initialTenor)
  const [adminFeePercentage] = useState<number>(initialAdminPct)
  const [items, setItems] = useState<ItemProcurementPlan[]>(() => {
    if (
      Array.isArray(financialPlan.itemProcurementPlan) &&
      financialPlan.itemProcurementPlan.length > 0
    ) {
      return financialPlan.itemProcurementPlan as ItemProcurementPlan[]
    }
    return [
      {
        itemName: 'Tambahan material bangunan peternakan kandang peternak',
        quantity: '',
        specification: '',
        supplierName: '',
        estimatedCost: Math.round(initialPrincipal * 0.6),
      },
      {
        itemName: 'Tambahan pengadaan bibit unggas peternakan',
        quantity: '',
        specification: '',
        supplierName: '',
        estimatedCost: Math.round(initialPrincipal * 0.4),
      },
    ]
  })

  const principal = parseThousandsInput(principalInput)
  const downPaymentAmount = parseThousandsInput(downPaymentInput)
  const marginAmount = parseThousandsInput(marginInput)
  const marginPctLabel =
    principal > 0
      ? `${Number(((marginAmount / principal) * 100).toFixed(1)).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`
      : '0%'
  const monthlyPctLabel =
    principal > 0 && tenorMonths > 0
      ? `${Number((((marginAmount / principal) * 100) / tenorMonths).toFixed(2)).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
      : '0%'
  const hasIncompleteItemDetails = items.some(
    (item) =>
      !String(item.itemName ?? '').trim() ||
      !String(item.quantity ?? '').trim() ||
      !String(item.specification ?? '').trim() ||
      !String(item.supplierName ?? '').trim(),
  )

  const calculated = useMemo(() => {
    return calculateMurabahahFinancials({
      principal,
      downPaymentAmount,
      marginAmount,
      tenorMonths,
      adminFeePercentage,
      itemProcurementPlan: items,
    })
  }, [principal, downPaymentAmount, marginAmount, tenorMonths, adminFeePercentage, items])

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { itemName: '', quantity: '', specification: '', supplierName: '', estimatedCost: 0 },
    ])
  }

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  const handleItemChange = (
    index: number,
    field: keyof ItemProcurementPlan,
    value: string | number,
  ) => {
    setItems((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  return (
    <div className="space-y-6">
      {/* Hidden inputs to feed formData on form submit */}
      <input type="hidden" name="contractType" value="MURABAHAH" />
      <input type="hidden" name="principal" value={String(principal)} />
      <input type="hidden" name="downPaymentAmount" value={String(downPaymentAmount)} />
      <input type="hidden" name="marginAmount" value={String(marginAmount)} />
      <input type="hidden" name="adminFeePercentage" value={String(adminFeePercentage)} />
      <input type="hidden" name="adminFeeAmount" value={String(calculated.adminFeeAmount)} />
      <input
        type="hidden"
        name="netDisbursedAmount"
        value={String(calculated.netDisbursedAmount)}
      />
      <input type="hidden" name="totalObligation" value={String(calculated.totalObligation)} />
      <input type="hidden" name="tenorMonths" value={String(tenorMonths)} />
      <input
        type="hidden"
        name="monthlyInstallment"
        value={String(calculated.monthlyInstallment)}
      />
      <input type="hidden" name="itemProcurementPlanJson" value={JSON.stringify(items)} />

      {/* SECTION 1: IKHTISAR HARGA & RUMUS MURABAHAH */}
      <section className="space-y-3 text-xs text-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Ikhtisar Harga &amp; Ketentuan Utama
          </h3>
          <span className="text-[11px] text-slate-500">
            Rumus BA Ijab Kabul (Lampiran D): Total Nota Riil + Margin
          </span>
        </div>

        <dl className="divide-y divide-slate-200 border-y border-slate-200">
          {downPaymentAmount > 0 && (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
                <dt className="text-slate-600">
                  Pagu Total Harga Objek Pembelian (Tsamān Objek Maks.)
                </dt>
                <dd className="text-right font-semibold text-slate-900">
                  Paling banyak{' '}
                  {formatRupiah(calculated.totalAssetCost ?? principal + downPaymentAmount)}
                </dd>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
                <dt className="text-slate-600">
                  Dikurangi: Uang Muka / Dana Sendiri Pembeli (Urbun · tanpa margin)
                </dt>
                <dd className="text-right font-semibold text-slate-900">
                  − {formatRupiah(downPaymentAmount)}
                </dd>
              </div>
            </>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">
              {downPaymentAmount > 0
                ? 'Pagu Pokok Dibiayai VentureGo (Sisa Nota Maks.)'
                : 'Pagu Maksimal Harga Pokok (Tsamān Maks.)'}
            </dt>
            <dd className="text-right font-semibold text-slate-900">
              Paling banyak {formatRupiah(principal)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">Dana Wakalah Ditransfer (100% tanpa potongan admin)</dt>
            <dd className="text-right font-semibold text-slate-900">
              {formatRupiah(calculated.netDisbursedAmount)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">
              Margin Penjual / Ribh ({marginPctLabel} dari{' '}
              {downPaymentAmount > 0 ? 'porsi VentureGo' : 'pagu'} · {monthlyPctLabel}/bln ×{' '}
              {tenorMonths} bln)
            </dt>
            <dd className="text-right font-semibold text-slate-900">
              {formatRupiah(marginAmount)}
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5 font-bold text-slate-950">
            <dt>Perkiraan Total Harga Murabahah (pada pagu penuh)</dt>
            <dd className="text-right">{formatRupiah(calculated.totalObligation)}</dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2.5">
            <dt className="text-slate-600">
              Perkiraan Angsuran Bulanan ({tenorMonths}× · mulai tgl 25 bulan berikutnya pasca BA)
            </dt>
            <dd className="text-right font-semibold text-slate-900">
              {formatRupiah(calculated.monthlyInstallment)} / bulan
            </dd>
          </div>
        </dl>
      </section>

      {/* SECTION 2: INPUT PARAMETER AKAD */}
      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div>
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Penetapan Parameter Akad
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Tentukan pagu dibiayai VentureGo, uang muka/dana sendiri pembeli bila ada (Urbun),
            margin keuntungan, dan tenor.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {downPaymentAmount > 0
                ? 'Porsi Dibiayai VentureGo (Rp)'
                : 'Pagu Harga Pokok Maks. (Rp)'}
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-xs font-semibold text-slate-400">
                Rp
              </span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-100"
                disabled={disabled}
                onChange={(e) => {
                  const nextValue = formatThousandsInput(e.target.value)
                  const nextPrincipal = parseThousandsInput(nextValue)
                  setPrincipalInput(nextValue)
                  setMarginInput(
                    formatThousandsInput(
                      String(calculateAlumniMarginAmount(nextPrincipal, tenorMonths)),
                    ),
                  )
                }}
                type="text"
                value={principalInput}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Uang Muka / Urbun Pembeli (Rp)
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-xs font-semibold text-slate-400">
                Rp
              </span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-100"
                disabled={disabled}
                onChange={(e) => setDownPaymentInput(formatThousandsInput(e.target.value))}
                placeholder="0"
                type="text"
                value={downPaymentInput}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {downPaymentAmount > 0
                ? `Total objek: ${formatRupiah(principal + downPaymentAmount)} (tanpa margin atas uang muka)`
                : 'Opsional (0 jika 100% dibiayai VentureGo)'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Margin Keuntungan / Ribh (Rp)
            </label>
            <div className="relative mt-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-xs font-semibold text-slate-400">
                Rp
              </span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-100"
                disabled={disabled}
                onChange={(e) => setMarginInput(formatThousandsInput(e.target.value))}
                type="text"
                value={marginInput}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Bawaan sistem: 2,3%/bln × {tenorMonths} bln ({marginPctLabel})
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Tenor Angsuran (Bulan)
            </label>
            <select
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-100"
              disabled={disabled}
              onChange={(e) => {
                const nextTenor = Number(e.target.value)
                setTenorMonths(nextTenor)
                setMarginInput(
                  formatThousandsInput(String(calculateAlumniMarginAmount(principal, nextTenor))),
                )
              }}
              value={tenorMonths}
            >
              <option value={6}>6 Bulan</option>
              <option value={12}>12 Bulan (1 Tahun)</option>
              <option value={18}>18 Bulan (1,5 Tahun)</option>
              <option value={24}>24 Bulan (2 Tahun)</option>
              <option value={36}>36 Bulan (3 Tahun)</option>
            </select>
          </div>
        </div>
      </section>

      {/* SECTION 3: DAFTAR OBJEK BARANG MODAL USAHA (PASAL 2) */}
      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Rincian Objek Jual Beli Barang Modal (Pasal 2)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Wajib diisi jenis, jumlah/satuan, spesifikasi/merek, dan nama toko/penjual pihak
              ketiga (dilarang membeli aset milik pemohon sendiri / <em>bay’ al-‘inah</em>).
            </p>
          </div>
          {!disabled && (
            <button
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              onClick={handleAddItem}
              type="button"
            >
              + Tambah Barang
            </button>
          )}
        </div>

        {hasIncompleteItemDetails && (
          <p className="border-l-2 border-amber-500 pl-3 text-[11px] leading-5 text-amber-900">
            <strong>Periksa objek barang sebelum terbit:</strong> Pastikan setiap baris sudah memuat{' '}
            <em>jumlah</em>, <em>spesifikasi</em>, dan <em>nama penjual/toko pihak ketiga</em>.
          </p>
        )}

        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {items.map((item, index) => (
            <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start" key={index}>
              <span className="mt-1.5 w-5 shrink-0 text-xs font-semibold text-slate-500">
                {index + 1}.
              </span>
              <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-50"
                  disabled={disabled}
                  onChange={(e) => handleItemChange(index, 'itemName', e.target.value)}
                  placeholder="Nama barang modal (misal: Bibit sawit unggul)"
                  type="text"
                  value={item.itemName}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-50"
                  disabled={disabled}
                  onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                  placeholder="Jumlah & satuan (misal: 150 batang / 2 unit)"
                  type="text"
                  value={item.quantity ?? ''}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-50"
                  disabled={disabled}
                  onChange={(e) => handleItemChange(index, 'specification', e.target.value)}
                  placeholder="Spesifikasi / merek / ukuran"
                  type="text"
                  value={item.specification ?? ''}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-50"
                  disabled={disabled}
                  onChange={(e) => handleItemChange(index, 'supplierName', e.target.value)}
                  placeholder="Nama toko / penjual pihak ketiga"
                  type="text"
                  value={item.supplierName ?? ''}
                />
              </div>
              <div className="flex items-center gap-2 sm:w-40 sm:shrink-0">
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0b57d0] focus:outline-none disabled:bg-slate-50"
                  disabled={disabled}
                  onChange={(e) =>
                    handleItemChange(index, 'estimatedCost', parseThousandsInput(e.target.value))
                  }
                  placeholder="Pagu harga (nota)"
                  type="text"
                  value={formatThousandsInput(String(item.estimatedCost || ''))}
                />
                {!disabled && items.length > 1 && (
                  <button
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    onClick={() => handleRemoveItem(index)}
                    title="Hapus baris"
                    type="button"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 4: SIMULASI JADWAL ANGSURAN (LAMPIRAN B) */}
      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Lampiran B · Simulasi Jadwal Angsuran ({calculated.schedule.length} Bulan)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Mulai berlaku pasti tanggal 25 bulan berikutnya setelah Berita Acara Ijab Kabul
              ditandatangani (dihitung ulang bila total nota lebih kecil dari pagu).
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">Jatuh Tempo Tgl 25</span>
        </div>

        <div className="max-h-64 overflow-y-auto border-y border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 border-b border-slate-300 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2 pr-3">Ke-</th>
                <th className="py-2 pr-3">Jatuh Tempo (Pasca BA)</th>
                <th className="py-2 pr-3 text-right">Est. Angsuran</th>
                <th className="py-2 text-right">Est. Sisa Kewajiban</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {calculated.schedule.map((row) => (
                <tr key={row.installment}>
                  <td className="py-2 pr-3 text-slate-500">{row.installment}</td>
                  <td className="py-2 pr-3 text-slate-800">
                    Bulan ke-{row.installment} (est. {row.dueDate})
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-slate-900">
                    {formatRupiah(row.amount)}
                  </td>
                  <td className="py-2 text-right text-slate-600">
                    {formatRupiah(row.remainingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
