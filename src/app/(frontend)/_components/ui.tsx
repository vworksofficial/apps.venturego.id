'use client'

/**
 * Komponen interaksi bersama (docs/DESAIN.md § Gerak & interaksi):
 * Switch · Pills · Glide · ProgressButton · SearchExpand · CopyButton · RupiahInput
 * FieldError · FormAlert · DisabledReason · Burst · useShake
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { groupThousands, nextRupiahDraft, parseRupiahLoose } from '@/lib/loose-input'
import { VLoader } from './brand'

const ICONS = {
  alert: 'M12 8v5m0 3.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  close: 'm6 6 12 12M18 6 6 18',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  info: 'M12 11v5m0-8.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  search: 'm20 20-4.2-4.2M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z',
}

function Icon({ name, className = 'size-4' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

/** Toggle squash: kenop memipih saat ditekan, lalu memantul ke sisi baru. */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label className="block text-sm font-semibold text-[var(--ink)]" htmlFor={id}>
          {label}
        </label>
        {description && (
          <p className="field-hint" id={`${id}-d`}>
            {description}
          </p>
        )}
      </div>
      <button
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        className="switch"
        disabled={disabled}
        id={id}
        onClick={() => onChange(!checked)}
        role="switch"
        type="button"
      >
        <span className="switch-knob" />
      </button>
    </div>
  )
}

export type PillOption<T extends string> = { value: T; label: ReactNode; count?: number }

/** Tap pill glide: latar putih meluncur ke pilihan aktif. Tombol panah memindah pilihan. */
export function Pills<T extends string>({
  options,
  value,
  onChange,
  label,
  fill = false,
  className = '',
}: {
  options: readonly PillOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Nama kelompok untuk pembaca layar */
  label: string
  /** Bagi rata selebar induk */
  fill?: boolean
  className?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const box = wrap.current
    const indicator = bar.current
    if (!box || !indicator) return
    const place = () => {
      const active = box.querySelector<HTMLElement>('[aria-checked="true"]')
      if (!active) return
      indicator.style.width = `${active.offsetWidth}px`
      indicator.style.transform = `translateX(${active.offsetLeft}px)`
      // Hanya geser isi pil, jangan halaman.
      const overflowRight = active.offsetLeft + active.offsetWidth - box.clientWidth
      if (active.offsetLeft < box.scrollLeft) box.scrollLeft = active.offsetLeft
      else if (overflowRight > box.scrollLeft) box.scrollLeft = overflowRight
    }
    place()
    // Transisi baru hidup setelah posisi awal terpasang, supaya tidak meluncur saat halaman dibuka.
    const frame = requestAnimationFrame(() => indicator.setAttribute('data-ready', ''))
    const observer = new ResizeObserver(place)
    observer.observe(box)
    for (const child of box.children) if (child !== indicator) observer.observe(child)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [value, options.length])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = options.findIndex((option) => option.value === value)
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    wrap.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }

  return (
    <div
      aria-label={label}
      className={`pills ${fill ? 'pills--fill' : ''} ${className}`}
      onKeyDown={onKeyDown}
      ref={wrap}
      role="radiogroup"
    >
      <span aria-hidden="true" className="pills-indicator" ref={bar} />
      {options.map((option) => (
        <button
          aria-checked={option.value === value}
          className="pill"
          key={option.value}
          onClick={() => option.value !== value && onChange(option.value)}
          role="radio"
          tabIndex={option.value === value ? 0 : -1}
          type="button"
        >
          {option.label}
          {!!option.count && <span className="pill-count">{option.count}</span>}
        </button>
      ))}
    </div>
  )
}

/**
 * Latar aktif yang meluncur untuk menu dan tab buatan sendiri, mendatar maupun menurun.
 * Induk harus `relative`, dan butir aktifnya memakai `data-active`. `active` memicu pengukuran ulang.
 */
export function Glide({ active, className = '' }: { active: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const bar = ref.current
    const box = bar?.parentElement
    const target = box?.querySelector<HTMLElement>('[data-active]')
    bar?.toggleAttribute('data-hidden', !target)
    if (!bar || !box || !target) return
    const place = () => {
      bar.style.width = `${target.offsetWidth}px`
      bar.style.height = `${target.offsetHeight}px`
      bar.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`
      const overflowRight = target.offsetLeft + target.offsetWidth - box.clientWidth
      if (target.offsetLeft < box.scrollLeft) box.scrollLeft = target.offsetLeft
      else if (overflowRight > box.scrollLeft) box.scrollLeft = overflowRight
    }
    place()
    const frame = requestAnimationFrame(() => bar.setAttribute('data-ready', ''))
    const observer = new ResizeObserver(place)
    observer.observe(box)
    for (const item of box.children) if (item !== bar) observer.observe(item)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [active])

  return <span aria-hidden="true" className={`glide ${className}`} ref={ref} />
}

/**
 * Button to progress: label → logo V + teks proses + batang isi → hijau + centang.
 * Isi `disabledReason` untuk menonaktifkan tombol sekaligus menjelaskan alasannya di bawahnya.
 */
export function ProgressButton({
  pending,
  done = false,
  children,
  pendingLabel = 'Memproses…',
  doneLabel = 'Berhasil',
  disabledReason,
  variant = 'primary',
  type = 'submit',
  form,
  onClick,
  className = '',
}: {
  pending: boolean
  done?: boolean
  children: ReactNode
  pendingLabel?: string
  doneLabel?: string
  disabledReason?: string | false | null
  /** "success" = menyetujui atau mencatat uang masuk */
  variant?: 'primary' | 'outline' | 'danger' | 'success'
  type?: 'submit' | 'button'
  /** id formulir bila tombol berada di luarnya */
  form?: string
  onClick?: () => void
  /** Kelas tambahan untuk tombol, mis. "w-full" */
  className?: string
}) {
  const hintId = useId()
  const blocked = !!disabledReason && !pending && !done
  return (
    <>
      <button
        aria-busy={pending || undefined}
        aria-describedby={blocked ? hintId : undefined}
        className={`btn btn-${variant} ${className}`}
        data-busy={pending || undefined}
        data-done={(done && !pending) || undefined}
        disabled={blocked || pending}
        form={form}
        onClick={onClick}
        type={type}
      >
        <span aria-hidden="true" className="btn-progress" />
        {pending ? (
          <>
            <VLoader size={18} variant="line" />
            {pendingLabel}
          </>
        ) : done ? (
          <>
            <Icon className="pop size-4" name="check" />
            {doneLabel}
          </>
        ) : (
          children
        )}
      </button>
      {blocked && <DisabledReason id={hintId}>{disabledReason}</DisabledReason>}
    </>
  )
}

/** Alasan sebuah tombol nonaktif. Hubungkan lewat `aria-describedby`. */
export function DisabledReason({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p className="field-hint flex items-start gap-1.5" id={id}>
      <Icon className="mt-px size-3.5" name="info" />
      <span>{children}</span>
    </p>
  )
}

/** Pesan di bawah kolom. Tulis cara memperbaikinya, bukan hanya "tidak valid". */
export function FieldError({
  children,
  id,
  live = true,
}: {
  children?: ReactNode
  id?: string
  /** false bila banyak galat muncul sekaligus dan sudah ada ringkasan (FormAlert) */
  live?: boolean
}) {
  if (!children) return null
  return (
    <p className="field-error" id={id} role={live ? 'alert' : undefined}>
      <Icon className="mt-px size-3.5" name="alert" />
      <span>{children}</span>
    </p>
  )
}

const ALERT_TONES = {
  danger: 'shake bg-[var(--danger-soft)] text-[var(--danger)] ring-[var(--danger)]/25',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
}

/**
 * Pesan untuk satu formulir atau halaman. Beri `key` baru tiap kegagalan agar goyangannya terulang.
 * "danger" = tindakan gagal · "warning" = data belum bisa dimuat · "success" = berhasil
 */
export function FormAlert({
  children,
  tone = 'danger',
  onClose,
}: {
  children?: ReactNode
  tone?: keyof typeof ALERT_TONES
  /** Isi bila pesannya boleh ditutup */
  onClose?: () => void
}) {
  if (!children) return null
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ring-1 ${ALERT_TONES[tone]}`}
      role={tone === 'success' ? 'status' : 'alert'}
    >
      <Icon
        className={`mt-0.5 size-4 ${tone === 'success' ? 'pop' : ''}`}
        name={tone === 'success' ? 'check' : 'alert'}
      />
      <div className="min-w-0">{children}</div>
      {onClose && (
        <button
          aria-label="Tutup pesan"
          className="-my-1 -mr-2 ml-auto grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/5"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}

/** Pesan melayang di atas navigasi bawah, untuk daftar panjang yang ujungnya tidak terlihat. */
export function Toast({
  children,
  tone,
  onClose,
}: {
  children?: ReactNode
  tone: 'danger' | 'success'
  onClose: () => void
}) {
  // Kabar baik hilang sendiri; galat menunggu ditutup.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!children || tone !== 'success') return
    const timer = setTimeout(() => close.current(), 5000)
    return () => clearTimeout(timer)
  }, [children, tone])
  if (!children) return null
  return (
    <div className="toast">
      <FormAlert tone={tone}>{children}</FormAlert>
      <button aria-label="Tutup pesan" className="toast-close" onClick={onClose} type="button">
        <Icon name="close" />
      </button>
    </div>
  )
}

const BURST_COLORS = ['var(--primary)', 'var(--sun)', '#22c55e']

/** Percikan titik dari tengah induk (`relative`). Ganti `key` untuk memutar ulang. */
export function Burst({ count = 12, distance = 44 }: { count?: number; distance?: number }) {
  return (
    <span aria-hidden="true" className="burst">
      {Array.from({ length: count }, (_, index) => (
        <i
          key={index}
          style={
            {
              '--a': `${(360 / count) * index}deg`,
              '--d': `-${distance + (index % 3) * 10}px`,
              '--c': BURST_COLORS[index % BURST_COLORS.length],
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}

/** const [shakeKey, shake] = useShake() → <div key={shakeKey} className={shakeKey ? 'shake' : ''}> */
export function useShake(): [number, () => void] {
  const [key, setKey] = useState(0)
  return [key, useCallback(() => setKey((current) => current + 1), [])]
}

/** Salin teks. Hijau dan memercik bila berhasil; bila browser menolak, pesannya jujur. */
export function CopyButton({
  value,
  label = 'Salin',
  className = '',
}: {
  value: string
  label?: string
  className?: string
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [shot, setShot] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    let copied = true
    try {
      await navigator.clipboard.writeText(value)
      navigator.vibrate?.(12)
    } catch {
      copied = false
    }
    setState(copied ? 'copied' : 'failed')
    setShot((current) => current + 1)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), copied ? 1800 : 4000)
  }

  const text = { idle: label, copied: 'Tersalin', failed: 'Gagal, salin manual' }[state]
  return (
    <span className="relative inline-flex">
      <button
        className={`btn btn-outline btn-sm ${className}`}
        data-done={state === 'copied' || undefined}
        onClick={copy}
        type="button"
      >
        <span className={`inline-flex items-center gap-1.5 ${shot ? 'pop' : ''}`} key={shot}>
          <Icon className="size-3.5" name={state === 'copied' ? 'check' : 'copy'} />
          {text}
        </span>
      </button>
      {state === 'copied' && <Burst count={10} distance={32} key={shot} />}
      <span aria-live="polite" className="sr-only">
        {state === 'idle' ? '' : text}
      </span>
    </span>
  )
}

/** Tombol "/" memindahkan fokus ke kolom pencarian, kecuali saat sedang mengetik. */
export function useSlashFocus(input: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return
      // Jangan mencuri fokus dari dialog atau panel yang sedang terbuka.
      if (!input.current || document.querySelector('[aria-modal="true"], dialog[open]')) return
      event.preventDefault()
      input.current.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [input])
}

/** Search expand: ikon melebar jadi kolom. "/" membuka, Esc mengosongkan dan menutup. */
export function SearchExpand({
  value,
  onChange,
  label,
  placeholder = 'Cari…',
  pending = false,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
  pending?: boolean
}) {
  const [focused, setFocused] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const open = focused || value !== ''
  useSlashFocus(input)

  return (
    <div className="search-expand" data-open={open || undefined} role="search">
      <button
        aria-label={`${label} (tekan /)`}
        className="grid size-10 shrink-0 place-items-center text-slate-500"
        onClick={() => input.current?.focus()}
        tabIndex={open ? -1 : 0}
        type="button"
      >
        {pending ? <VLoader size={18} variant="line" /> : <Icon name="search" />}
      </button>
      <input
        aria-label={label}
        className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          onChange('')
          event.currentTarget.blur()
        }}
        placeholder={placeholder}
        ref={input}
        tabIndex={open ? 0 : -1}
        type="text"
        value={value}
      />
      {value && (
        <button
          aria-label="Hapus pencarian"
          className="mr-1.5 grid size-7 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
          type="button"
        >
          <Icon className="size-3.5" name="close" />
        </button>
      )}
    </div>
  )
}

/**
 * Nominal rupiah dengan hukum Postel: "1.250.000", "1,5jt", "500rb". Selama belum terbaca,
 * `onChange` menerima null (bukan angka lama) supaya formulir tidak mengirim nominal yang salah.
 */
export function RupiahInput({
  value,
  onChange,
  id,
  className = '',
  placeholder = '0',
  invalid = false,
  disabled,
  inputMode,
}: {
  value: number | null
  /** `text` membedakan kosong dari tidak terbaca: keduanya null. */
  onChange: (value: number | null, text: string) => void
  id?: string
  className?: string
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  /** "decimal" = papan angka di HP, tanpa huruf "jt"/"rb" */
  inputMode?: 'decimal'
}) {
  const hintId = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const tidy = value === null ? '' : groupThousands(value)
  const shown = draft ?? tidy
  const unreadable = shown.trim() !== '' && parseRupiahLoose(shown) === null
  const converted = draft !== null && !unreadable && value !== null && /[a-z,]/i.test(draft)
  const showError = unreadable && (!focused || invalid)

  return (
    <div>
      <div className={`rupiah-input ${className}`} data-invalid={showError || invalid || undefined}>
        <span aria-hidden="true">Rp</span>
        <input
          aria-describedby={showError || converted ? hintId : undefined}
          aria-invalid={showError || invalid || undefined}
          autoComplete="off"
          disabled={disabled}
          id={id}
          inputMode={inputMode}
          maxLength={28}
          onBlur={() => {
            setFocused(false)
            if (!unreadable) setDraft(null)
          }}
          onChange={(event) => {
            const next = nextRupiahDraft(shown, event.target.value)
            setDraft(next)
            onChange(parseRupiahLoose(next), next)
          }}
          onFocus={() => setFocused(true)}
          placeholder={placeholder}
          type="text"
          value={shown}
        />
      </div>
      {showError ? (
        <FieldError id={hintId}>
          Nominal belum terbaca. Ketik angkanya, misalnya 1.250.000, atau singkat seperti 1,5jt dan
          500rb.
        </FieldError>
      ) : (
        converted && (
          <p className="field-hint" id={hintId}>
            = Rp {tidy}
          </p>
        )
      )}
    </div>
  )
}
