import { useSortable } from '@dnd-kit/sortable'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: page.id })

  const selected = usePages((s) => s.selected.includes(page.id))
  // Pages that match the search are marked, the rest fade once it is done.
  const matches = useMatches(page)
  const searched = useSearch((s) => s.results.done)
  const toggleSelected = usePages((s) => s.toggleSelected)
  const openViewer = useViewer((s) => s.open)

  return (
    <li
      ref={setNodeRef}
      className={`grid-item${isDragging ? ' is-dragging' : ''}${selected ? ' is-selected' : ''}${matches ? ' is-match' : ''}${searched && !matches ? ' is-miss' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      title={t('grid.open', { n: number })}
      {...attributes}
      aria-label={`${origin ? t('grid.pageOf', { n: number, name: origin.name }) : t('grid.page', { n: number })}${matches ? `, ${t('grid.matches', { count: matches.length })}` : ''}`}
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
      <Contents
        page={page}
        number={number}
        name={origin?.name}
        color={origin?.color}
        matches={matches?.length}
        selected={selected}
      />
    </li>
  )
}

type ContentsProps = {
  page: PageItem
  number: number
  name?: string
  color?: string
  matches?: number
  selected: boolean
}

// Every item is rendered again on each step of a drag, which adds up over
// hundreds of pages. What is inside does not change then, so it is kept.
const Contents = memo(function Contents({ page, number, name, color, matches, selected }: ContentsProps) {
  const { t } = useTranslation()
  const toggleSelected = usePages((s) => s.toggleSelected)
  const rotate = usePages((s) => s.rotate)
  const remove = usePages((s) => s.remove)

  // The little buttons sit inside the draggable item, so they must not
  // let their clicks reach it and flip the selection.
  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  return (
    <>
      <PageThumb
        page={page}
        number={number}
        origin={name === undefined ? undefined : { name, color: color! }}
        matches={matches}
      />

      <input
        type="checkbox"
        className="pick"
        checked={selected}
        onChange={() => toggleSelected(page.id)}
        onClick={(e) => e.stopPropagation()}
        aria-label={t('grid.select', { n: number })}
      />
      <div className="page-actions">
        <button
          type="button"
          className="mini"
          onClick={act(() => rotate([page.id], -90))}
          aria-label={t('grid.rotateLeft', { n: number })}
          title={t('common.rotateLeft')}
        >
          <RotateLeftIcon />
        </button>
        <button
          type="button"
          className="mini"
          onClick={act(() => rotate([page.id], 90))}
          aria-label={t('grid.rotateRight', { n: number })}
          title={t('common.rotateRight')}
        >
          <RotateRightIcon />
        </button>
        <button
          type="button"
          className="mini mini--danger"
          onClick={act(() => remove([page.id]))}
          aria-label={t('grid.delete', { n: number })}
          title={t('common.delete')}
        >
          <TrashIcon />
        </button>
      </div>
    </>
  )
})
