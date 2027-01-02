import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Interactions } from './interactions'
import AdminLoading from '../admin/loading'
import {
  BrandHero,
  BrandLoader,
  LoadingBlock,
  VLoader,
  VMark,
  VSuccess,
} from '../_components/brand'
import { DashboardBottomNav, DashboardCardSkeleton } from '../dashboard/_components/dashboard-ui'

// Katalog komponen untuk pengembangan: bisa dicek tanpa login dan tanpa menyentuh data.
export default async function DevUiPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  // /dev-ui?view=admin menampilkan kerangka loading backoffice satu layar penuh.
  if ((await searchParams).view === 'admin') return <AdminLoading />

  return (
    <main className="mx-auto grid max-w-5xl gap-5 p-6 pb-32 md:grid-cols-2">
      <Box title="VMark">
        <VMark size={64} />
        <VMark className="text-[var(--primary)]" size={64} variant="line" />
      </Box>
      <Box title="VLoader">
        <VLoader size={64} />
        <span className="text-[var(--primary)]">
          <VLoader size={40} variant="line" />
        </span>
        <VLoader size={20} />
      </Box>
      <Box title="VSuccess">
        <VSuccess />
      </Box>
      <Box title="LoadingBlock">
        <LoadingBlock label="Memuat halaman…" />
      </Box>
      <Box title="BrandHero">
        <div className="brand-surface grid h-64 w-full place-items-center overflow-hidden rounded-2xl text-white">
          <BrandHero />
        </div>
      </Box>
      <Box title="BrandLoader">
        {/* transform mengurung elemen fixed di dalam kotak */}
        <div className="relative h-64 w-full transform-gpu overflow-hidden rounded-2xl">
          <BrandLoader message="Menyiapkan akunmu…" />
        </div>
      </Box>
      <Box title="BrandLoader overlay">
        <div className="relative h-64 w-full transform-gpu overflow-hidden rounded-2xl">
          <BrandLoader message="Mengirim pengajuan… Mohon tunggu." tone="overlay" />
        </div>
      </Box>
      <Box title="BrandLoader selesai (pengajuan terkirim)">
        <div className="relative h-64 w-full transform-gpu overflow-hidden rounded-2xl">
          <BrandLoader done message="Pengajuan terkirim. Membuka dashboard…" tone="overlay" />
        </div>
      </Box>
      <Box title="Skeleton">
        <DashboardCardSkeleton className="w-full" />
      </Box>
      <Interactions />
      <DashboardBottomNav active="home" />
    </main>
  )
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="mb-4 text-sm font-semibold text-slate-500">{title}</h2>
      <div className="flex min-h-20 items-center justify-center gap-6">{children}</div>
    </section>
  )
}
