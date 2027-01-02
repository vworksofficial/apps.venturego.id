'use client'

import { useState } from 'react'

export type TrendPoint = { month: string; label: string; value: number }

const longMonth = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

const compact = (value: number) =>
  value.toLocaleString('id-ID', { notation: 'compact', maximumFractionDigits: 1 })

/** Jarak garis bantu yang bulat (1, 2, atau 5 kali pangkat sepuluh), paling banyak empat garis. */
function niceStep(max: number) {
  const raw = Math.max(1, max / 4)
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((factor) => factor * power).find((step) => step >= raw)!
}

/** Kolom per bulan. Arahkan atau ketuk satu bulan untuk membaca angkanya di kepala grafik. */
export function TrendChart({
  title,
  data,
  formatValue,
  tone,
}: {
  title: string
  data: TrendPoint[]
  formatValue: (value: number) => string
  tone: 'blue' | 'green'
}) {
  const [active, setActive] = useState<string | null>(null)
  const max = Math.max(0, ...data.map((point) => point.value))
  const step = niceStep(max)
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step)
  const selected = data.find((point) => point.month === active)
  const total = data.reduce((sum, point) => sum + point.value, 0)

  return (
    <figure className="m-0 min-w-0">
      <figcaption>
        <span className="block text-xs font-medium text-slate-500">{title}</span>
        <strong className="mt-1 block text-xl font-bold tracking-tight text-slate-900">
          {formatValue(selected ? selected.value : total)}
        </strong>
        <span className="block text-[11px] text-slate-500">
          {selected ? longMonth(selected.month) : `Total ${data.length} bulan terakhir`}
        </span>
      </figcaption>

      <div aria-hidden="true" className="mt-5 flex gap-3">
        <div className="relative h-40 w-9 shrink-0 text-right text-[11px] tabular-nums text-slate-500">
          {ticks.map((tick) => (
            <span
              className="absolute right-0 translate-y-1/2 whitespace-nowrap leading-none"
              key={tick}
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {compact(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40">
            {ticks.map((tick) => (
              <span
                className={`absolute inset-x-0 h-px ${tick === 0 ? 'bg-slate-300' : 'bg-slate-100'}`}
                key={tick}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div
              className="absolute inset-0 flex"
              onPointerLeave={(event) => {
                // Di layar sentuh, pointer pergi begitu jari diangkat; biarkan angkanya terbaca.
                if (event.pointerType === 'mouse') setActive(null)
              }}
            >
              {data.map((point) => (
                <div
                  className="flex h-full min-w-0 flex-1 items-end justify-center"
                  data-month={point.month}
                  key={point.month}
                  onPointerDown={() => setActive(point.month)}
                  onPointerEnter={() => setActive(point.month)}
                >
                  {point.value > 0 && (
                    <span
                      className={`w-3/5 max-w-6 rounded-t transition-opacity duration-150 ${
                        tone === 'blue' ? 'bg-[var(--primary)]' : 'bg-[#059669]'
                      } ${active && active !== point.month ? 'opacity-30' : ''}`}
                      style={{ height: `max(3px, ${(point.value / top) * 100}%)` }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex">
            {data.map((point) => (
              <span
                className={`min-w-0 flex-1 text-center text-[11px] ${
                  active === point.month ? 'font-semibold text-slate-900' : 'text-slate-500'
                }`}
                key={point.month}
              >
                {point.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <ul className="sr-only">
        {data.map((point) => (
          <li key={point.month}>{`${longMonth(point.month)}: ${formatValue(point.value)}`}</li>
        ))}
      </ul>
    </figure>
  )
}
