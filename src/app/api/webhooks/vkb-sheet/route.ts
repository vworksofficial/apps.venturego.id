import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { syncVkbBidirectional } from '@/lib/vkb-gsheet-sync'

export const runtime = 'nodejs'
export const maxDuration = 60

const safeMatch = (provided: string, expected: string): boolean => {
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || a.length === 0) return false
  return timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const expectedSecret = process.env.VKB_SHEET_WEBHOOK_SECRET?.trim()
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, message: 'VKB_SHEET_WEBHOOK_SECRET belum dikonfigurasi.' },
      { status: 503 },
    )
  }

  const headerToken =
    request.headers.get('x-vkb-sync-token')?.trim() ||
    request.headers
      .get('authorization')
      ?.replace(/^Bearer\s+/i, '')
      .trim() ||
    ''

  if (!safeMatch(headerToken, expectedSecret)) {
    return NextResponse.json(
      { ok: false, message: 'Token sinkronisasi tidak valid.' },
      { status: 401 },
    )
  }

  try {
    const result = await syncVkbBidirectional()
    return NextResponse.json({
      ok: true,
      ...result,
      syncedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[webhooks/vkb-sheet] sync failed', error)
    return NextResponse.json(
      { ok: false, message: 'Sinkronisasi GSheet gagal dijalankan.' },
      { status: 500 },
    )
  }
}
