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

export const ChevronIcon = () => <Icon path="M4 6l4 4 4-4" />
export const UploadIcon =() => <Icon path="M8 11V2.5M4.5 6L8 2.5 11.5 6M2.5 10.5v3h11v-3" />
export const LockIcon =() => <Icon path="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z" />
export const SunIcon = () => (
  <Icon path="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2M3.4 3.4l.85.85M11.75 11.75l.85.85M3.4 12.6l.85-.85M11.75 4.25l.85-.85" />
)
export const MoonIcon = () => <Icon path="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" />
export const MonitorIcon = () => <Icon path="M2 3h12v8H2zM5.5 14h5M8 11v3" />

export const RotateLeftIcon = () => <Icon path="M3 6V2.5M3 6h3.5M3.4 6A5 5 0 1 1 3 8" />
export const RotateRightIcon = () => <Icon path="M13 6V2.5M13 6H9.5M12.6 6A5 5 0 1 0 13 8" />
export const TrashIcon = () => (
  <Icon path="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5M7 7v3.5M9 7v3.5" />
)

export const CropIcon = () => <Icon path="M4.5 1.5v10h10M1.5 4.5h10v10" />
export const CloseIcon = () => <Icon path="M3.5 3.5l9 9M12.5 3.5l-9 9" />
