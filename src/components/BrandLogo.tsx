export function BrandLogo({
  variant = 'dark',
  compact = false,
}: {
  variant?: 'dark' | 'light';
  compact?: boolean;
}) {
  const strokePrimary = variant === 'light' ? '#FFFFFF' : '#12265E';
  const accentStroke = variant === 'light' ? '#FBBF24' : '#38BDF8';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={`car-grad-${variant}`} x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={variant === 'light' ? '#1D4ED8' : '#12265E'} />
            <stop offset="100%" stopColor={variant === 'light' ? '#059669' : '#1D4ED8'} />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="32"
          height="32"
          rx="9"
          fill={`url(#car-grad-${variant})`}
        />
        <path
          d="M18 7L27 11.5V19C27 24 23.1 27.6 18 29.5C12.9 27.6 9 24 9 19V11.5L18 7Z"
          stroke={accentStroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M14.2 18.4L17 21.2L22.4 15.2"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="font-display text-lg font-bold tracking-tight"
        style={{ color: strokePrimary }}
      >
        {compact ? 'C.A.R.' : 'C.A.R.'}
      </span>
    </span>
  );
}
