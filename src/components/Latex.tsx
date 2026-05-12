import { InlineMath, BlockMath } from 'react-katex'

const INLINE_RE = /\$([^$\n]+)\$/g
const BLOCK_RE = /\$\$([\s\S]+?)\$\$/g

type Segment = { kind: 'text' | 'inline' | 'block'; value: string }

function tokenize(text: string): Segment[] {
  const segments: Segment[] = []
  let cursor = 0
  const matches: { start: number; end: number; kind: 'inline' | 'block'; value: string }[] = []

  let m: RegExpExecArray | null
  while ((m = BLOCK_RE.exec(text)) !== null) {
    matches.push({ start: m.index, end: m.index + m[0].length, kind: 'block', value: m[1] })
  }
  // Skip inline ranges that overlap block ranges
  const blockRanges = matches.map(b => [b.start, b.end] as const)
  INLINE_RE.lastIndex = 0
  while ((m = INLINE_RE.exec(text)) !== null) {
    const start = m.index
    const end = start + m[0].length
    const overlaps = blockRanges.some(([bs, be]) => start < be && end > bs)
    if (!overlaps) matches.push({ start, end, kind: 'inline', value: m[1] })
  }
  matches.sort((a, b) => a.start - b.start)

  for (const match of matches) {
    if (match.start > cursor) segments.push({ kind: 'text', value: text.slice(cursor, match.start) })
    segments.push({ kind: match.kind, value: match.value })
    cursor = match.end
  }
  if (cursor < text.length) segments.push({ kind: 'text', value: text.slice(cursor) })
  return segments
}

export default function Latex({ children }: { children: string }) {
  const segments = tokenize(children)
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.kind === 'inline') {
          try {
            return <InlineMath key={i} math={seg.value} />
          } catch {
            return <code key={i}>{seg.value}</code>
          }
        }
        if (seg.kind === 'block') {
          try {
            return <BlockMath key={i} math={seg.value} />
          } catch {
            return <pre key={i}>{seg.value}</pre>
          }
        }
        return (
          <span key={i} className="whitespace-pre-wrap">
            {seg.value}
          </span>
        )
      })}
    </>
  )
}
