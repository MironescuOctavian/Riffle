import './Backdrop.css'

// Faded panels of the app's own code behind the page, in the spirit of the
// author's portfolio. Pure decoration: hidden from screen readers and from
// the pointer, and static, so it costs nothing while scrolling.
const PANELS = [
  {
    name: 'redact.ts',
    code: `export async function flattenRedacted(groups, sources) {
  for (const item of group) {
    if (!hasRedaction(item)) continue
    // Text under a black box must not stay in the file
    const bytes = await flattenPage(item)
    pages.push({ sourceId: id, pageIndex: 0 })
  }
  return { groups: flat, sources }
}`,
  },
  {
    name: 'ocrLayer.ts',
    code: `for (const word of words) {
  const [x, y] = toPageSpace(word.left, word.bottom, frame)
  face.draw(page, \`\${word.text} \`, {
    x, y, size,
    rotate: degrees(rotation),
    opacity: 0, // invisible, but searchable
  })
}`,
  },
  {
    name: 'exportClient.ts',
    code: `const client = createExportClient(defaultTransport)

// pdf-lib runs in a web worker, so the page stays smooth
export const exportPdf = client.exportPdf.bind(client)
export const exportGroups = client.exportGroups.bind(client)`,
  },
  {
    name: 'marks.ts',
    code: `export type ShapeKind = 'highlight' | 'box' | 'arrow' | 'redact'

export function markAt(marks, point, measure, page, slack) {
  for (const mark of [...marks].reverse()) {
    if (hits(mark, point)) return mark
  }
}`,
  },
]

const TOKEN =
  /(\/\/.*|'[^']*'|`[^`]*`|\b(?:export|const|async|function|for|of|if|await|return|type|continue)\b)/g

function Line({ text }: { text: string }) {
  return (
    <>
      {text.split(TOKEN).map((part, i) => {
        if (i % 2 === 0) return part
        const kind = part.startsWith('//') ? 'c' : /^['`]/.test(part) ? 's' : 'k'
        return (
          <span key={i} className={`tok-${kind}`}>
            {part}
          </span>
        )
      })}
    </>
  )
}

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="backdrop-fade">
        {PANELS.map((panel, i) => (
          <div key={panel.name} className={`code-panel code-panel--${i + 1}`}>
            <div className="code-tab mono">{panel.name}</div>
            <pre className="code-body mono">
              {panel.code.split('\n').map((line, n) => (
                <div key={n}>
                  <Line text={line} />
                </div>
              ))}
            </pre>
          </div>
        ))}
      </div>
    </div>
  )
}
