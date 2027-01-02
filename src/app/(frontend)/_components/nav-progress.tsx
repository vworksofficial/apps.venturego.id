'use client'

import type { ReactNode } from 'react'
import { useLinkStatus } from 'next/link'
import { createPortal } from 'react-dom'
import { VLoader } from './brand'

/** Bilah tipis biru-oranye di atas layar. Lewat portal karena induk ber-transform mengunci `fixed`. */
export function NavBar() {
  return createPortal(<div aria-hidden="true" className="nav-bar" />, document.body)
}

/** Ikon di dalam <Link>: berganti logo V selama halaman tujuan dimuat. */
export function LinkPendingIcon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  const { pending } = useLinkStatus()
  if (!pending) return children
  return (
    <>
      <VLoader size={size} variant="line" />
      <span className="sr-only" role="status">
        Memuat halaman…
      </span>
      <NavBar />
    </>
  )
}
