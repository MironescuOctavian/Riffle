// Small stroke icons, drawn on a 16px grid. They take their colour from
// the surrounding text so they follow the theme.
type IconProps = { path: string }

function Icon({ path }: IconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

export const RotateLeftIcon = () => <Icon path="M3 6V2.5M3 6h3.5M3.4 6A5 5 0 1 1 3 8" />
export const RotateRightIcon = () => <Icon path="M13 6V2.5M13 6H9.5M12.6 6A5 5 0 1 0 13 8" />
export const TrashIcon = () => (
  <Icon path="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5M7 7v3.5M9 7v3.5" />
)
