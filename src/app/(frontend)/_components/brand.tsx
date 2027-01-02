// Logo V VentureGo sebagai SVG: V/centang (v-stroke) + titik oranye "matahari terbit" (v-sun).
// Geraknya diatur kelas v-* di styles.css dan sama dengan invoice.venturego.id.
const V_PATH = 'M25 38 L39.2 60.5 L58.7 33'

type MarkProps = {
  /** "tile" = kotak biru · "line" = V saja, warnanya mengikuti currentColor */
  variant?: 'tile' | 'line'
  size?: number
  className?: string
  /** Teks alternatif. Kosongkan bila logo hanya dekorasi. */
  title?: string
}

export function VMark({ variant = 'tile', size = 32, className = '', title }: MarkProps) {
  const line = variant === 'line'
  return (
    <svg
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={className}
      height={size}
      role={title ? 'img' : undefined}
      viewBox={line ? '16 12 60 58' : '0 0 88 88'}
      width={size}
    >
      {!line && <rect className="v-tile" fill="var(--primary)" height="88" rx="20" width="88" />}
      <path
        className="v-stroke"
        d={V_PATH}
        fill="none"
        pathLength={100}
        stroke={line ? 'currentColor' : '#fff'}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={line ? 9.5 : 8.6}
      />
      <circle className="v-sun" cx="66.7" cy="21.3" fill="var(--sun)" r={line ? 6.8 : 6.2} />
    </svg>
  )
}

/** Animasi memuat: V tergambar → titik oranye terbit → berulang. Hanya dekorasi; teksnya dari induk. */
export function VLoader(props: Omit<MarkProps, 'title'>) {
  return (
    <span aria-hidden="true" className="v-loader inline-flex shrink-0">
      <VMark {...props} />
    </span>
  )
}

/** V tergambar sekali, lalu titik oranye meletup. Untuk momen sukses. */
export function VSuccess({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`v-once inline-flex ${className}`}>
      <VMark size={size} />
    </span>
  )
}

/** Tulisan "venturego" seperti logo resmi; "go" berwarna biru (biru muda di latar biru). */
export function WordType() {
  return (
    <span className="wordtype">
      venture<b>go</b>
    </span>
  )
}

// Jari-jari cincin orbit di halaman awal; dipakai juga oleh --r titik di styles.css.
const ORBIT_RINGS = [84, 126, 168]

/**
 * Logo di halaman awal: kotak kaca seperti halaman masuk invoice, V digambar ulang setiap 6 detik,
 * titik oranye terbit dan mengirim gelombang, titik-titik kecil mengorbit pelan.
 */
export function BrandHero() {
  return (
    <div className="brand-orbit v-hero">
      <svg aria-hidden="true" className="orbit-rings" viewBox="-189 -189 378 378">
        {ORBIT_RINGS.map((radius) => (
          <circle key={radius} r={radius} />
        ))}
        <circle className="orbit-wave" r={168} />
        <circle className="orbit-wave" r={168} />
      </svg>
      <span aria-hidden="true" className="orbit-track orbit-track--sky" />
      <span aria-hidden="true" className="orbit-track orbit-track--yellow" />
      <span aria-hidden="true" className="orbit-track orbit-track--coral" />
      <span className="brand-glass">
        <VMark className="brand-orbit-logo" size={88} title="VentureGo" />
      </span>
    </div>
  )
}

/** Layar loading penuh untuk login, pengalihan, dan pengiriman pengajuan. */
export function BrandLoader({
  message,
  tone = 'brand',
  done = false,
}: {
  message: string
  /** Selesai: logo tergambar sekali lalu titik oranye meletup */
  done?: boolean
  /** "brand" = latar biru penuh · "overlay" = lapisan terang di atas formulir */
  tone?: 'brand' | 'overlay'
}) {
  return (
    <div
      aria-live="polite"
      className={`brand-loader${tone === 'overlay' ? ' brand-loader--overlay' : ''}`}
      role="status"
    >
      {done ? (
        <VSuccess size={72} />
      ) : (
        <VLoader
          size={tone === 'overlay' ? 72 : 96}
          variant={tone === 'overlay' ? 'tile' : 'line'}
        />
      )}
      <p>{message}</p>
    </div>
  )
}

/** Loader untuk satu area atau halaman. Muncul sedikit tertunda agar tidak berkedip saat cepat. */
export function LoadingBlock({
  label = 'Memuat…',
  className = '',
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      aria-live="polite"
      className={`loading-block flex flex-col items-center justify-center gap-3 text-center ${className}`}
      role="status"
    >
      <VLoader size={52} />
      <span className="text-xs font-semibold text-slate-500">{label}</span>
    </div>
  )
}
