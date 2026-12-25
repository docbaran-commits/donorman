/** Line icons on one 24-unit grid, so they all carry the same weight. */

const line = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const

type IconProps = { className?: string }

export function ShareIcon({ className }: IconProps) {
  return (
    <svg {...line} className={className}>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  )
}

export function HelpIcon({ className }: IconProps) {
  return (
    <svg {...line} className={className}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.3-2.7 4" />
      <path d="M12 17.4v.01" />
    </svg>
  )
}

export function CautionIcon({ className }: IconProps) {
  return (
    <svg {...line} strokeWidth={2.4} className={className}>
      <path d="M12 3.5 2.5 20h19z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.2v.01" />
    </svg>
  )
}

export function MicIcon({ className }: IconProps) {
  return (
    <svg {...line} className={className}>
      <rect x="8.75" y="2.5" width="6.5" height="11.5" rx="3.25" />
      <path d="M5 11.5a7 7 0 0 0 14 0" />
      <path d="M12 18.5v3" />
    </svg>
  )
}

export function SpeakerIcon({ className, muted }: IconProps & { muted?: boolean }) {
  return (
    <svg {...line} className={className}>
      <path d="M4 9.5v5h3.5l5 4.5V5l-5 4.5z" />
      {muted ? (
        <path d="m16.5 9.5 5 5m0-5-5 5" />
      ) : (
        <>
          <path d="M16 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18.7 6.3a8 8 0 0 1 0 11.4" />
        </>
      )}
    </svg>
  )
}

/** DonorMan is talking. */
export function WaveIcon({ className }: IconProps) {
  return (
    <svg {...line} strokeWidth={2.4} className={className}>
      <path d="M3 10.5v3M7.5 7v10M12 3.5v17M16.5 7v10M21 10.5v3" />
    </svg>
  )
}

export function KeypadIcon({ className }: IconProps) {
  return (
    <svg {...line} className={className}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M6.5 9.5v.01M10.2 9.5v.01M13.8 9.5v.01M17.5 9.5v.01M6.5 12.5v.01M17.5 12.5v.01M10.2 12.5v.01M13.8 12.5v.01M8.5 15.7h7" />
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <svg {...line} strokeWidth={2.6} className={className}>
      <path d="m4.5 12.8 5 5L19.5 7" />
    </svg>
  )
}
