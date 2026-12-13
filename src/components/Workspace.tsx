import { DropZone } from './DropZone'
import { PageGrid } from './PageGrid'
import { PageViewer } from './PageViewer'
import { Problems } from './Problems'
import { Toolbar } from './Toolbar'

type Props = {
  onFiles: (files: File[]) => void
  busy: boolean
  dragging: boolean
  problems: string[]
}

// Everything that is shown once there are pages. It is its own chunk, so the
// start page does not pay for the grid, the viewer and drag and drop.
export function Workspace({ onFiles, busy, dragging, problems }: Props) {
  return (
    <main className="workspace">
      <DropZone onFiles={onFiles} compact busy={busy} dragging={dragging} />
      <Problems items={problems} />
      <h1 className="visually-hidden">Your pages</h1>
      <Toolbar />
      <p className="workspace-hint">
        Click a page to open it full size, where you can crop, write, draw and sign. Drag pages to
        reorder them.
      </p>
      <PageGrid />
      <PageViewer />
    </main>
  )
}
