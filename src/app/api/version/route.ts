import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Versi yang sedang tayang. Dibandingkan dengan versi di browser oleh AppUpdate. */
export function GET() {
  return NextResponse.json(
    { version: process.env.NEXT_PUBLIC_APP_VERSION },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
