/**
 * Word (.docx) export of a package document. Same content, order, numbering,
 * captions and references as the document preview (docs/export.md). Built
 * locally in the browser; loaded on demand.
 */
import {
  AlignmentType, Document, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx'
import type { FigureBlock, Package, PackageVersion, RequirementVersion, TableBlock } from '../core/models'

type ContentBlock = TableBlock | FigureBlock
import { segmentText, type BlockNumbers, type DocNode } from '../modules/documents'

export type Translate = (key: string, params?: Record<string, unknown>) => string
export interface FigureImage { data: Uint8Array; width: number; height: number }

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]
const heading = (depth: number) => HEADINGS[Math.min(depth, HEADINGS.length) - 1]

/** `{type} {number} – {wording} ({role})`, identical to the preview. */
export function captionText(block: ContentBlock, number: number, t: Translate): string {
  const wording = (block.captionMode === 'custom' ? block.captionText : block.title)?.trim() || t('req.block.missing')
  const role = block.role ? t(`req.block.${block.role}`).toLowerCase() : t('req.block.missing')
  return `${t(block.type === 'illustration' ? 'doc.figure' : 'req.block.table')} ${number} – ${wording} (${role})`
}

/** Plain-text lines become runs separated by line breaks. */
function runs(text: string, opts: { bold?: boolean; size?: number } = {}): TextRun[] {
  return text.split('\n').map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : undefined, ...opts }))
}

function prose(v: RequirementVersion, numbers: BlockNumbers, t: Translate): Paragraph {
  const children = segmentText(v, numbers).flatMap(s =>
    s.kind === 'text' ? runs(s.text)
      : s.target ? [new TextRun(`${t(s.target.kind === 'figure' ? 'doc.figure' : 'req.block.table')} ${s.target.number}`)]
        : [new TextRun({ text: `[${t('doc.unresolved')}]`, highlight: 'yellow' })])
  return new Paragraph({ children, spacing: { after: 120 } })
}

function table(block: TableBlock): Table {
  const cell = (text: string, header = false) => new TableCell({ children: [new Paragraph({ children: runs(text, { bold: header }) })] })
  const rows = [
    ...(block.headings ? [new TableRow({ tableHeader: true, children: block.headings.map(h => cell(h, true)) })] : []),
    ...block.rows.map(r => new TableRow({ cantSplit: true, children: r.map(c => cell(c)) })),
  ]
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } })
}

function blocks(v: RequirementVersion, numbers: BlockNumbers, t: Translate, figures: ReadonlyMap<string, FigureImage>): (Paragraph | Table)[] {
  return (v.contentBlocks ?? []).flatMap((b, i) => {
    const caption = new Paragraph({ children: [new TextRun({ text: captionText(b, numbers.get(b.id)?.number ?? i + 1, t), bold: true, size: 20 })], keepNext: true, spacing: { before: 160, after: 80 } })
    if (b.type === 'table') return [caption, table(b), new Paragraph('')]
    const img = figures.get(b.id)
    if (!img) return [caption, new Paragraph({ children: [new TextRun({ text: `[${t('doc.figureUnavailable')}]`, highlight: 'yellow' })] })]
    // Fit within ~16 cm (600 px at 96 dpi) without enlarging.
    const scale = Math.min(1, 600 / img.width)
    return [caption, new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({ type: 'png', data: img.data, transformation: { width: Math.round(img.width * scale), height: Math.round(img.height * scale) },
        altText: { name: b.title ?? 'figure', title: b.title ?? '', description: b.altText ?? b.title ?? '' } })],
    })]
  })
}

export function documentChildren(nodes: DocNode[], t: Translate, figures: ReadonlyMap<string, FigureImage>, depth = 1): (Paragraph | Table)[] {
  return nodes.flatMap((n): (Paragraph | Table)[] => {
    if (n.kind === 'section') return [new Paragraph({ text: n.title, heading: heading(n.depth), keepNext: true }), ...documentChildren(n.children, t, figures, n.depth + 1)]
    const v = n.version
    if (!v) return [new Paragraph({ children: [new TextRun({ text: `[${t('doc.missingRequirement')}]`, highlight: 'yellow' })] })]
    const meta = `${t('req.field.obligation')}: ${t(`obligation.${v.obligation}`)} · ${t('req.field.verificationMethod')}: ${t(`verification.${v.verificationMethod ?? 'unspecified'}`)} · ${t('req.history.version', { n: v.versionNumber })}`
    return [
      new Paragraph({ text: `${n.code ?? t('status.draft')} – ${v.title}`, heading: heading(depth), keepNext: true }),
      new Paragraph({ children: [new TextRun({ text: meta, size: 18, color: '555555' })], spacing: { after: 80 } }),
      prose(v, n.numbers, t),
      ...blocks(v, n.numbers, t, figures),
      ...(v.sourceReference ? [new Paragraph({ children: [new TextRun({ text: `${t('req.field.sourceReference')}: ${v.sourceReference}`, size: 18, color: '555555' })] })] : []),
    ]
  })
}

export interface DocxInput {
  pkg: Package; pv: PackageVersion; organization?: string; doc: DocNode[]; t: Translate; figures?: ReadonlyMap<string, FigureImage>; status: string; language: string
}

export const packageDocx = (input: DocxInput): Promise<Blob> => Packer.toBlob(packageDocument(input))

export function packageDocument(input: DocxInput): Document {
  const { pkg, pv, doc, t, status, language } = input
  const header = [
    new Paragraph({ children: [new TextRun({ text: pkg.code, color: '555555' })] }),
    new Paragraph({ text: pkg.name, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun(`${t('pkg.versionLabel', { n: pv.versionNumber })} – ${status}`)], spacing: { after: 200 } }),
    ...(input.organization || pv.responsibleUnit
      ? [new Paragraph({ children: [new TextRun([input.organization, pv.responsibleUnit && `${t('pkg.meta.unit')}: ${pv.responsibleUnit}`].filter(Boolean).join(' · '))], spacing: { after: 200 } })]
      : []),
    ...(pkg.description ? [new Paragraph({ children: runs(pkg.description), spacing: { after: 200 } })] : []),
  ]
  return new Document({
    creator: input.organization ?? 'Specfolio',
    title: `${pkg.code} ${pkg.name}`,
    description: t('pkg.versionLabel', { n: pv.versionNumber }),
    styles: { default: { document: { run: { font: 'Calibri', size: 22, language: { value: language } } } } },
    sections: [{ children: [...header, ...(doc.length ? documentChildren(doc, t, input.figures ?? new Map()) : [new Paragraph(t('doc.empty'))])] }],
  })
}

/** Browser only: render an approved static SVG to PNG (2× for print), locally. */
export async function rasteriseSvg(svg: string): Promise<FigureImage> {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  const width = img.naturalWidth || 600
  const height = img.naturalHeight || 400
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = height * 2
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob(b => (b ? ok(b) : fail(new Error('PNG conversion failed'))), 'image/png'))
  return { data: new Uint8Array(await blob.arrayBuffer()), width, height }
}
