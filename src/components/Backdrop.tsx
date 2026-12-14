import './Backdrop.css'

// Faint sheets of paper scattered behind the page, as if a stack of PDFs had
// been spread on a desk. Pure decoration: hidden from screen readers and from
// the pointer, and static, so it costs nothing while scrolling.
const SHEETS = [1, 2, 3, 4, 5]

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="backdrop-fade">
        {SHEETS.map((n) => (
          <span key={n} className={`ghost ghost--${n}`}>
            <span className="ghost-title" />
          </span>
        ))}
      </div>
    </div>
  )
}
