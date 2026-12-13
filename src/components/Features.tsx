import './Features.css'

const FEATURES = [
  {
    title: 'Arrange',
    text: 'Drag pages into order, rotate, duplicate, reverse, delete or pull a few out into a new file. Pick odd or even pages in one click.',
  },
  {
    title: 'Mark up',
    text: 'Write on a page, draw on it, or crop it to size. Every change is one undo step and shows on the thumbnails.',
  },
  {
    title: 'Sign',
    text: 'Draw your signature once, place it on any page and move or resize it. It is kept in this browser only, if you let it.',
  },
  {
    title: 'Find',
    text: 'Search the text of every page at once. Case, accents and spacing are ignored, and matches are highlighted on the page.',
  },
  {
    title: 'Combine and convert',
    text: 'Merge several PDFs, turn photos into pages, split a document into a ZIP of files, or export pages as PNG or JPG.',
  },
  {
    title: 'Finish',
    text: 'Add page numbers, a watermark, and the title, author and keywords before you download.',
  },
]

const FACTS = [
  ['No upload', 'There is no server to send a file to. Pages are read and written in this tab.'],
  ['No account', 'Nothing to sign up for, and nothing is saved between visits.'],
  ['Check it yourself', 'Open the network tab of your browser tools while you work. No file ever leaves.'],
]

export function Features() {
  return (
    <>
      <section className="features" aria-labelledby="features-title">
        <p className="eyebrow">What it does</p>
        <h2 id="features-title">Edit a PDF without handing it to anyone</h2>
        <ul className="feature-grid">
          {FEATURES.map((f, i) => (
            <li key={f.title} className="feature">
              <span className="feature-index mono">{String(i + 1).padStart(2, '0')}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="privacy-band" aria-labelledby="privacy-title">
        <div className="privacy-band-inner">
          <div>
            <p className="eyebrow">Privacy</p>
            <h2 id="privacy-title">Your files stay on your device</h2>
          </div>
          <dl className="facts">
            {FACTS.map(([term, detail]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  )
}
