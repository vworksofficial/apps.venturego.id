'use client'

import { useState } from 'react'
import {
  CopyButton,
  FieldError,
  FormAlert,
  Pills,
  ProgressButton,
  RupiahInput,
  SearchExpand,
  Switch,
  useShake,
} from '../_components/ui'
import { normalizePhoneId } from '@/lib/loose-input'

const FILTERS = [
  { value: 'semua', label: 'Semua', count: 12 },
  { value: 'program', label: 'Program' },
  { value: 'pembayaran', label: 'Pembayaran', count: 3 },
  { value: 'dokumen', label: 'Dokumen' },
] as const

/** Demo interaksi. Semua keadaan lokal; tidak ada permintaan ke server. */
export function Interactions() {
  const [on, setOn] = useState(true)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('semua')
  const [amount, setAmount] = useState<number | null>(null)
  const [phone, setPhone] = useState('')
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<'idle' | 'pending' | 'done'>('idle')
  const [shakeKey, shake] = useShake()

  const save = () => {
    setStage('pending')
    setTimeout(() => setStage('done'), 1800)
    setTimeout(() => setStage('idle'), 3600)
  }

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-4 md:col-span-2">
      <h2 className="text-sm font-semibold text-slate-500">Interaksi</h2>
      <Switch
        checked={on}
        description="Tekan dan tahan untuk melihat kenop memipih."
        label="Rekening aktif"
        onChange={setOn}
      />
      <Pills label="Filter contoh" onChange={setFilter} options={FILTERS} value={filter} />
      <div className="max-w-[350px]">
        <Pills fill label="Filter penuh" onChange={setFilter} options={FILTERS} value={filter} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="demo-nominal">
            Nominal
          </label>
          <RupiahInput id="demo-nominal" onChange={setAmount} value={amount} />
          <output className="field-hint block" data-testid="nominal">
            {String(amount)}
          </output>
        </div>
        <div>
          <label className="field-label" htmlFor="demo-wa">
            Nomor WhatsApp <span>(opsional)</span>
          </label>
          <input
            className="field-input"
            id="demo-wa"
            inputMode="tel"
            onBlur={() => setPhone(normalizePhoneId(phone))}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0812 3456 7890"
            value={phone}
          />
        </div>
      </div>
      <div>
        <ProgressButton
          disabledReason={!amount && 'Isi nominal untuk mengaktifkan tombol ini.'}
          done={stage === 'done'}
          doneLabel="Tersimpan"
          onClick={save}
          pending={stage === 'pending'}
          pendingLabel="Menyimpan…"
          type="button"
        >
          Simpan
        </ProgressButton>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <CopyButton label="Salin rekening" value="1234567890" />
        <SearchExpand label="Cari contoh" onChange={setQuery} value={query} />
        <button className="btn btn-danger btn-sm" onClick={shake} type="button">
          Goyangkan pesan
        </button>
      </div>
      <FormAlert key={shakeKey}>Periksa 1 kolom yang ditandai merah.</FormAlert>
      <FieldError>Format email belum benar. Contoh yang benar: nama@gmail.com</FieldError>
    </section>
  )
}
