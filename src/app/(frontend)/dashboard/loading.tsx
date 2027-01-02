import { LoadingBlock } from '../_components/brand'

export default function DashboardLoading() {
  return (
    <main className="dashboard-app min-h-dvh bg-[var(--canvas)]">
      <section className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-[var(--canvas)]">
        <LoadingBlock className="flex-1 pb-24" label="Memuat halaman…" />
      </section>
    </main>
  )
}
