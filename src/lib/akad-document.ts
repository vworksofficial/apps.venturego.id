import 'server-only'

import JSZip from 'jszip'
import sharp from 'sharp'
import { AKAD_TEMPLATE_BASE64 as JUALAH_TEMPLATE_BASE64 } from './akad-templates/jualah'
import { AKAD_TEMPLATE_BASE64 as WAKALAH_TEMPLATE_BASE64 } from './akad-templates/wakalah'
import {
  calculateInstallmentSchedule,
  coerceFinancingLines,
  deriveDepartureFinancials,
  FIXED_NAFAQAH_LABELS,
  getDefaultDepartureTenor,
  getDepartureUjrahRate,
  getFinancingLineTotal,
  withDraft1Defaults,
  type FinancingCostLine,
} from './departure-financing'
import { terbilang } from './terbilang'
import { formatCapitalizedWords } from './text-format'
import {
  calculateFullCoverBudget,
  calculateFullCoverCharges,
  getDefaultFullCoverTenor,
  normalizeFullCoverBudget,
} from './full-cover-budget'
import { buildMurabahahDocumentParts } from './murabahah-document'

export type AkadTemplateKind = 'WAKALAH' | 'JUALAH' | 'MURABAHAH'

export type BuiltAkadDocument = {
  bytes: Uint8Array
  documentNumber: string
  template: AkadTemplateKind
}

type ApplicationData = Record<string, unknown>

const RELIGION_LABELS: Record<string, string> = {
  ISLAM: 'Islam',
  PROTESTANT: 'Kristen Protestan',
  CATHOLIC: 'Katolik',
  HINDU: 'Hindu',
  BUDDHIST: 'Buddha',
  CONFUCIAN: 'Konghucu',
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

const TEMPLATE_ERROR = 'Template dokumen akad tidak sesuai versi aplikasi.'

const recolorHeaderLogo = async (zip: JSZip): Promise<void> => {
  const header = await zip.file('word/header1.xml')?.async('string')
  const rels = await zip.file('word/_rels/header1.xml.rels')?.async('string')
  if (!header || !rels) return
  const relationshipId = /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(header)?.[1]
  if (!relationshipId) return
  const target = new RegExp(
    `<Relationship\\b(?=[^>]*\\bId="${relationshipId}")[^>]*\\bTarget="([^"]+)"`,
  ).exec(rels)?.[1]
  if (!target) return
  const logoPath = `word/${target.replace(/^\.\//, '')}`
  const logoFile = zip.file(logoPath)
  if (!logoFile) return

  const original = await logoFile.async('nodebuffer')
  const { data, info } = await sharp(original)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const originalBlue = [26, 70, 145]
  const brandBlue = [11, 87, 208]
  for (let index = 0; index < data.length; index += info.channels) {
    const whiteMix = Math.min(
      1,
      Math.max(
        0,
        [0, 1, 2].reduce((sum, channel) => {
          return (
            sum + (data[index + channel] - originalBlue[channel]) / (255 - originalBlue[channel])
          )
        }, 0) / 3,
      ),
    )
    for (let channel = 0; channel < 3; channel += 1) {
      data[index + channel] = Math.round(brandBlue[channel] + (255 - brandBlue[channel]) * whiteMix)
    }
  }
  const recolored = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png()
    .toBuffer()
  zip.file(logoPath, recolored)

  const tightHeader = header.replace(
    '<w:tab w:val="left" w:pos="2600"/>',
    '<w:tab w:val="left" w:pos="2300"/>',
  )
  if (tightHeader !== header) zip.file('word/header1.xml', tightHeader)
}

const setHeaderCompanyIdentity = async (zip: JSZip): Promise<void> => {
  const headerFile = zip.file('word/header1.xml')
  if (!headerFile) return
  const header = await headerFile.async('string')
  const relsXml = await zip.file('word/_rels/header1.xml.rels')?.async('string')

  // Find logo rId
  const blipMatch = /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(header)
  let logoRid = blipMatch?.[1]
  if (!logoRid && relsXml) {
    const relMatch =
      /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="[^"]*image[0-9]*\.(?:png|jpg|jpeg)"/i.exec(
        relsXml,
      )
    logoRid = relMatch?.[1] ?? 'rId1'
  }
  const targetRid = logoRid ?? 'rId1'

  const cellMargins =
    '<w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>'
  const noBorders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="nil"/>`)
    .join('')

  const colLogo = `<w:tc><w:tcPr><w:tcW w:w="2050" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1225296" cy="406400"/><wp:effectExtent b="0" l="0" r="0" t="0"/><wp:docPr id="1" name="Logo" descr="Logo VentureGo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="image1.png" descr="Logo VentureGo"/><pic:cNvPicPr preferRelativeResize="0"/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${targetRid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1225296" cy="406400"/></a:xfrm><a:prstGeom prst="rect"/><a:ln/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:tc>`

  const colBrand = `<w:tc><w:tcPr><w:tcW w:w="3388" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Google Sans" w:hAnsi="Google Sans" w:cs="Google Sans"/><w:b/><w:bCs/><w:color w:val="0B57D0"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t>Vworks</w:t><w:br/><w:t>Student Venture</w:t></w:r></w:p></w:tc>`

  const companyRun = (
    text: string,
    options: { size: number; bold?: boolean; italic?: boolean; color: string; before?: number },
  ) =>
    `<w:r><w:rPr><w:rFonts w:ascii="Google Sans" w:hAnsi="Google Sans" w:eastAsia="Google Sans"/>${options.bold ? '<w:b/><w:bCs/>' : ''}${options.italic ? '<w:i/><w:iCs/>' : ''}<w:color w:val="${options.color}"/><w:sz w:val="${options.size}"/><w:szCs w:val="${options.size}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`
  const companyLine = (
    text: string,
    options: { size: number; bold?: boolean; italic?: boolean; color: string; before?: number },
  ) =>
    `<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="${options.before ?? 0}" w:after="0" w:line="220" w:lineRule="auto"/></w:pPr>${companyRun(text, options)}</w:p>`

  const companyParagraphs = [
    companyLine('PT VWORKS KOLABORASI BERSAMA', {
      size: 18,
      bold: true,
      color: '0B57D0',
      before: 60,
    }),
    companyLine('Your Partner to Leap Together', { size: 16, bold: true, color: '0B57D0' }),
    companyLine('Perum Bumi Dieng Indah 2, Blok G5 No. 2 & 3, RW 4', {
      size: 12,
      color: '000000',
    }),
    companyLine('Andongsili, Kec. Mojotengah, Kabupaten Wonosobo, Jawa Tengah 56351', {
      size: 12,
      color: '000000',
    }),
    companyLine('082213072665', { size: 12, color: '000000' }),
  ].join('')

  const colCompany = `<w:tc><w:tcPr><w:tcW w:w="4642" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr>${companyParagraphs}</w:tc>`

  const headerTable = `<w:tbl><w:tblPr><w:tblW w:w="10080" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblBorders>${noBorders}</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="2050"/><w:gridCol w:w="3388"/><w:gridCol w:w="4642"/></w:tblGrid><w:tr>${colLogo}${colBrand}${colCompany}</w:tr></w:tbl>`

  let nextHeader = header
  if (header.includes('<w:tbl')) {
    nextHeader = header.replace(/<w:tbl[\s\S]*?<\/w:tbl>/, headerTable)
  } else {
    nextHeader = header.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/, headerTable)
  }

  zip.file('word/header1.xml', nextHeader)
}

export const refreshAkadPreviewHeader = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const zip = await JSZip.loadAsync(bytes)
  const header = await zip.file('word/header1.xml')?.async('string')
  if (!header) return bytes

  if (!header.includes('PT VWORKS KOLABORASI BERSAMA')) await recolorHeaderLogo(zip)
  await setHeaderCompanyIdentity(zip)
  return zip.generateAsync({ type: 'uint8array' })
}

const setProgramFooter = async (zip: JSZip, programName: string): Promise<void> => {
  const footerFile = zip.file('word/footer1.xml')
  if (!footerFile) return
  const footer = await footerFile.async('string')
  const tableStack: number[] = []
  const tables: string[] = []
  for (const match of footer.matchAll(/<\/?w:tbl(?:\s[^>]*)?>/g)) {
    const position = match.index ?? 0
    if (match[0].startsWith('</')) {
      const start = tableStack.pop()
      if (start !== undefined) tables.push(footer.slice(start, position + match[0].length))
    } else {
      tableStack.push(position)
    }
  }
  const parafTable = tables[0]
  if (!parafTable) return

  const cellMargins =
    '<w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>'
  const outerBorders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="nil"/>`)
    .join('')
  const leftProgramCell = `<w:tc><w:tcPr><w:tcW w:w="3213" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:color w:val="94A3B8"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr><w:t xml:space="preserve">Program </w:t></w:r><w:r><w:rPr><w:i/><w:iCs/><w:color w:val="94A3B8"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr><w:t>${escapeXml(programName)}</w:t></w:r></w:p></w:tc>`
  const pageNumberCell = `<w:tc><w:tcPr><w:tcW w:w="3212" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:fldSimple w:instr=" PAGE " w:dirty="true"><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:tc>`
  const rightParafCell = `<w:tc><w:tcPr><w:tcW w:w="3213" w:type="dxa"/><w:vAlign w:val="center"/>${cellMargins}</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>${parafTable}<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p></w:tc>`
  const footerLayout = `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblBorders>${outerBorders}</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3213"/><w:gridCol w:w="3212"/><w:gridCol w:w="3213"/></w:tblGrid><w:tr>${leftProgramCell}${pageNumberCell}${rightParafCell}</w:tr></w:tbl>`
  zip.file(
    'word/footer1.xml',
    footer.replace(/(<w:ftr(?:\s[^>]*)?>)[\s\S]*?(<\/w:ftr>)/, `$1${footerLayout}$2`),
  )
}

const DRAFT_WATERMARK_VML =
  '<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:pict>' +
  '<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e">' +
  '<v:formulas>' +
  '<v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/>' +
  '<v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/>' +
  '<v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/>' +
  '<v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/>' +
  '<v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/>' +
  '</v:formulas>' +
  '<v:path textpathok="t" o:connecttype="custom"/><v:textpath on="t" fitshape="t"/>' +
  '<v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles>' +
  '<o:lock v:ext="edit" text="t" shapetype="t"/>' +
  '</v:shapetype>' +
  '<v:shape id="DraftWatermarkObject" type="#_x0000_t136" ' +
  'style="position:absolute;margin-left:0;margin-top:0;width:468pt;height:117pt;rotation:315;' +
  'z-index:-251654144;mso-position-horizontal:center;mso-position-horizontal-relative:margin;' +
  'mso-position-vertical:center;mso-position-vertical-relative:margin" ' +
  'o:allowincell="f" fillcolor="#b7c3d4" stroked="f">' +
  '<v:fill opacity=".18"/>' +
  '<v:textpath style="font-family:Calibri;font-size:1pt" string="DRAFT"/>' +
  '<w10:wrap anchorx="margin" anchory="margin"/>' +
  '</v:shape></w:pict></w:r></w:p>'

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const unescapeXml = (value: string) =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

const formatLongDate = (date: Date, timeZone: 'Asia/Jakarta' | 'UTC'): string =>
  new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date)

const formatWeekday = (date: Date): string =>
  new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' }).format(date)

const parseIsoDate = (value: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

const formatIsoLongDate = (value: string): string | null => {
  const date = parseIsoDate(value)
  return date ? formatLongDate(date, 'UTC') : null
}

const rp = (amount: number) => amount.toLocaleString('id-ID')

const readNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const at = <T>(values: T[], index: number): T => {
  if (index < 0 || index >= values.length) throw new Error(TEMPLATE_ERROR)
  return values[index]
}

const countToken = (xml: string, token: string): number => xml.split(token).length - 1

const assertTokenCount = (xml: string, token: string, expected: number) => {
  const actual = countToken(xml, token)
  if (actual !== expected) throw new Error(TEMPLATE_ERROR)
}

const findTableByMarker = (xml: string, marker: string): { start: number; end: number } | null => {
  const pattern = /<w:tbl>[\s\S]*?<\/w:tbl>/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(xml))) {
    if (match[0].includes(marker)) {
      return { start: match.index, end: match.index + match[0].length }
    }
  }
  return null
}

const removeDraftTemplateNotice = (xml: string): string => {
  const stack: number[] = []
  const matches: { start: number; end: number; length: number }[] = []
  for (const match of xml.matchAll(/<\/?w:tbl(?:\s[^>]*)?>/g)) {
    const position = match.index ?? 0
    if (match[0].startsWith('</')) {
      const start = stack.pop()
      if (start !== undefined) {
        const end = position + match[0].length
        const table = xml.slice(start, end)
        if (table.includes('Draft template.')) matches.push({ start, end, length: end - start })
      }
    } else {
      stack.push(position)
    }
  }
  const notice = matches.sort((left, right) => left.length - right.length)[0]
  return notice ? `${xml.slice(0, notice.start)}${xml.slice(notice.end)}` : xml
}

const updateParagraphContaining = (
  xml: string,
  marker: string,
  replacement: string | null,
): string => {
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (paragraph) => {
    const text = Array.from(paragraph.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g), (match) =>
      unescapeXml(match[1]),
    ).join('')
    if (!text.includes(marker)) return paragraph
    if (replacement === null) return ''
    let replaced = false
    return paragraph.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, (textRun) => {
      if (replaced) return textRun
      replaced = true
      const opening = textRun.match(/^<w:t(?:\s[^>]*)?>/)?.[0] ?? '<w:t>'
      return `${opening}${escapeXml(replacement)}</w:t>`
    })
  })
}

const splitRows = (table: string): string[] =>
  Array.from(table.matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g), (match) => match[0])

const splitCells = (row: string): string[] =>
  Array.from(row.matchAll(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g), (match) => match[0])

const cellText = (cell: string): string => {
  const parts = Array.from(cell.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g), (match) => match[1])
  return unescapeXml(parts.join('')).trim()
}

const rowText = (row: string): string => splitCells(row).map(cellText).join(' | ')

const setCellText = (cell: string, value: string): string => {
  const escaped = escapeXml(value)
  let first = true
  return cell
    .replace(/<w:tab\/>|<w:br\/>|<w:cr\/>/g, '')
    .replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, (match) => {
      if (!first) {
        return match.replace(/^(<w:t(?:\s[^>]*)?>)[\s\S]*(<\/w:t>)$/, '$1$2')
      }
      first = false
      return match.replace(/^(<w:t(?:\s[^>]*)?>)[\s\S]*(<\/w:t>)$/, (_full, open, close) => {
        return `${open}${escaped}${close}`
      })
    })
}

const replaceTableRowCells = (row: string, values: (string | null)[]): string => {
  let index = 0
  return row.replace(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g, (cell) => {
    const value = values[index]
    index += 1
    return value === null || value === undefined ? cell : setCellText(cell, value)
  })
}

const setCellTextByMarker = (row: string, marker: string, value: string): string => {
  for (const cell of splitCells(row)) {
    if (cellText(cell).includes(marker)) {
      return row.replace(cell, setCellText(cell, value))
    }
  }
  return row
}

const setCellVMerge = (cell: string, mode: 'restart' | 'continue'): string => {
  const tag = mode === 'restart' ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>'
  const existing = cell.match(/<w:vMerge(?: w:val="[^"]*")?\/>/)
  if (existing) return cell.replace(existing[0], tag)
  const tcPr = cell.match(/<w:tcPr(?:\s[^>]*)?>/)
  if (!tcPr || tcPr.index === undefined) {
    return cell.replace(/^(<w:tc(?:\s[^>]*)?>)/, `$1<w:tcPr>${tag}</w:tcPr>`)
  }
  const openEnd = tcPr.index + tcPr[0].length
  const lead =
    /^(?:\s*<(?:w:tcW|w:gridSpan|w:hMerge)\b[^>]*\/>)*/.exec(cell.slice(openEnd))?.[0] ?? ''
  const insertAt = openEnd + lead.length
  return cell.slice(0, insertAt) + tag + cell.slice(insertAt)
}

const rebuildRowCells = (row: string, cells: string[]): string => {
  let index = 0
  return row.replace(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g, () => {
    const next = cells[index] ?? ''
    index += 1
    return next
  })
}

const mergeNafaqahServiceRows = (rows: string[], amount: number): string[] => {
  const targets = new Set<string>(FIXED_NAFAQAH_LABELS)
  const indices: number[] = []
  rows.forEach((row, index) => {
    const cells = splitCells(row)
    if (cells.length < 5) return
    if (targets.has(cellText(cells[1]))) indices.push(index)
  })
  if (indices.length !== FIXED_NAFAQAH_LABELS.length) return rows
  if (!indices.every((value, position) => position === 0 || value === indices[position - 1] + 1)) {
    return rows
  }
  return rows.map((row, index) => {
    const position = indices.indexOf(index)
    if (position < 0) return row
    const cells = splitCells(row)
    if (cells.length < 5) return row
    const mode = position === 0 ? 'restart' : 'continue'
    const recipient = setCellVMerge(
      setCellText(cells[2], position === 0 ? 'LPK Mitra Venturego' : ''),
      mode,
    )
    const nominal = setCellVMerge(
      setCellText(cells[3], position === 0 ? `Rp${rp(amount)}` : ''),
      mode,
    )
    const nextCells = cells.map((cell, cellIndex) => {
      if (cellIndex === 2) return recipient
      if (cellIndex === 3) return nominal
      return cell
    })
    return rebuildRowCells(row, nextCells)
  })
}

const addAppendixReceiptSignatureSpace = (xml: string): string => {
  return xml
}

const emphasizeRow = (row: string): string =>
  row.replace(/<w:r>[\s\S]*?<\/w:r>/g, (run) => {
    const rPr = run.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]
    if (!rPr) {
      if (run.includes('<w:rPr/>')) {
        return run.replace('<w:rPr/>', '<w:rPr><w:b/><w:bCs/></w:rPr>')
      }
      return run.replace(/^<w:r(?:\s[^>]*)?>/, (open) => `${open}<w:rPr><w:b/><w:bCs/></w:rPr>`)
    }
    const stripped = rPr.replace(/<w:b(?:\s[^>]*?)?\/>/g, '').replace(/<w:bCs(?:\s[^>]*?)?\/>/g, '')
    const lead = stripped.slice(7).match(/^((?:<w:rStyle[^>]*\/>)?(?:<w:rFonts[^>]*\/>)?)/)
    const offset = 7 + (lead?.[0].length ?? 0)
    const bolded = `${stripped.slice(0, offset)}<w:b/><w:bCs/>${stripped.slice(offset)}`
    return run.replace(rPr, bolded)
  })

type WakaiahTableParts = {
  header: string
  nafaqahRows: string[]
  ujrahRows: string[]
  subtotalNafaqah: string | null
  subtotalUjrah: string | null
  qardhRow: string | null
  totalRow: string | null
  others: string[]
}

const parseCostTable = (table: string): WakaiahTableParts => {
  const rows = splitRows(table)
  const parts: WakaiahTableParts = {
    header: '',
    nafaqahRows: [],
    ujrahRows: [],
    subtotalNafaqah: null,
    subtotalUjrah: null,
    qardhRow: null,
    totalRow: null,
    others: [],
  }
  for (const row of rows) {
    const text = rowText(row)
    if (!parts.header && text.includes('Komponen')) {
      parts.header = row
    } else if (text.includes('Subtotal Nafaqah')) {
      parts.subtotalNafaqah = row
    } else if (text.includes('Subtotal Ujrah')) {
      parts.subtotalUjrah = row
    } else if (text.includes('Qardh hasan')) {
      parts.qardhRow = row
    } else if (text.includes('TOTAL KEWAJIBAN')) {
      parts.totalRow = row
    } else {
      const cells = splitCells(row)
      const keterangan = cells.length >= 5 ? cellText(cells[4]) : ''
      if (keterangan === 'Nafaqah') parts.nafaqahRows.push(row)
      else if (keterangan === 'Ujrah') parts.ujrahRows.push(row)
      else parts.others.push(row)
    }
  }
  return parts
}

const fillAmountCell = (row: string | null, amount: number): string | null => {
  if (!row) return null
  let filled = false
  return row.replace(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g, (cell) => {
    if (
      !filled &&
      (cell.includes('Rp[ ]') ||
        cell.includes('Rp[nominal]') ||
        cell.includes('Rp[total]') ||
        /Rp(?:\d|\[)/.test(cell))
    ) {
      filled = true
      return setCellText(cell, `Rp${rp(amount)}`)
    }
    return cell
  })
}

const buildSectionRows = (
  templateRows: string[],
  items: { label: string; recipient: string; amount: number }[],
  keterangan: string,
): string[] => {
  const rows: string[] = []
  const model = templateRows.length > 0 ? templateRows[templateRows.length - 1] : null
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    const base = index < templateRows.length ? templateRows[index] : model
    if (!base) continue
    rows.push(
      replaceTableRowCells(base, [
        String(index + 1),
        item.label,
        item.amount > 0 ? item.recipient : '',
        item.amount > 0 ? `Rp${rp(item.amount)}` : '',
        keterangan,
      ]),
    )
  }
  return rows
}

const reassembleTable = (table: string, rows: string[]): string => {
  const allRows = splitRows(table)
  if (allRows.length === 0) return table
  const firstStart = table.indexOf(allRows[0])
  const lastRow = allRows[allRows.length - 1]
  const lastEnd = table.indexOf(lastRow) + lastRow.length
  return table.slice(0, firstStart) + rows.join('') + table.slice(lastEnd)
}

const applyCostTable = (
  xml: string,
  parts: WakaiahTableParts,
  nafaqahItems: { label: string; recipient: string; amount: number }[],
  ujrahItems: { label: string; recipient: string; amount: number }[],
  nafaqahTotal: number,
  ujrahTotal: number,
  qardhAmount: number,
  total: number,
): string => {
  const nafaqah = buildSectionRows(parts.nafaqahRows, nafaqahItems, 'Nafaqah')
  const ujrah = buildSectionRows(parts.ujrahRows, ujrahItems, 'Ujrah')
  const rows: string[] = []
  if (parts.header) rows.push(parts.header)
  rows.push(...nafaqah)
  if (parts.subtotalNafaqah) {
    const subtotal =
      fillAmountCell(parts.subtotalNafaqah, nafaqahTotal + qardhAmount) ?? parts.subtotalNafaqah
    rows.push(
      emphasizeRow(
        setCellTextByMarker(subtotal, 'Subtotal Nafaqah', 'Subtotal Nafaqah (termasuk uang saku)'),
      ),
    )
  }
  rows.push(...ujrah)
  if (parts.subtotalUjrah) {
    rows.push(emphasizeRow(fillAmountCell(parts.subtotalUjrah, ujrahTotal) ?? parts.subtotalUjrah))
  }
  if (parts.totalRow) {
    rows.push(emphasizeRow(fillAmountCell(parts.totalRow, total) ?? parts.totalRow))
  }
  rows.push(...parts.others)

  let nextNumber = 1
  const numberedRows = rows.map((row) => {
    const cells = splitCells(row)
    const keterangan = cells.length > 0 ? cellText(cells[cells.length - 1]) : ''
    if (keterangan === 'Nafaqah' || keterangan === 'Ujrah') {
      const updated = replaceTableRowCells(row, [String(nextNumber)])
      nextNumber += 1
      return updated
    }
    return row
  })
  const finalRows = mergeNafaqahServiceRows(numberedRows, nafaqahTotal)

  const tableStart = findTableByMarker(xml, 'Penerima pembayaran')
  if (!tableStart) return xml
  const table = xml.slice(tableStart.start, tableStart.end)
  const newTable = reassembleTable(table, finalRows)
  return xml.slice(0, tableStart.start) + newTable + xml.slice(tableStart.end)
}

const applyFullCoverCostTable = (xml: string, values: ResolvedValues): string => {
  const location = findTableByMarker(xml, 'Penerima pembayaran')
  if (!location) throw new Error(TEMPLATE_ERROR)
  const table = xml.slice(location.start, location.end)
  const rows = splitRows(table)
  const findRow = (marker: string) => rows.find((row) => rowText(row).includes(marker)) ?? null
  const header = findRow('Komponen')
  const itemTemplate =
    rows.find(
      (row) => rowText(row).includes('Medical Check Up') || rowText(row).includes('Pendaftaran'),
    ) ?? null
  const nafaqahSubtotal = findRow('Subtotal Nafaqah al-Wakalah')
  const ujrahTemplate = findRow('Jasa perwakilan')
  const ujrahSubtotal = findRow('Subtotal Ujrah')
  const jualaTemplate = findRow('Imbalan penempatan')
  const jualaSubtotal = findRow("Subtotal Ju'alah")
  const totalTemplate = findRow('TOTAL KEWAJIBAN PIHAK KEDUA')
  if (
    !header ||
    !itemTemplate ||
    !nafaqahSubtotal ||
    !ujrahTemplate ||
    !ujrahSubtotal ||
    !jualaTemplate ||
    !jualaSubtotal ||
    !totalTemplate
  ) {
    throw new Error(TEMPLATE_ERROR)
  }

  const rebuiltRows = [
    header,
    ...values.fullCoverCostLines.map((line, index) =>
      replaceTableRowCells(itemTemplate, [
        String(index + 1),
        line.note ? `${line.label} — ${line.note}` : line.label,
        line.recipient === 'LPK mitra' && values.lpkMitra
          ? `LPK ${values.lpkMitra}`
          : line.recipient,
        `Rp${rp(line.amount)}`,
        'Nafaqah (HPP)',
      ]),
    ),
    fillAmountCell(nafaqahSubtotal, values.nafaqahTotal) as string,
    replaceTableRowCells(ujrahTemplate, [
      String(values.fullCoverCostLines.length + 1),
      'Jasa perwakilan (Wakalah bil Ujrah)',
      'PIHAK PERTAMA',
      `Rp${rp(values.ujrahTotal)}`,
      'Ujrah, tetap',
    ]),
    fillAmountCell(ujrahSubtotal, values.ujrahTotal) as string,
    replaceTableRowCells(jualaTemplate, [
      String(values.fullCoverCostLines.length + 2),
      "Imbalan penempatan (Ju'alah)",
      'PIHAK PERTAMA',
      `Rp${rp(values.jualaTotal)}`,
      "Ju'l, dibayar jika COE terbit",
    ]),
    fillAmountCell(jualaSubtotal, values.jualaTotal) as string,
    fillAmountCell(totalTemplate, values.totalIfCoe) as string,
  ]
  const nextTable = reassembleTable(table, rebuiltRows)
  return xml.slice(0, location.start) + nextTable + xml.slice(location.end)
}

const APPENDIX_DOCUMENT_REQUIREMENTS = [
  'Akta Kelahiran',
  'Kartu Keluarga',
  'Ijazah SD/MI',
  'Ijazah SMP/MTs/SLTP',
  'Ijazah SMA/MA/SLTA',
  '',
]

const applyAppendixDocumentsTable = (xml: string): string => {
  const location = findTableByMarker(xml, 'Asli/Fotokopi')
  if (!location) throw new Error(TEMPLATE_ERROR)
  const table = xml.slice(location.start, location.end)
  const rows = splitRows(table)
  const header = rows[0]
  const template = rows.find((row) => rowText(row).includes('Akta Kelahiran'))
  if (!header || !template) throw new Error(TEMPLATE_ERROR)
  const documentRows = APPENDIX_DOCUMENT_REQUIREMENTS.map((label, index) =>
    replaceTableRowCells(template, [String(index + 1), label, null, null, null]),
  )
  const nextTable = reassembleTable(table, [header, ...documentRows])
  return xml.slice(0, location.start) + nextTable + xml.slice(location.end)
}

const applyScheduleTable = (xml: string, scheduleRows: string[]): string => {
  const location = findTableByMarker(xml, 'Angsuran ke-')
  if (!location) return xml
  const table = xml.slice(location.start, location.end)
  const rows = splitRows(table)
  if (rows.length < 2) return xml
  const header = rows[0]
  const newRows = [header, ...scheduleRows]
  const newTable = reassembleTable(table, newRows)
  return xml.slice(0, location.start) + newTable + xml.slice(location.end)
}

const buildScheduleRowTemplates = (xml: string): string | null => {
  const location = findTableByMarker(xml, 'Angsuran ke-')
  if (!location) return null
  const rows = splitRows(xml.slice(location.start, location.end))
  const model = rows.find((row) => rowText(row).includes('[tanggal]'))
  return model ?? null
}

type ResolvedValues = {
  studentSequence: string
  issuedAt: Date
  destinationName: string
  destinationCode: string
  name: string
  ttl: string | null
  address: string | null
  religion: string | null
  nik: string | null
  phone: string | null
  // wakalah
  nafaqahTotal: number
  ujrahTotal: number
  nafaqahItems: FinancingCostLine[]
  ujrahItems: FinancingCostLine[]
  qardhAmount: number
  total: number
  installmentCount: number
  monthlyInstallment: number
  // jualah
  jualaTotal: number
  totalIfCoe: number
  tenorMonths: number
  monthlyAfterCoe: number
  languageMonths: string | null
  skillMonths: string | null
  lpkMitra: string | null
  hppInvoiceAmount: number
  hppPocketMoneyAmount: number
  fullCoverCostLines: { label: string; recipient: string; amount: number; note?: string }[]
  languageAllowanceMonthly: number
  skillAllowanceMonthly: number
  departureAllowanceAmount: number
  commitmentCompensationAmount: number
  commitmentSettlementDays: number
  installmentPaymentDay: number
  wakalahDocumentReturnBusinessDays: number
  wakalahWrittenWarningCount: number
  wakalahGraceDays: number
  wakalahOtherUjrahService: string | null
  wakalahMediator: string | null
  wakalahDisputeInstitution: string | null
  guardianName: string | null
  lpkWitnessName: string | null
}

const buildCommonArrays = (values: ResolvedValues) => {
  const issueLong = formatLongDate(values.issuedAt, 'Asia/Jakarta')
  const weekday = formatWeekday(values.issuedAt)
  return {
    '[nomor kontrak]': [values.studentSequence],
    '[bulan romawi]': [ROMAN_MONTHS[values.issuedAt.getUTCMonth()] ?? ''],
    '[tahun]': [String(values.issuedAt.getUTCFullYear())],
    '[hari]': [weekday],
    // The reviewed Dana Keberangkatan template uses the applicant name in
    // both the identity paragraph and the signature block.
    '[nama lengkap]': [values.name, values.name],
    '[tempat, tanggal lahir]': [values.ttl],
    '[alamat sesuai KTP]': [values.address],
    '[agama]': [values.religion],
    '[nomor KTP]': [values.nik ?? '……………………'],
    '[nomor HP]': [values.phone],
    '[negara tujuan]': Array.from({ length: 8 }, () => values.destinationName),
    '[kode tujuan]': [values.destinationCode],
    '[mitra]': [values.lpkMitra, values.lpkMitra],
    '[nama Pihak Kedua]': [values.name],
    '[nama lengkap Pihak Kedua]': [values.name],
    issueLong,
    weekday,
  }
}

const resolveWakalah = (
  token: string,
  index: number,
  values: ResolvedValues,
  scheduleRebuilt: boolean,
): string | null => {
  const common = buildCommonArrays(values)
  const issueLong = common.issueLong
  switch (token) {
    case '[nomor kontrak]':
    case '[bulan romawi]':
    case '[tahun]':
    case '[hari]':
    case '[nama lengkap]':
    case '[tempat, tanggal lahir]':
    case '[alamat sesuai KTP]':
    case '[agama]':
    case '[nomor KTP]':
    case '[nomor HP]':
    case '[negara tujuan]':
    case '[kode tujuan]':
    case '[mitra]':
    case '[nama Pihak Kedua]': {
      const list = common[token as keyof typeof common]
      if (!Array.isArray(list)) return null
      return at(list as (string | null)[], index)
    }
    case '[tanggal]': {
      const list = scheduleRebuilt
        ? [issueLong, issueLong, null]
        : [issueLong, issueLong, null, null, null]
      return at(list, index)
    }
    case '[jumlah]':
      return at(
        [
          String(values.installmentCount),
          String(values.wakalahDocumentReturnBusinessDays),
          String(values.wakalahWrittenWarningCount),
          String(values.wakalahGraceDays),
        ],
        index,
      )
    case '[hapus bila tidak ada]':
      return ''
    case '[pihak mediator, jika ada]':
      return values.wakalahMediator ? ` dengan mediator ${values.wakalahMediator}` : ''
    case '[atau lembaga lain yang disepakati dan berwenang]':
      return values.wakalahDisputeInstitution ? ` atau ${values.wakalahDisputeInstitution}` : ''
    case '[nominal]':
      return at(
        values.qardhAmount > 0
          ? [
              rp(values.qardhAmount),
              rp(values.ujrahTotal),
              rp(values.nafaqahTotal),
              rp(values.ujrahTotal),
              rp(values.qardhAmount),
              rp(values.monthlyInstallment),
            ]
          : [
              rp(values.ujrahTotal),
              rp(values.nafaqahTotal),
              rp(values.ujrahTotal),
              rp(0),
              rp(values.monthlyInstallment),
            ],
        index,
      )
    case '[terbilang]':
      return at([terbilang(values.ujrahTotal)], index)
    case '[total]':
      return at([rp(values.total)], index)
    default:
      return null
  }
}

const resolveJualah = (token: string, index: number, values: ResolvedValues): string | null => {
  const common = buildCommonArrays(values)
  const issueLong = common.issueLong
  const tNafaqah = terbilang(values.nafaqahTotal)
  const tUjrah = terbilang(values.ujrahTotal)
  const tJuala = terbilang(values.jualaTotal)
  const tTotal = terbilang(values.totalIfCoe)
  const tCommitment = terbilang(values.commitmentCompensationAmount)
  switch (token) {
    case '[nomor kontrak]':
    case '[bulan romawi]':
    case '[tahun]':
    case '[hari]':
    case '[nama lengkap]':
    case '[tempat, tanggal lahir]':
    case '[alamat sesuai KTP]':
    case '[agama]':
    case '[nomor KTP]':
    case '[nomor HP]':
    case '[negara tujuan]':
    case '[kode tujuan]':
    case '[nama lengkap Pihak Kedua]': {
      const list = common[token as keyof typeof common]
      if (!Array.isArray(list)) return null
      return at(list as (string | null)[], index)
    }
    case '[mitra]':
      return at([values.lpkMitra, values.lpkMitra], index)
    case '[tanggal]':
      return at([issueLong, issueLong, issueLong], index)
    case '[ujrah]':
      return at(
        Array.from({ length: 5 }, () => rp(values.ujrahTotal)),
        index,
      )
    case '[nafaqah]':
      return at(
        Array.from({ length: 4 }, () => rp(values.nafaqahTotal)),
        index,
      )
    case "[ju'l]":
      return at(
        Array.from({ length: 6 }, () => rp(values.jualaTotal)),
        index,
      )
    case '[total]':
      return at([rp(values.totalIfCoe), rp(values.totalIfCoe)], index)
    case '[terbilang]':
      return at(
        [
          tUjrah,
          tNafaqah,
          tUjrah,
          tJuala,
          tNafaqah,
          tUjrah,
          tNafaqah,
          tUjrah,
          tJuala,
          tTotal,
          tJuala,
          tCommitment,
          tNafaqah,
          tUjrah,
          tJuala,
          tTotal,
        ],
        index,
      )
    case '[jumlah]':
      return at(
        [
          String(values.tenorMonths),
          values.languageMonths,
          values.skillMonths,
          String(values.commitmentSettlementDays),
          String(values.tenorMonths),
          values.languageMonths,
          values.skillMonths,
        ],
        index,
      )
    case '[angsuran]':
      return at([rp(values.monthlyAfterCoe)], index)
    case '[nominal]': {
      const list = [
        rp(values.languageAllowanceMonthly),
        rp(values.skillAllowanceMonthly),
        rp(values.departureAllowanceAmount),
        rp(values.commitmentCompensationAmount),
        rp(values.jualaTotal),
      ]
      return index < list.length ? list[index] : list[list.length - 1]
    }
    default:
      return null
  }
}

const fillTokens = (
  xml: string,
  resolve: (token: string, index: number) => string | null,
): string => {
  const counters = new Map<string, number>()
  return xml.replace(/\[[^\[\]]{1,80}\]/g, (token) => {
    const index = counters.get(token) ?? 0
    counters.set(token, index + 1)
    let value: string | null
    value = resolve(token, index)
    return value === null ? token : escapeXml(value)
  })
}

const ensureUniqueParagraphIds = (xml: string): string => {
  const used = new Set<string>()
  let nextId = 0x00010000
  return xml.replace(/w14:paraId="([0-9a-fA-F]{8})"/g, (attribute, id: string) => {
    if (!used.has(id)) {
      used.add(id)
      return attribute
    }
    let replacement = nextId.toString(16).toUpperCase().padStart(8, '0')
    while (used.has(replacement)) {
      nextId += 1
      replacement = nextId.toString(16).toUpperCase().padStart(8, '0')
    }
    used.add(replacement)
    nextId += 1
    return `w14:paraId="${replacement}"`
  })
}

const deriveFirstPaymentDate = (application: ApplicationData): string => {
  const plan = (application.financialPlan ?? {}) as Record<string, unknown>
  const stored = readText(plan.firstPaymentDate)
  if (/^\d{4}-\d{2}-\d{2}$/.test(stored)) return stored
  const eligibility = (application.eligibility ?? {}) as Record<string, unknown>
  const estimatedDeparture = readText(eligibility.estimatedDeparture)
  if (/^\d{4}-\d{2}-\d{2}$/.test(estimatedDeparture)) {
    const [depYear, depMonth] = estimatedDeparture.split('-').map(Number)
    const nextYear = depMonth === 12 ? depYear + 1 : depYear
    const nextMonth = depMonth === 12 ? 1 : depMonth + 1
    return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
  }
  const now = new Date()
  const nextDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1))
  return nextDate.toISOString().slice(0, 10)
}

const resolveValues = (application: ApplicationData, issuedAt: Date): ResolvedValues => {
  const product = readText(application.product)
  const destinationCode = readText(application.destination) === 'TURKEY' ? 'TUR' : 'JPN'
  const destinationName = destinationCode === 'TUR' ? 'Turki' : 'Jepang'
  const storedPlan = (application.financialPlan ?? {}) as Record<string, unknown>
  const plan = product === 'FULL_COVER' ? storedPlan : withDraft1Defaults({ ...storedPlan })
  const personal = (application.personalDetails ?? {}) as Record<string, unknown>
  const fullCover = (application.fullCoverDetails ?? {}) as Record<string, unknown>

  const name = formatCapitalizedWords(readText(application.applicantName))
  const phone = readText(application.phone)
  const lpkRaw = readText(application.lpkName)
    .replace(/^LPK\s+/i, '')
    .trim()
  const lpkMitra = lpkRaw || null
  const birthPlace = formatCapitalizedWords(readText(personal.birthPlace))
  const birthDate = readText(personal.birthDate)
  const ttlParts: string[] = []
  if (birthPlace) ttlParts.push(birthPlace)
  const birthLong = formatIsoLongDate(birthDate)
  if (birthLong) ttlParts.push(birthLong)
  const ttl = ttlParts.length > 0 ? ttlParts.join(', ') : null
  const address = formatCapitalizedWords(readText(personal.idCardAddress)) || null
  const religionRaw = readText(personal.religion)
  const religion = RELIGION_LABELS[religionRaw] ?? (religionRaw || null)
  const nik = readText(personal.idCardNumber) || null
  const guardianName = formatCapitalizedWords(readText(personal.guardianName)) || null
  const lpkWitnessName = formatCapitalizedWords(readText(plan.lpkWitnessName)) || null

  if (product === 'FULL_COVER') {
    const fullCoverBudget = normalizeFullCoverBudget(plan.fullCoverBudget)
    const budgetTotals = fullCoverBudget
      ? calculateFullCoverBudget(fullCoverBudget, application.destination)
      : null
    const tenorRaw = readNumber(plan.tenorMonths)
    const tenorMonths =
      Number.isInteger(tenorRaw) && tenorRaw >= 1 && tenorRaw <= 36
        ? tenorRaw
        : getDefaultFullCoverTenor(application.destination)
    const nafaqahTotal = budgetTotals?.nafaqahTotal ?? readNumber(plan.nafaqahTotal)
    const calculatedCharges = budgetTotals
      ? calculateFullCoverCharges(budgetTotals.nafaqahTotal, application.destination, tenorMonths)
      : null
    const ujrahTotal = calculatedCharges?.ujrahTotal ?? readNumber(plan.ujrahTotal)
    const jualaTotal = calculatedCharges?.jualaTotal ?? readNumber(plan.jualaTotal)
    const totalObligation =
      calculatedCharges !== null
        ? nafaqahTotal + ujrahTotal
        : readNumber(plan.totalObligation) || nafaqahTotal + ujrahTotal
    const totalIfCoe =
      calculatedCharges !== null
        ? totalObligation + jualaTotal
        : readNumber(plan.totalObligationIfCoe) || totalObligation + jualaTotal
    const monthlyAfterCoe = Math.floor(totalIfCoe / tenorMonths)
    const languageMonths =
      readNumber(fullCoverBudget?.languageMonths ?? fullCover.languageTrainingMonths) > 0
        ? String(readNumber(fullCoverBudget?.languageMonths ?? fullCover.languageTrainingMonths))
        : null
    const skillMonths =
      readNumber(fullCoverBudget?.skillMonths ?? fullCover.skillTrainingMonths) > 0
        ? String(readNumber(fullCoverBudget?.skillMonths ?? fullCover.skillTrainingMonths))
        : null
    return {
      studentSequence: '',
      issuedAt,
      destinationName,
      destinationCode,
      name,
      ttl,
      address,
      religion,
      nik,
      phone,
      nafaqahTotal,
      ujrahTotal,
      nafaqahItems: [],
      ujrahItems: [],
      qardhAmount: 0,
      total: totalObligation,
      installmentCount: tenorMonths,
      monthlyInstallment: monthlyAfterCoe,
      jualaTotal,
      totalIfCoe,
      tenorMonths,
      monthlyAfterCoe,
      languageMonths,
      skillMonths,
      lpkMitra,
      hppInvoiceAmount:
        readNumber(plan.hppLpkInvoiceAmount) || readNumber(fullCover.lpkInvoiceAmount),
      hppPocketMoneyAmount: readNumber(plan.hppPocketMoneyAmount),
      fullCoverCostLines: budgetTotals?.lines ?? [
        {
          label: 'Invoice tagihan LPK',
          recipient: lpkMitra ? `LPK ${lpkMitra}` : 'LPK mitra',
          amount: readNumber(plan.hppLpkInvoiceAmount) || readNumber(fullCover.lpkInvoiceAmount),
        },
        {
          label: 'Uang saku siswa',
          recipient: 'Siswa',
          amount: readNumber(plan.hppPocketMoneyAmount),
        },
      ],
      languageAllowanceMonthly: readNumber(plan.languageAllowanceMonthly),
      skillAllowanceMonthly: readNumber(plan.skillAllowanceMonthly),
      departureAllowanceAmount: readNumber(plan.departureAllowanceAmount),
      commitmentCompensationAmount: Math.round(nafaqahTotal * 0.2),
      commitmentSettlementDays: readNumber(plan.commitmentSettlementDays) || 30,
      installmentPaymentDay:
        Number.isInteger(readNumber(plan.installmentPaymentDay)) &&
        readNumber(plan.installmentPaymentDay) >= 1 &&
        readNumber(plan.installmentPaymentDay) <= 31
          ? readNumber(plan.installmentPaymentDay)
          : 28,
      wakalahDocumentReturnBusinessDays: readNumber(plan.wakalahDocumentReturnBusinessDays),
      wakalahWrittenWarningCount: readNumber(plan.wakalahWrittenWarningCount),
      wakalahGraceDays: readNumber(plan.wakalahGraceDays),
      wakalahOtherUjrahService: readText(plan.wakalahOtherUjrahService) || null,
      wakalahMediator: readText(plan.wakalahMediator) || null,
      wakalahDisputeInstitution: readText(plan.wakalahDisputeInstitution) || null,
      guardianName,
      lpkWitnessName,
    }
  }

  const departureDetails = (application.departureDetails ?? {}) as Record<string, unknown>
  const storedPrincipal = readNumber(plan.principal)
  const principal =
    Number.isSafeInteger(storedPrincipal) && storedPrincipal > 0
      ? storedPrincipal
      : readNumber(departureDetails.requestedFinancingAmount)
  const invoice =
    readNumber(plan.hppLpkInvoiceAmount) || readNumber(departureDetails.outstandingLPKAmount)
  const countRaw =
    readNumber(plan.installmentCount) ||
    readNumber(plan.tenorMonths) ||
    readNumber(departureDetails.requestedTenorMonths)
  const installmentCount =
    Number.isInteger(countRaw) && countRaw >= 1 && countRaw <= 36
      ? countRaw
      : getDefaultDepartureTenor(application.destination)
  const rawUjrahRate = Number(plan.ujrahRatePerMonth)
  const ujrahRatePerMonth =
    Number.isFinite(rawUjrahRate) && rawUjrahRate > 0
      ? rawUjrahRate
      : getDepartureUjrahRate(application.destination)
  const derived = deriveDepartureFinancials({
    principal,
    invoice,
    lpkName: readText(application.lpkName),
    destination: application.destination,
    tenorMonths: installmentCount,
    ujrahRatePerMonth,
  })
  const nafaqahItems = derived.valid
    ? derived.nafaqahItems
    : (coerceFinancingLines(plan.nafaqahItems) ?? [])
  const ujrahItems = derived.valid
    ? derived.ujrahItems
    : (coerceFinancingLines(plan.ujrahItems) ?? [])
  const nafaqahTotal = derived.valid
    ? derived.nafaqahTotal
    : readNumber(plan.nafaqahTotal) || getFinancingLineTotal(nafaqahItems)
  const ujrahTotal = derived.valid
    ? derived.ujrahTotal
    : readNumber(plan.ujrahTotal) || getFinancingLineTotal(ujrahItems)
  const qardhAmount = derived.valid
    ? derived.qardhAmount
    : plan.qardhDisbursed === true
      ? readNumber(plan.qardhAmount)
      : 0
  const refundTotal = readNumber(plan.refundTotal)
  const total = Math.max(0, nafaqahTotal + ujrahTotal + qardhAmount - refundTotal)
  const monthlyInstallment = Math.floor(total / installmentCount)
  return {
    studentSequence: '',
    issuedAt,
    destinationName,
    destinationCode,
    name,
    ttl,
    address,
    religion,
    nik,
    phone,
    nafaqahTotal,
    ujrahTotal,
    nafaqahItems,
    ujrahItems,
    qardhAmount,
    total,
    installmentCount,
    monthlyInstallment,
    jualaTotal: 0,
    totalIfCoe: total,
    tenorMonths: installmentCount,
    monthlyAfterCoe: monthlyInstallment,
    languageMonths: readNumber(plan.wakalahLanguageMonths)
      ? String(readNumber(plan.wakalahLanguageMonths))
      : null,
    skillMonths: readNumber(plan.wakalahSkillMonths)
      ? String(readNumber(plan.wakalahSkillMonths))
      : null,
    lpkMitra,
    hppInvoiceAmount: derived.valid ? derived.invoice : readNumber(plan.hppLpkInvoiceAmount),
    hppPocketMoneyAmount: derived.valid
      ? derived.pocketMoney
      : readNumber(plan.hppPocketMoneyAmount),
    fullCoverCostLines: [],
    languageAllowanceMonthly: readNumber(plan.languageAllowanceMonthly),
    skillAllowanceMonthly: readNumber(plan.skillAllowanceMonthly),
    departureAllowanceAmount: readNumber(plan.departureAllowanceAmount),
    commitmentCompensationAmount: readNumber(plan.commitmentCompensationAmount),
    commitmentSettlementDays: readNumber(plan.commitmentSettlementDays),
    installmentPaymentDay: 28,
    wakalahDocumentReturnBusinessDays: readNumber(plan.wakalahDocumentReturnBusinessDays),
    wakalahWrittenWarningCount: readNumber(plan.wakalahWrittenWarningCount),
    wakalahGraceDays: readNumber(plan.wakalahGraceDays),
    wakalahOtherUjrahService: readText(plan.wakalahOtherUjrahService) || null,
    wakalahMediator: readText(plan.wakalahMediator) || null,
    wakalahDisputeInstitution: readText(plan.wakalahDisputeInstitution) || null,
    guardianName,
    lpkWitnessName,
  }
}

export const buildAkadDocument = async (options: {
  application: ApplicationData
  studentSequence: string
  issuedAt: Date
  draft?: boolean
}): Promise<BuiltAkadDocument> => {
  const { application, studentSequence, issuedAt } = options
  const draft = options.draft === true
  const product = readText(application.product)
  const financialPlan = (application.financialPlan ?? {}) as Record<string, unknown>
  const template: AkadTemplateKind =
    product === 'ALUMNI_FINANCING' || financialPlan.contractType === 'MURABAHAH'
      ? 'MURABAHAH'
      : product === 'FULL_COVER'
        ? 'JUALAH'
        : 'WAKALAH'
  const parsedAkadDate = parseIsoDate(readText(financialPlan.akadDate))
  const documentDate = parsedAkadDate
    ? new Date(
        Date.UTC(
          parsedAkadDate.getUTCFullYear(),
          parsedAkadDate.getUTCMonth(),
          parsedAkadDate.getUTCDate(),
          5,
        ),
      )
    : issuedAt
  const base64 = template === 'JUALAH' ? JUALAH_TEMPLATE_BASE64 : WAKALAH_TEMPLATE_BASE64

  const zip = await JSZip.loadAsync(Buffer.from(base64, 'base64'))
  await recolorHeaderLogo(zip)
  await setHeaderCompanyIdentity(zip)
  await setProgramFooter(
    zip,
    template === 'MURABAHAH'
      ? 'Modal Usaha Alumni'
      : template === 'JUALAH'
        ? 'Full Cover'
        : 'Dana Keberangkatan',
  )
  const documentFile = zip.file('word/document.xml')
  if (!documentFile) throw new Error(TEMPLATE_ERROR)
  let xml = await documentFile.async('string')

  if (template === 'MURABAHAH') {
    const builtMurabahah = buildMurabahahDocumentParts({
      application,
      studentSequence,
      documentDate,
      draft,
    })
    const sectPrMatch = /<w:sectPr[\s\S]*?<\/w:sectPr>/.exec(xml)
    const sectPr = sectPrMatch?.[0] ?? ''
    xml = xml.replace(
      /(<w:body(?:\s[^>]*)?>)[\s\S]*?(<\/w:body>)/,
      `$1${builtMurabahah.bodyContentXml}${sectPr}$2`,
    )
    zip.file('word/document.xml', xml)

    const numberingFile = zip.file('word/numbering.xml')
    if (numberingFile && builtMurabahah.extraNumberingXml) {
      const numberingXml = await numberingFile.async('string')
      zip.file(
        'word/numbering.xml',
        numberingXml.replace('</w:numbering>', `${builtMurabahah.extraNumberingXml}</w:numbering>`),
      )
    }

    if (draft) {
      const headerFile = zip.file('word/header1.xml')
      if (!headerFile) throw new Error(TEMPLATE_ERROR)
      const headerXml = await headerFile.async('string')
      const closeIndex = headerXml.lastIndexOf('</w:hdr>')
      if (closeIndex < 0) throw new Error(TEMPLATE_ERROR)
      zip.file(
        'word/header1.xml',
        `${headerXml.slice(0, closeIndex)}${DRAFT_WATERMARK_VML}${headerXml.slice(closeIndex)}`,
      )
    }

    const bytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    })
    return { bytes, documentNumber: builtMurabahah.documentNumber, template: 'MURABAHAH' }
  }
  if (draft) {
    xml = updateParagraphContaining(
      xml,
      'Draft template.',
      'DRAFT — Dokumen pratinjau. Isi semua bagian dalam tanda [ ] sebelum ditandatangani.',
    )
    xml = updateParagraphContaining(
      xml,
      'No. [nomor kontrak]',
      template === 'JUALAH'
        ? 'DRAFT — [nomor kontrak]/WKL-JAL-[kode tujuan]/VSV-WSB/[bulan romawi]/[tahun]'
        : 'DRAFT — [nomor kontrak]/WKL-[kode tujuan]/VSV-WSB/[bulan romawi]/[tahun]',
    )
  } else {
    xml = removeDraftTemplateNotice(xml)
  }

  const values = resolveValues(application, documentDate)
  values.studentSequence = studentSequence
  if (template === 'JUALAH') {
    xml = updateParagraphContaining(
      xml,
      'bulan pertama setelah keberangkatan ke Jepang',
      `angsuran dibayar setiap tanggal ${values.installmentPaymentDay}, dimulai pada bulan siswa mulai bekerja dan menerima penghasilan di negara tujuan`,
    )
  }

  assertTokenCount(xml, '[nomor kontrak]', 1)

  if (template === 'WAKALAH') {
    const nafaqahItems = values.nafaqahItems
    const ujrahItems = values.ujrahItems
    if (values.qardhAmount > 0) {
      xml = updateParagraphContaining(
        xml,
        'Ruang lingkup pembayaran PIHAK PERTAMA',
        'Ruang lingkup pembayaran PIHAK PERTAMA kepada pihak ketiga atas nama PIHAK KEDUA, termasuk uang saku tunai sebesar Rp[nominal] yang diserahkan langsung kepada PIHAK KEDUA, adalah sebagai berikut:',
      )
    }
    assertTokenCount(xml, '[nominal]', values.qardhAmount > 0 ? 6 : 5)
    assertTokenCount(xml, '[jumlah]', 4)

    xml = updateParagraphContaining(
      xml,
      '[jasa lain yang dikerjakan PIHAK PERTAMA sendiri, jelaskan]',
      values.wakalahOtherUjrahService
        ? `Jasa lain yang dikerjakan PIHAK PERTAMA: ${values.wakalahOtherUjrahService}`
        : null,
    )

    const schedule = calculateInstallmentSchedule(
      values.total,
      values.installmentCount,
      deriveFirstPaymentDate(application),
    )
    let scheduleRebuilt = false
    let scheduleRowModel = buildScheduleRowTemplates(xml)
    if (schedule && scheduleRowModel) {
      const scheduleRows = schedule.map((entry) =>
        replaceTableRowCells(scheduleRowModel as string, [
          String(entry.installment),
          '',
          `Rp${rp(entry.amount)}`,
          `Rp${rp(entry.remainingBalance)}`,
        ]),
      )
      xml = applyScheduleTable(xml, scheduleRows)
      scheduleRebuilt = true
      scheduleRowModel = null
    }

    const expectedTanggal = scheduleRebuilt ? 3 : 4
    assertTokenCount(xml, '[tanggal]', expectedTanggal)

    const lampiranNafaqahItems = [
      ...nafaqahItems,
      {
        label: 'Uang saku',
        recipient: 'PIHAK KEDUA (diterima tunai)',
        amount: values.qardhAmount,
      },
    ]
    if (lampiranNafaqahItems.length > 0 || ujrahItems.length > 0) {
      const location = findTableByMarker(xml, 'Penerima pembayaran')
      if (location) {
        const table = xml.slice(location.start, location.end)
        const parts = parseCostTable(table)
        xml = applyCostTable(
          xml,
          parts,
          lampiranNafaqahItems,
          ujrahItems,
          values.nafaqahTotal,
          values.ujrahTotal,
          values.qardhAmount,
          values.total,
        )
      }
    }

    xml = applyAppendixDocumentsTable(xml)

    xml = fillTokens(xml, (token, index) => resolveWakalah(token, index, values, scheduleRebuilt))
  } else {
    assertTokenCount(xml, '[tanggal]', 3)
    xml = applyFullCoverCostTable(xml, values)
    xml = applyAppendixDocumentsTable(xml)
    xml = fillTokens(xml, (token, index) => resolveJualah(token, index, values))
  }

  xml = ensureUniqueParagraphIds(xml)
  xml = addAppendixReceiptSignatureSpace(xml)
  zip.file('word/document.xml', xml)

  const currentHeader = await zip.file('word/header1.xml')?.async('string')
  if (currentHeader && !currentHeader.includes('PT VWORKS KOLABORASI BERSAMA')) {
    await recolorHeaderLogo(zip)
  }
  await setHeaderCompanyIdentity(zip)

  if (draft) {
    const headerFile = zip.file('word/header1.xml')
    if (!headerFile) throw new Error(TEMPLATE_ERROR)
    const headerXml = await headerFile.async('string')
    const closeIndex = headerXml.lastIndexOf('</w:hdr>')
    if (closeIndex < 0) throw new Error(TEMPLATE_ERROR)
    zip.file(
      'word/header1.xml',
      `${headerXml.slice(0, closeIndex)}${DRAFT_WATERMARK_VML}${headerXml.slice(closeIndex)}`,
    )
  }
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  const sequence = studentSequence || '0000'
  const romawi = ROMAN_MONTHS[documentDate.getUTCMonth()] ?? 'I'
  const year = String(documentDate.getUTCFullYear())
  const documentNumber =
    template === 'JUALAH'
      ? `${sequence}/WKL-JAL-${values.destinationCode}/VSV-WSB/${romawi}/${year}`
      : `${sequence}/WKL-${values.destinationCode}/VSV-WSB/${romawi}/${year}`

  return { bytes, documentNumber, template }
}
