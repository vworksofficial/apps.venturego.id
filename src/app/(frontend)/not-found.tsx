import Link from 'next/link'
import { VMark } from './_components/brand'

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--canvas)] p-6 text-center">
      <span className="v-once inline-flex">
        <VMark size={72} title="VentureGo" />
      </span>
      <h1 className="mt-6 text-xl font-bold text-[var(--ink)]">Halaman tidak ditemukan</h1>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-600">
        Alamatnya mungkin salah ketik atau halamannya sudah dipindahkan. Periksa kembali alamatnya,
        atau mulai dari beranda.
      </p>
      <Link
        className="mt-6 rounded-full bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--primary-hover)]"
        href="/"
      >
        Ke beranda
      </Link>
    </main>
  )
}
