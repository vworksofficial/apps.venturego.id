const PRESERVED_UPPERCASE_TOKENS = new Set([
  'KTP',
  'LPK',
  'RT',
  'RW',
  'SD',
  'SMP',
  'SMA',
  'SMK',
  'MI',
  'MA',
  'SLTP',
  'SLTA',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
  'PT',
  'CV',
  'DKI',
  'DIY',
  'NTB',
  'NTT',
  'NAD',
])

const SPECIAL_CASE_TOKENS: Record<string, string> = {
  MTS: 'MTs',
}

const BANK_ACRONYMS = new Set([
  'BRI',
  'BNI',
  'BCA',
  'BSI',
  'BTN',
  'BTPN',
  'SMBC',
  'BPD',
  'BPR',
  'OCBC',
  'CIMB',
  'UOB',
  'HSBC',
  'MUFG',
  'DBS',
  'BJB',
  'DIY',
  'NTB',
  'NTT',
  'DKI',
])

function formatSubToken(token: string): string {
  if (!token) return ''
  const upper = token.toUpperCase()
  if (PRESERVED_UPPERCASE_TOKENS.has(upper)) return upper
  if (SPECIAL_CASE_TOKENS[upper]) return SPECIAL_CASE_TOKENS[upper]
  if (/^\d+[A-Za-z]+$/.test(token)) {
    return token.replace(/[a-z]+/g, (letters) => letters.toUpperCase())
  }
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase()
}

/**
 * Format nama bank dengan huruf kapital di awal kata,
 * sambil mempertahankan singkatan bank baku dengan huruf kapital semua (BRI, BNI, BCA, BSI, SMBC, dll).
 */
export function formatBankName(str: string | undefined | null): string {
  if (!str) return ''
  const normalized = str.trim().replace(/\s+/g, ' ')
  if (!normalized) return ''

  return normalized
    .split(/\s+/)
    .map((word) =>
      word
        .split(/([./()-])/)
        .map((part) => {
          if (/^[./()-]$/.test(part) || !part) return part
          const upper = part.toUpperCase()
          if (BANK_ACRONYMS.has(upper)) return upper
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
        })
        .join(''),
    )
    .join(' ')
}

/**
 * Format nama, tempat lahir, dan alamat Indonesia dengan huruf kapital di awal kata (Title Case),
 * merapikan spasi setelah koma/singkatan wilayah serta mempertahankan singkatan umum (KTP, RT, RW, dll).
 */
export function formatCapitalizedWords(str: string | undefined | null): string {
  if (!str) return ''
  const normalized = str
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/,(?=[^\d\s])/g, ', ')
    .replace(/\b(jl|ds|dsn|kel|kec|kab|gg|no|rt|rw)\.(?=[A-Za-z])/gi, '$1. ')
  if (!normalized) return ''

  return normalized
    .split(/\s+/)
    .map((word) =>
      word
        .split(/([./()-])/)
        .map((part) => (/^[./()-]$/.test(part) ? part : formatSubToken(part)))
        .join(''),
    )
    .join(' ')
}
