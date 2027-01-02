'use client'

/**
 * Popup pembaruan aplikasi.
 * - "tersedia": halaman masih memakai versi lama padahal versi baru sudah tayang → ajak muat ulang.
 * - "tampil-baru": pengguna lama yang pertama kali membuka tampilan VentureGo → diberi tahu sekali.
 * Versi = commit yang di-build (`NEXT_PUBLIC_APP_VERSION` di next.config.ts).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { VSuccess } from './brand'
import { ProgressButton } from './ui'

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION
const SEEN_KEY = 'venturego-tampilan'
/** Ganti nilainya hanya bila ada perubahan besar yang perlu diumumkan lagi. */
const LOOK = '2027-01'
const CHECK_EVERY = 10 * 60_000
const MIN_GAP = 60_000
const SNOOZE = 60 * 60_000

type Notice = 'tersedia' | 'tampil-baru' | null

const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const hasNewerVersion = async () => {
  try {
    const response = await fetch('/api/version', { cache: 'no-store' })
    if (!response.ok) return false
    const { version } = (await response.json()) as { version?: string }
    return !!version && version !== VERSION
  } catch {
    return false // sedang luring; dicek lagi nanti
  }
}

export function AppUpdate() {
  const [notice, setNotice] = useState<Notice>(null)
  const [updating, setUpdating] = useState(false)
  const snoozedUntil = useRef(0)

  // Service worker yang sudah terpasang sebelum penanda ada = pengguna versi lama.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const register = async () => {
      try {
        const returning = !!(await navigator.serviceWorker.getRegistration('/'))
        if (localStorage.getItem(SEEN_KEY) !== LOOK) {
          if (returning) setNotice((current) => current ?? 'tampil-baru')
          else localStorage.setItem(SEEN_KEY, LOOK)
        }
      } catch {
        // Penyimpanan diblokir: lewati pemberitahuan, aplikasi tetap berjalan.
      }
      await navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((error: unknown) => console.warn('[PWA] Service worker registration failed.', error))
    }
    // Komponen bisa terpasang setelah event `load`; daftarkan langsung bila begitu.
    if (document.readyState === 'complete') {
      void register()
      return
    }
    const onLoad = () => void register()
    window.addEventListener('load', onLoad, { once: true })
    return () => window.removeEventListener('load', onLoad)
  }, [])

  useEffect(() => {
    let active = true
    let lastCheck = Date.now()
    const check = async () => {
      const now = Date.now()
      if (document.hidden || now - lastCheck < MIN_GAP || now < snoozedUntil.current) return
      lastCheck = now
      if ((await hasNewerVersion()) && active) setNotice('tersedia')
    }
    const onWake = () => void check()
    const timer = window.setInterval(onWake, CHECK_EVERY)
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    window.addEventListener('online', onWake)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('online', onWake)
    }
  }, [])

  if (!notice) return null

  if (notice === 'tersedia') {
    return (
      <UpdateDialog
        confirmLabel="Perbarui sekarang"
        key="tersedia"
        later="Nanti saja"
        onClose={() => {
          snoozedUntil.current = Date.now() + SNOOZE
          setNotice(null)
        }}
        onConfirm={() => {
          setUpdating(true)
          window.location.reload()
        }}
        pending={updating}
        title="Versi terbaru sudah tersedia"
      >
        <p>
          Anda masih memakai versi lama. Perbarui agar tampilan dan fiturnya sesuai versi terbaru.
        </p>
        <p>Jika sedang mengisi formulir, simpan dulu. Isian yang belum tersimpan bisa hilang.</p>
      </UpdateDialog>
    )
  }

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, LOOK)
    } catch {
      // Tidak tersimpan: pemberitahuan dapat muncul lagi pada kunjungan berikutnya.
    }
    setNotice(null)
  }
  return (
    <UpdateDialog
      confirmLabel="Mengerti"
      key="tampil-baru"
      onClose={close}
      onConfirm={close}
      title="Aplikasi sudah diperbarui"
    >
      <p>
        VentureGo kini punya logo dan tampilan baru. Akun, data, dan cara masuk Anda tetap sama.
      </p>
      {isInstalled() && (
        <p>
          Jika ikon di layar utama masih yang lama, hapus aplikasinya lalu pasang lagi. Data Anda
          tidak ikut terhapus.
        </p>
      )}
    </UpdateDialog>
  )
}

function UpdateDialog({
  title,
  children,
  confirmLabel,
  later,
  pending = false,
  onConfirm,
  onClose,
}: {
  title: string
  children: React.ReactNode
  confirmLabel: string
  later?: string
  pending?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      aria-describedby="app-update-body"
      aria-labelledby="app-update-title"
      className="confirm-dialog update-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) onClose()
      }}
      onClose={(event) => {
        if (!event.currentTarget.open && !pending) onClose()
      }}
      ref={ref}
    >
      <div className="flex flex-col items-center p-6 text-center">
        <VSuccess size={56} />
        <h2
          className="mt-4 text-lg font-semibold tracking-tight text-[var(--ink)]"
          id="app-update-title"
        >
          {title}
        </h2>
        <div
          className="mt-2 space-y-2 text-sm leading-relaxed text-[var(--muted)]"
          id="app-update-body"
        >
          {children}
        </div>
        <div className="mt-5 grid w-full gap-2">
          <ProgressButton
            className="w-full"
            onClick={onConfirm}
            pending={pending}
            pendingLabel="Memperbarui…"
            type="button"
          >
            {confirmLabel}
          </ProgressButton>
          {later && (
            <button
              className="btn w-full text-[var(--ink-2)] hover:bg-[var(--surface-3)]"
              disabled={pending}
              onClick={onClose}
              type="button"
            >
              {later}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
