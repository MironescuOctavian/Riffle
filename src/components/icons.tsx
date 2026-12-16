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

// Larger icons for the cards and the front page, drawn on a 24px grid.
function Icon24({ children, size = 24 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export const ArrangeIcon = () => (
  <Icon24>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
    <path d="M14 17h6.5M17.5 14l3 3-3 3" />
  </Icon24>
)
export const MarkupIcon = () => (
  <Icon24>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
  </Icon24>
)
export const SignIcon = () => (
  <Icon24>
    <path d="M3 16c2.5-6 4-9 5.5-9s.5 7 3 7 2.5-4.5 4.5-4.5 1.5 2.5 3.5 2.5" />
    <path d="M3 20.5h18" />
  </Icon24>
)
export const SearchIcon = () => (
  <Icon24>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M20.5 20.5l-5.4-5.4" />
  </Icon24>
)
export const RedactIcon = () => (
  <Icon24>
    <path d="M4 5.5h16M4 18.5h9" />
    <rect x="4" y="10" width="16" height="4" rx="1" fill="currentColor" />
  </Icon24>
)
export const LayersIcon = () => (
  <Icon24>
    <path d="M12 3l9 5-9 5-9-5z" />
    <path d="M3 12.5l9 5 9-5" />
    <path d="M3 17l9 5 9-5" />
  </Icon24>
)
export const ShrinkIcon = () => (
  <Icon24>
    <path d="M4 4l5.5 5.5M9.5 4.5v5h-5M20 20l-5.5-5.5M14.5 19.5v-5h5M20 4l-5.5 5.5M14.5 4.5v5h5M4 20l5.5-5.5M9.5 19.5v-5h-5" />
  </Icon24>
)
export const PasswordIcon = () => (
  <Icon24>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M7.5 10.5V7.8a4.5 4.5 0 0 1 9 0v2.7M12 14.5v2.5" />
  </Icon24>
)
export const AnywhereIcon = () => (
  <Icon24>
    <rect x="3" y="4.5" width="13" height="10" rx="1.5" />
    <path d="M6 19h7M9.5 14.5V19" />
    <rect x="15" y="9.5" width="6.5" height="11" rx="1.5" />
  </Icon24>
)
export const GlobeIcon = () => (
  <Icon24 size={16}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" />
  </Icon24>
)
export const ShieldIcon = () => (
  <Icon24 size={18}>
    <path d="M12 3l7.5 2.8v5.7c0 4.6-3.2 7.9-7.5 9.5-4.3-1.6-7.5-4.9-7.5-9.5V5.8z" />
    <path d="M8.8 12l2.2 2.2 4.2-4.4" />
  </Icon24>
)
export const UserIcon = () => (
  <Icon24 size={18}>
    <circle cx="12" cy="8" r="3.8" />
    <path d="M4.5 20.5c.8-4 4-6 7.5-6s6.7 2 7.5 6" />
  </Icon24>
)
export const ScanIcon = () => (
  <Icon24 size={18}>
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
    <path d="M4 12h16" />
  </Icon24>
)
export const CodeIcon = () => (
  <Icon24 size={26}>
    <path d="M7.5 7L2.5 12l5 5M16.5 7l5 5-5 5M14 4.5l-4 15" />
  </Icon24>
)

// The GitHub mark, as published by GitHub.
export const GitHubIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
)

export const SaveIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15" />
  </svg>
)

export const AddFilesIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M4.5 15v4.5h15V15" />
  </svg>
)
