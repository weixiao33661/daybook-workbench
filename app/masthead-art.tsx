"use client";

export default function MastheadArt() {
  return (
    <svg
      className="masthead-art"
      viewBox="0 0 920 220"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="xj-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-far)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--art-far)" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="xj-mtn-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-mid)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--art-mid)" stopOpacity="0.07" />
        </linearGradient>
        <linearGradient id="xj-mtn-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-near)" stopOpacity="0.52" />
          <stop offset="100%" stopColor="var(--art-near)" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="xj-water" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--art-far)" stopOpacity="0" />
          <stop offset="42%" stopColor="var(--art-far)" stopOpacity="0.13" />
          <stop offset="100%" stopColor="var(--art-mid)" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Warm vermilion dawn sun */}
      <circle cx="742" cy="46" r="22" fill="var(--seal)" fillOpacity="0.62" />
      <circle cx="742" cy="46" r="38" fill="var(--seal)" fillOpacity="0.1" />

      {/* Far misty ridge */}
      <path
        d="M420 176 Q490 120 555 138 T678 96 T788 76 T888 48 L920 62 L920 220 L420 220 Z"
        fill="url(#xj-mtn-far)"
      />

      {/* Mid pine hills */}
      <path
        d="M480 182 Q555 134 626 144 T748 106 T866 82 L920 98 L920 220 L480 220 Z"
        fill="url(#xj-mtn-mid)"
      />

      {/* Near ink silhouette */}
      <path
        d="M560 186 Q640 156 706 164 T838 128 T920 116 L920 220 L560 220 Z"
        fill="url(#xj-mtn-near)"
      />

      {/* Calm lake surface & shimmer lines */}
      <rect x="400" y="176" width="520" height="44" fill="url(#xj-water)" />
      <g stroke="var(--art-near)" strokeOpacity="0.14" strokeWidth="1.2" strokeLinecap="round">
        <line x1="628" y1="188" x2="706" y2="188" />
        <line x1="726" y1="196" x2="806" y2="196" />
        <line x1="664" y1="205" x2="748" y2="205" />
      </g>
    </svg>
  );
}
