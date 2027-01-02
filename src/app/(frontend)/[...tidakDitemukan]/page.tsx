import { notFound } from 'next/navigation'

// Root layout berada di dalam route group, jadi alamat yang tidak cocok dengan rute mana pun
// ditangkap di sini agar memakai not-found.tsx, bukan halaman 404 bawaan Next.js.
export default function UnknownRoute() {
  notFound()
}
