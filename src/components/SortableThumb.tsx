import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { PageItem } from '../store/types'
import { PageThumb } from './PageThumb'

type Props = {
  page: PageItem
  number: number
}

export function SortableThumb({ page, number }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: page.id })

  return (
    <li
      ref={setNodeRef}
      className={`grid-item${isDragging ? ' is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      <PageThumb page={page} number={number} />
    </li>
  )
}
