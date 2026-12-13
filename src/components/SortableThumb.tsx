import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { usePages } from '../store/pagesStore'
import { useMatches, useSearch } from '../store/searchStore'
import { useViewer } from '../store/viewerStore'
import type { PageItem } from '../store/types'
import { RotateLeftIcon, RotateRightIcon, TrashIcon } from './icons'
import { PageThumb } from './PageThumb'

type Props = {
  page: PageItem
  number: number
  origin?: { name: string; color: string }
}

export function SortableThumb({ page, number, origin }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: page.id })

  const selected = usePages((s) => s.selected.includes(page.id))
  // Pages that match the search are marked, the rest fade once it is done.
  const matches = useMatches(page)
  const searched = useSearch((s) => s.results.done)
  const toggleSelected = usePages((s) => s.toggleSelected)
  const openViewer = useViewer((s) => s.open)
  const rotate = usePages((s) => s.rotate)
  const remove = usePages((s) => s.remove)

  // The little buttons sit inside the draggable item, so they must not
  // let their clicks reach it and flip the selection.
  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  return (
    <li
      ref={setNodeRef}
      className={`grid-item${isDragging ? ' is-dragging' : ''}${selected ? ' is-selected' : ''}${matches ? ' is-match' : ''}${searched && !matches ? ' is-miss' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      title={`Open page ${number} (drag to move it)`}
      {...attributes}
      aria-label={`Page ${number}${origin ? ` of ${origin.name}` : ''}${matches ? `, ${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : ''}`}
      {...listeners}
      // A plain click opens the page. Holding Ctrl, Cmd or Shift while
      // clicking selects it instead, like the checkbox does.
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) toggleSelected(page.id)
        else openViewer(page.id)
      }}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e)
        if (e.key === 'Enter' && e.target === e.currentTarget) openViewer(page.id)
      }}
    >
      <PageThumb page={page} number={number} origin={origin} matches={matches?.length} />

      <input
        type="checkbox"
        className="pick"
        checked={selected}
        onChange={() => toggleSelected(page.id)}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Select page ${number}`}
      />
      <div className="page-actions">
        <button
          type="button"
          className="mini"
          onClick={act(() => rotate([page.id], -90))}
          aria-label={`Rotate page ${number} left`}
          title="Rotate left"
        >
          <RotateLeftIcon />
        </button>
        <button
          type="button"
          className="mini"
          onClick={act(() => rotate([page.id], 90))}
          aria-label={`Rotate page ${number} right`}
          title="Rotate right"
        >
          <RotateRightIcon />
        </button>
        <button
          type="button"
          className="mini mini--danger"
          onClick={act(() => remove([page.id]))}
          aria-label={`Delete page ${number}`}
          title="Delete"
        >
          <TrashIcon />
        </button>
      </div>
    </li>
  )
}
