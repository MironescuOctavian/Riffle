import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { useMemo } from 'react'
import { contentSourceIds } from '../lib/naming'
import { sourceColor } from '../lib/sourceColor'
import { usePages } from '../store/pagesStore'
import { SortableThumb } from './SortableThumb'
import './PageGrid.css'

export function PageGrid() {
  const pages = usePages((s) => s.pages)
  const sources = usePages((s) => s.sources)
  const movePage = usePages((s) => s.movePage)

  // Name the origin of each page only when it is not obvious, that is when
  // pages from more than one file are in the grid.
  const showOrigin = useMemo(() => contentSourceIds(pages, sources).length > 1, [pages, sources])
  const sourceOrder = useMemo(() => Object.keys(sources), [sources])

  const sensors = useSensors(
    // A few pixels of travel before a drag starts, so plain clicks on a
    // page (which open it) are not swallowed.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Enter opens the page, so only Space picks it up. Either puts it down.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = pages.findIndex((p) => p.id === active.id)
    const to = pages.findIndex((p) => p.id === over.id)
    if (from !== -1 && to !== -1) movePage(from, to)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
        <ol className="grid">
          {pages.map((page, i) => (
            <SortableThumb
              key={page.id}
              page={page}
              number={i + 1}
              origin={
                showOrigin
                  ? {
                      name: sources[page.sourceId].name,
                      color: sourceColor(sourceOrder.indexOf(page.sourceId)),
                    }
                  : undefined
              }
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
