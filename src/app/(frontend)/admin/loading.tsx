import { LoadingBlock, VMark } from '../_components/brand'

const bar = 'skeleton rounded-lg'

/** Kerangka backoffice dengan susunan sama seperti AdminDashboard, tampil selama data dimuat. */
export default function AdminLoading() {
  return (
    <div className="flex min-h-dvh bg-[var(--canvas)]">
      <aside
        aria-hidden="true"
        className="hidden h-dvh w-60 shrink-0 flex-col border-r border-[var(--primary-hover)] bg-[var(--primary)] text-white lg:flex"
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3.5">
          <span className="grid size-7 place-items-center rounded-lg bg-white/10">
            <VMark size={20} variant="line" />
          </span>
          <div>
            <p className="text-xs font-bold tracking-tight">VentureGo VSV</p>
            <p className="text-[10px] font-medium text-blue-200">Admin Backoffice</p>
          </div>
        </div>
        <div className="space-y-3 px-3 py-4">
          {Array.from({ length: 9 }, (_, index) => (
            <div className={`${bar} h-8 bg-white/10`} key={index} />
          ))}
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:p-6">
        <div aria-hidden="true" className={`${bar} h-10 w-56 bg-slate-200`} />
        <div aria-hidden="true" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div className={`${bar} h-24 rounded-2xl bg-slate-200`} key={index} />
          ))}
        </div>
        <div className="grid min-h-72 flex-1 place-items-center rounded-2xl border border-slate-200 bg-white">
          <LoadingBlock label="Memuat data pengajuan…" />
        </div>
      </main>
    </div>
  )
}
