/**
 * Subtle, semi-transparent civic-service vector illustrations depicting
 * municipal workers, hydrant safety, pipeline repair, streetlights,
 * drainage maintenance, and road resurfacing. Used as quiet canvas texture.
 */
export function CivicWatermarks({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    >
      {/* Top-right: Streetlight & Solar Grid line art */}
      <svg
        className="absolute -right-6 top-8 w-56 h-56 text-[#12265E]/[0.04]"
        viewBox="0 0 200 200"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      >
        <path d="M100 185V52C100 38 112 28 126 28H156" strokeLinecap="round" />
        <ellipse cx="156" cy="34" rx="14" ry="5" />
        <path d="M144 45L140 58M156 46V62M168 45L172 58" strokeLinecap="round" />
        <path d="M68 185H132" strokeLinecap="round" />
        <rect x="88" y="138" width="24" height="34" rx="3" />
        <path d="M52 28L76 28L82 42H46L52 28Z" />
        <path d="M64 42V55L100 72" strokeLinecap="round" />
      </svg>

      {/* Bottom-left: Water Pipeline & Valve repair silhouette */}
      <svg
        className="absolute -left-8 bottom-8 w-64 h-64 text-[#1D4ED8]/[0.05]"
        viewBox="0 0 220 220"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      >
        <rect x="16" y="128" width="188" height="26" rx="4" />
        <rect x="86" y="116" width="48" height="50" rx="4" />
        <path d="M110 116V84" strokeLinecap="round" />
        <circle cx="110" cy="74" r="18" />
        <path d="M92 74H128M110 56V92" strokeLinecap="round" />
        <path d="M46 128V154M174 128V154" />
        <path d="M158 100C158 92 166 80 166 80C166 80 174 92 174 100C174 105 170.5 109 166 109C161.5 109 158 105 158 100Z" />
      </svg>

      {/* Center-right subtle: Fire hydrant & extinguisher motif */}
      <svg
        className="absolute right-12 bottom-16 w-44 h-44 text-[#12265E]/[0.035]"
        viewBox="0 0 160 160"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      >
        <rect x="58" y="64" width="44" height="68" rx="6" />
        <path d="M52 64H108C108 48 96 36 80 36C64 36 52 48 52 64Z" />
        <rect x="42" y="84" width="16" height="18" rx="3" />
        <rect x="102" y="84" width="16" height="18" rx="3" />
        <circle cx="80" cy="94" r="10" />
        <rect x="48" y="132" width="64" height="12" rx="3" />
        <path d="M80 26V36M72 26H88" strokeLinecap="round" />
      </svg>

      {/* Top-left subtle: Road cone & paving roller motif */}
      <svg
        className="absolute left-12 top-24 w-48 h-48 text-[#12265E]/[0.035]"
        viewBox="0 0 180 180"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      >
        <path d="M36 140L58 64H74L96 140H36Z" strokeLinejoin="round" />
        <path d="M48 102H84M43 120H89" />
        <path d="M22 140H158" strokeLinecap="round" />
        <circle cx="126" cy="118" r="22" />
        <circle cx="126" cy="118" r="8" />
        <path d="M126 96V76H152L160 98" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
