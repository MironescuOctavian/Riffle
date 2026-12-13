import { usePages } from '../store/pagesStore'
import { PageThumb } from './PageThumb'
import './PageGrid.css'

export function PageGrid() {
  const pages = usePages((s) => s.pages)

  return (
    <ol className="grid">
      {pages.map((page, i) => (
        <li key={page.id}>
          <PageThumb page={page} number={i + 1} />
        </li>
      ))}
    </ol>
  )
}
