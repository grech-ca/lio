export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/)
  const initials = parts
    .filter((_, index) => index === 0 || index === parts.length - 1)
    .map(part => Array.from(part.toUpperCase())[0])
    .join('')

  return (
    <svg role="img" aria-label={name || 'Account'} width={size} height={size} viewBox="0 0 44 44">
      <circle cx="22" cy="22" r="22" className="fill-ink" />
      <text x="22" y="22" textAnchor="middle" dominantBaseline="central"
        fontSize="16" className="fill-white font-semibold">
        {initials || '?'}
      </text>
    </svg>
  )
}
