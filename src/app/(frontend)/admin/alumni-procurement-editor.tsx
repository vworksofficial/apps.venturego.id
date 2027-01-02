'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  ALUMNI_BUSINESS_SECTOR_LABELS,
  type AlumniBusinessDetails,
  type AlumniBusinessSector,
  type ItemProcurementPlan,
} from '@/lib/murabahah-financing'
import { formatCapitalizedWords } from '@/lib/text-format'
import { updateAlumniProcurementDetails } from './actions'

const formatRupiah = (value: number) => `Rp${Math.round(value).toLocaleString('id-ID')}`

type EditableAlumniBusiness = Omit<Partial<AlumniBusinessDetails>, 'businessSector'> & {
  businessSector?: string
}

export function AlumniBusinessSection({
  applicationId,
  business,
  akadIssued,
  onRefresh,
}: {
  applicationId: string
  business?: EditableAlumniBusiness | null
  akadIssued: boolean
  onRefresh?: () => void | Promise<void>
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [businessName, setBusinessName] = useState(business?.businessName ?? '')
  const [businessSector, setBusinessSector] = useState<AlumniBusinessSector>(
    (business?.businessSector as AlumniBusinessSector) || 'PETERNAKAN',
  )
  const [businessAddress, setBusinessAddress] = useState(business?.businessAddress ?? '')
  const [businessCity, setBusinessCity] = useState(business?.businessCity ?? '')
  const [businessProvince, setBusinessProvince] = useState(business?.businessProvince ?? '')

  const openEditor = () => {
    setBusinessName(business?.businessName ?? '')
    setBusinessSector((business?.businessSector as AlumniBusinessSector) || 'PETERNAKAN')
    setBusinessAddress(business?.businessAddress ?? '')
    setBusinessCity(business?.businessCity ?? '')
    setBusinessProvince(business?.businessProvince ?? '')
    setError('')
    setNotice('')
    setEditing(true)
  }

  const normalizeCapitalization = () => {
    setBusinessName((prev) => formatCapitalizedWords(prev))
    setBusinessAddress((prev) => formatCapitalizedWords(prev))
    setBusinessCity((prev) => formatCapitalizedWords(prev))
    setBusinessProvince((prev) => formatCapitalizedWords(prev))
  }

  const handleSave = () => {
    setError('')
    setNotice('')
    startTransition(async () => {
      try {
        const result = await updateAlumniProcurementDetails(applicationId, {
          business: {
            businessName,
            businessSector,
            businessAddress,
            businessCity,
            businessProvince,
          },
        })
        if (!result.ok) {
          setError(result.message)
          return
        }
        setEditing(false)
        setNotice('Identitas unit usaha diperbarui.')
        if (onRefresh) {
          void onRefresh()
        } else {
          window.setTimeout(() => router.refresh(), 0)
        }
      } catch {
        setError('Identitas unit usaha belum dapat disimpan. Muat ulang halaman lalu coba lagi.')
      }
    })
  }

  const displayAddress = [
    business?.businessAddress,
    business?.businessCity,
    business?.businessProvince,
  ]
    .filter(Boolean)
    .join(', ')
  const displaySector = business?.businessSector
    ? (ALUMNI_BUSINESS_SECTOR_LABELS[business.businessSector as AlumniBusinessSector] ??
      business.businessSector)
    : 'Belum diisi'

  return (
    <section aria-labelledby="alumni-business-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4
          className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500"
          id="alumni-business-heading"
        >
          Identitas unit usaha
        </h4>
        {!akadIssued && !editing && (
          <button
            className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
            onClick={openEditor}
            type="button"
          >
            Edit Identitas &amp; Alamat
          </button>
        )}
      </div>
      {notice && (
        <p className="mt-1.5 border-l-2 border-emerald-500 pl-2.5 text-[11px] font-medium text-emerald-800">
          {notice}
        </p>
      )}
      {editing ? (
        <div className="mt-2 space-y-3 border-y border-slate-200 py-3">
          {error && (
            <p className="border-l-2 border-rose-500 pl-2.5 text-[11px] font-medium text-rose-700">
              {error}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Nama unit usaha</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                onChange={(e) => setBusinessName(e.target.value)}
                value={businessName}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Sektor usaha</span>
              <select
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                onChange={(e) => setBusinessSector(e.target.value as AlumniBusinessSector)}
                value={businessSector}
              >
                {(
                  Object.entries(ALUMNI_BUSINESS_SECTOR_LABELS) as [AlumniBusinessSector, string][]
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-600">
                Alamat lokasi usaha (Desa/Jalan, Kecamatan)
              </span>
              <textarea
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                onChange={(e) => setBusinessAddress(e.target.value)}
                rows={2}
                value={businessAddress}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Kabupaten / Kota</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                onChange={(e) => setBusinessCity(e.target.value)}
                value={businessCity}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Provinsi</span>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--primary)] focus:outline-none"
                onChange={(e) => setBusinessProvince(e.target.value)}
                value={businessProvince}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              className="text-[11px] font-semibold text-slate-600 hover:text-[var(--primary)] hover:underline"
              onClick={normalizeCapitalization}
              type="button"
            >
              Rapikan kapital
            </button>
            <div className="flex items-center gap-2">
              <button
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                disabled={pending}
                onClick={() => setEditing(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                disabled={pending}
                onClick={handleSave}
                type="button"
              >
                {pending ? 'Menyimpan…' : 'Simpan Identitas'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <dl className="mt-1 grid divide-y divide-slate-200 border-y border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="min-w-0 py-2.5 sm:pr-4">
            <dt className="text-[11px] text-slate-500">Nama unit usaha</dt>
            <dd className="mt-0.5 break-words font-semibold text-slate-900">
              {business?.businessName || 'Belum diisi'}
            </dd>
          </div>
          <div className="min-w-0 py-2.5 sm:pl-4">
            <dt className="text-[11px] text-slate-500">Sektor usaha</dt>
            <dd className="mt-0.5 break-words font-semibold text-slate-900">{displaySector}</dd>
          </div>
          <div className="min-w-0 py-2.5 sm:col-span-2 sm:border-t sm:border-slate-200">
            <dt className="text-[11px] text-slate-500">Alamat usaha</dt>
            <dd className="mt-0.5 break-words font-semibold text-slate-900">
              {displayAddress || 'Belum diisi'}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}

export function AlumniItemsSection({
  applicationId,
  items,
  totalAssetCost,
  akadIssued,
  onRefresh,
}: {
  applicationId: string
  items: ItemProcurementPlan[]
  totalAssetCost: number
  akadIssued: boolean
  onRefresh?: () => void | Promise<void>
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [draftItems, setDraftItems] = useState<ItemProcurementPlan[]>(items)

  const itemTotal = items.reduce((sum, item) => sum + (Number(item.estimatedCost) || 0), 0)

  const openEditor = () => {
    setDraftItems(
      items.length > 0
        ? items.map((item) => ({
            itemName: item.itemName ?? '',
            quantity: item.quantity ?? '',
            specification: item.specification ?? '',
            supplierName: item.supplierName ?? '',
            estimatedCost: Number(item.estimatedCost) || 0,
          }))
        : [
            {
              itemName: '',
              quantity: '',
              specification: '',
              supplierName: '',
              estimatedCost: totalAssetCost,
            },
          ],
    )
    setError('')
    setNotice('')
    setEditing(true)
  }

  const updateRow = (index: number, field: keyof ItemProcurementPlan, value: string | number) => {
    setDraftItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    )
  }

  const handleSave = () => {
    setError('')
    setNotice('')
    startTransition(async () => {
      try {
        const result = await updateAlumniProcurementDetails(applicationId, { items: draftItems })
        if (!result.ok) {
          setError(result.message)
          return
        }
        setEditing(false)
        setNotice('Rincian objek Pasal 2 berhasil diperbarui.')
        if (onRefresh) {
          void onRefresh()
        } else {
          window.setTimeout(() => router.refresh(), 0)
        }
      } catch {
        setError('Rincian objek belum dapat disimpan. Muat ulang halaman lalu coba lagi.')
      }
    })
  }

  return (
    <section aria-labelledby="alumni-items-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-2">
        <div>
          <h4
            className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-700"
            id="alumni-items-heading"
          >
            Rencana pengadaan barang modal
          </h4>
          <p className="mt-1 text-[11px] text-slate-500">
            Objek jual beli yang menjadi dasar harga pokok (Tsamān) · Pasal 2 akad
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-slate-500">{items.length} item</span>
          {!akadIssued && !editing && (
            <button
              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
              onClick={openEditor}
              type="button"
            >
              Edit Rincian Objek
            </button>
          )}
        </div>
      </div>
      {notice && (
        <p className="mt-2 border-l-2 border-emerald-500 pl-2.5 text-[11px] font-medium text-emerald-800">
          {notice}
        </p>
      )}
      {editing ? (
        <div className="mt-3 space-y-3 border-b border-slate-200 pb-4">
          {error && (
            <p className="border-l-2 border-rose-500 pl-2.5 text-[11px] font-medium text-rose-700">
              {error}
            </p>
          )}
          {draftItems.map((item, idx) => (
            <div className="space-y-2 border-l-2 border-slate-200 pl-3" key={idx}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Objek #{idx + 1}</span>
                {draftItems.length > 1 && (
                  <button
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                    onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    type="button"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--primary)] focus:outline-none"
                  onChange={(e) => updateRow(idx, 'itemName', e.target.value)}
                  placeholder="Nama / jenis barang modal"
                  value={item.itemName}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--primary)] focus:outline-none"
                  onChange={(e) => updateRow(idx, 'quantity', e.target.value)}
                  placeholder="Jumlah & satuan (mis. 1 bidang 500 m²)"
                  value={item.quantity ?? ''}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--primary)] focus:outline-none"
                  onChange={(e) => updateRow(idx, 'specification', e.target.value)}
                  placeholder="Spesifikasi / merek / ukuran"
                  value={item.specification ?? ''}
                />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--primary)] focus:outline-none"
                  onChange={(e) => updateRow(idx, 'supplierName', e.target.value)}
                  placeholder="Nama toko / penjual pihak ketiga"
                  value={item.supplierName ?? ''}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Rp</span>
                <input
                  className="w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-[var(--primary)] focus:outline-none"
                  inputMode="numeric"
                  onChange={(e) =>
                    updateRow(idx, 'estimatedCost', Number(e.target.value.replace(/\D/g, '')) || 0)
                  }
                  placeholder="Pagu harga perolehan"
                  value={item.estimatedCost > 0 ? item.estimatedCost.toLocaleString('id-ID') : ''}
                />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
              onClick={() =>
                setDraftItems((prev) => [
                  ...prev,
                  {
                    itemName: '',
                    quantity: '',
                    specification: '',
                    supplierName: '',
                    estimatedCost: 0,
                  },
                ])
              }
              type="button"
            >
              + Tambah objek barang
            </button>
            <div className="flex items-center gap-2">
              <button
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                disabled={pending}
                onClick={() => setEditing(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                disabled={pending}
                onClick={handleSave}
                type="button"
              >
                {pending ? 'Menyimpan…' : 'Simpan Rincian Objek'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden sm:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-300 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-12 py-2.5 pr-3">No.</th>
                  <th className="py-2.5 pr-4">Nama barang / jumlah</th>
                  <th className="py-2.5 pr-4">Spesifikasi / penjual</th>
                  <th className="py-2.5 text-right">Harga perolehan (nota)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item, index) => (
                  <tr key={`${item.itemName}-${index}`}>
                    <td className="py-3 pr-3 text-slate-500">{index + 1}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {item.itemName || 'Belum diberi nama'}
                      <span
                        className={`block text-[11px] font-normal ${item.quantity ? 'text-slate-500' : 'text-amber-700'}`}
                      >
                        Jumlah: {item.quantity || 'Belum dilengkapi'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <span className={item.specification ? '' : 'text-amber-700'}>
                        {item.specification || 'Spesifikasi belum dilengkapi'}
                      </span>
                      <span
                        className={`block text-[11px] ${item.supplierName ? 'text-slate-500' : 'text-amber-700'}`}
                      >
                        Penjual: {item.supplierName || 'Belum dilengkapi'}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-slate-900">
                      {formatRupiah(item.estimatedCost)}
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td className="py-4 text-slate-500" colSpan={4}>
                      Belum ada barang yang direncanakan.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t border-slate-300">
                <tr>
                  <td className="py-3 pr-3" colSpan={3}>
                    Total estimasi daftar pengadaan
                  </td>
                  <td className="py-3 text-right font-bold tabular-nums text-slate-900">
                    {formatRupiah(itemTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="divide-y divide-slate-200 sm:hidden">
            {items.map((item, index) => (
              <div
                className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 py-3"
                key={`${item.itemName}-${index}`}
              >
                <span className="text-slate-500">{index + 1}.</span>
                <div className="min-w-0">
                  <p className="break-words font-medium text-slate-900">
                    {item.itemName || 'Belum diberi nama'}
                  </p>
                  <p className="mt-0.5 break-words text-[11px] text-slate-500">
                    {item.quantity ? `Jumlah: ${item.quantity}` : 'Jumlah belum dilengkapi'} ·{' '}
                    {item.specification || 'Spesifikasi belum dicatat'}
                  </p>
                </div>
                <strong className="max-w-28 text-right text-[11px] text-slate-900">
                  {formatRupiah(item.estimatedCost)}
                </strong>
              </div>
            ))}
            {items.length === 0 && (
              <p className="py-4 text-slate-500">Belum ada barang yang direncanakan.</p>
            )}
            <div className="flex justify-between gap-3 py-3 font-bold text-slate-900">
              <span>Total estimasi daftar pengadaan</span>
              <span className="shrink-0">{formatRupiah(itemTotal)}</span>
            </div>
          </div>
        </>
      )}
      {items.length > 0 && itemTotal !== totalAssetCost && (
        <p className="border-t border-amber-200 py-2.5 text-[11px] leading-5 text-amber-900">
          Periksa kembali: total daftar pengadaan berbeda dari pagu total objek (
          {formatRupiah(totalAssetCost)}) sebesar{' '}
          {formatRupiah(Math.abs(itemTotal - totalAssetCost))}.
        </p>
      )}
    </section>
  )
}

export function Pasal2ReadinessChecklist({
  business,
  items,
  totalAssetCost,
}: {
  business?: EditableAlumniBusiness | null
  items: ItemProcurementPlan[]
  totalAssetCost: number
}) {
  const itemTotal = items.reduce((sum, item) => sum + (Number(item.estimatedCost) || 0), 0)
  const checks = [
    {
      label: 'Identitas unit usaha & alamat',
      ok: Boolean(business?.businessName?.trim() && business?.businessAddress?.trim()),
    },
    {
      label: 'Nama / jenis barang modal',
      ok: items.length > 0 && items.every((item) => Boolean(item.itemName?.trim())),
    },
    {
      label: 'Jumlah & satuan objek',
      ok: items.length > 0 && items.every((item) => Boolean(item.quantity?.trim())),
    },
    {
      label: 'Spesifikasi / merek / ukuran',
      ok: items.length > 0 && items.every((item) => Boolean(item.specification?.trim())),
    },
    {
      label: 'Nama toko / penjual pihak ketiga',
      ok: items.length > 0 && items.every((item) => Boolean(item.supplierName?.trim())),
    },
    {
      label: 'Total estimasi sesuai pagu objek',
      ok: items.length > 0 && itemTotal === totalAssetCost,
    },
  ]
  const missingCount = checks.filter((c) => !c.ok).length

  return (
    <div className="space-y-2 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          Checklist Kesiapan Pasal 2 (Wajib Sebelum Akad Terbit)
        </p>
        <span
          className={`text-[11px] font-semibold ${
            missingCount === 0 ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {missingCount === 0 ? 'Lengkap' : `${missingCount} perlu dilengkapi`}
        </span>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {checks.map((check) => (
          <div
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
              check.ok
                ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                : 'border-amber-200 bg-amber-50/60 text-amber-900'
            }`}
            key={check.label}
          >
            <span className="font-bold">{check.ok ? '✓' : '!'}</span>
            <span className="truncate">{check.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
