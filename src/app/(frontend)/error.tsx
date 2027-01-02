'use client'

import { useEffect } from 'react'

export default function FrontendError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[app] route error', { message: error.message, digest: error.digest })
  }, [error])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f8f9fd] p-6 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <svg
            aria-hidden="true"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path
              d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h1 className="mt-4 text-base font-bold text-slate-900">
          Halaman sementara tidak dapat dimuat
        </h1>
        <p className="mt-1.5 text-xs leading-5 text-slate-600">
          Terjadi kendala sementara pada server atau versi halaman perlu diperbarui. Silakan coba
          lagi atau muat ulang.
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
