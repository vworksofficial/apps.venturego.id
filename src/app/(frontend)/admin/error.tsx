'use client'

import { useEffect } from 'react'
import { VMark } from '../_components/brand'

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[admin] route error', { message: error.message, digest: error.digest })
  }, [error])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--surface-2)] p-6 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <VMark className="mx-auto" size={52} title="VentureGo" />
        <h1 className="mt-4 text-base font-bold text-slate-900">
          Halaman admin sementara gagal dimuat
        </h1>
        <p className="mt-1.5 text-xs leading-5 text-slate-600">
          Perubahan yang sudah disimpan biasanya tetap aman di database. Silakan coba muat ulang
          untuk menampilkan data terbaru.
        </p>
        {error.digest && (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-500">
            Kode referensi: {error.digest}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
            onClick={() => reset()}
            type="button"
          >
            Coba Lagi
          </button>
          <button
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            onClick={() => window.location.reload()}
            type="button"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    </main>
  )
}
