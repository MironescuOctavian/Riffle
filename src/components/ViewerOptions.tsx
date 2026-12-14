import { useTranslation } from 'react-i18next'
import { COLORS } from '../lib/marks'
import { isCropped } from '../lib/crop'
import type { Crop } from '../store/types'

type CropProps = {
  crop: Crop | undefined
  // Whether there are other pages to copy the crop to.
  canCopy: boolean
  onReset: () => void
  onCopyToAll: () => void
}

export function CropActions({ crop, canCopy, onReset, onCopyToAll }: CropProps) {
  const { t } = useTranslation()

  return (
    <div className="viewer-options">
      <button type="button" className="btn" disabled={!isCropped(crop)} onClick={onReset}>
        {t('viewer.options.resetCrop')}
      </button>
      <button
        type="button"
        className="btn"
        disabled={!isCropped(crop) || !canCopy}
        onClick={onCopyToAll}
        title={t('viewer.options.useOnAllTitle')}
      >
        {t('viewer.options.useOnAll')}
      </button>
    </div>
  )
}

type MarkProps = {
  color: string
  // The colours to choose from, which are lighter for a highlighter.
  colors?: readonly string[]
  onColor: (color: string) => void
  // True while text is being typed, when clicking here must not take focus
  // away from the box.
  keepFocus: boolean
  // A highlight has no size to set.
  slider?: { label: string; unit: string; min: number; max: number; value: number }
  onSize: (value: number) => void
  onSizeEnd: () => void
  // Only in the signature tool.
  signature?: { saved: boolean; onDraw: () => void; onForget: () => void }
  onDelete?: () => void
}

// Colour, size and the buttons that go with the tool in use.
export function MarkOptions({
  color,
  colors = COLORS,
  onColor,
  keepFocus,
  slider,
  onSize,
  onSizeEnd,
  signature,
  onDelete,
}: MarkProps) {
  const { t } = useTranslation()

  return (
    <div className="viewer-options">
      <div className="swatches" role="group" aria-label={t('viewer.options.colour')}>
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className="swatch"
            style={{ background: c }}
            aria-label={t('viewer.options.colourValue', { value: c })}
            aria-pressed={color === c}
            onMouseDown={(e) => keepFocus && e.preventDefault()}
            onClick={() => onColor(c)}
          />
        ))}
      </div>

      {slider && (
      <label className="viewer-slider">
        <span>
          {slider.label} <output>{slider.value} {slider.unit}</output>
        </span>
        <input
          type="range"
          aria-label={slider.label}
          min={slider.min}
          max={slider.max}
          step={1}
          value={slider.value}
          onChange={(e) => onSize(Number(e.target.value))}
          // A slider produces a value for every step. They are shown as they
          // come and written to the page once, when it is let go.
          onPointerUp={onSizeEnd}
          onKeyUp={onSizeEnd}
          onBlur={onSizeEnd}
        />
      </label>
      )}

      {signature && (
        <>
          <button type="button" className="btn" onClick={signature.onDraw}>
            {signature.saved ? t('viewer.options.drawNewSignature') : t('viewer.options.drawSignature')}
          </button>
          {signature.saved && (
            <button
              type="button"
              className="btn"
              onClick={signature.onForget}
              title={t('viewer.options.forgetTitle')}
            >
              {t('viewer.options.forget')}
            </button>
          )}
        </>
      )}
      {onDelete && (
        <button type="button" className="btn" onClick={onDelete}>
          {t('common.delete')}
        </button>
      )}
    </div>
  )
}
