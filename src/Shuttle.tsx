// Repeated feather vanes around a tapered skirt, viewed slightly from below.
export function Shuttle() {
  return (
    <svg aria-hidden className="art" viewBox="0 0 400 300">
      <defs>
        <linearGradient id="cork" x2="1" y2="0">
          <stop stopColor="#65665d" />
          <stop offset=".28" stopColor="#c7c8bb" />
          <stop offset=".73" stopColor="#fffff7" />
          <stop offset="1" stopColor="#dddcd3" />
        </linearGradient>
        <linearGradient id="vane" x2=".9" y2=".35">
          <stop stopColor="#657320" />
          <stop offset=".45" stopColor="#c4eb34" />
          <stop offset=".54" stopColor="#edff8a" />
          <stop offset="1" stopColor="#aeca22" />
        </linearGradient>
        <pattern id="barbs" width="48" height="4" patternUnits="userSpaceOnUse">
          <path
            d="M0 -6L24 2L48 -6"
            stroke="#526610"
            fill="none"
            opacity=".44"
          />
        </pattern>
        <filter id="grain">
          <feTurbulence
            baseFrequency=".59"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <g id="feather">
          <path
            id="blade"
            d="M0 0 Q-22 -12 -24 -55 L-22 -119 Q-18 -152 2 -162 Q26 -151 24 -117 L22 -52 Q21 -15 0 0"
            fill="url(#vane)"
            stroke="#879b26"
          />
          <use
            href="#blade"
            fill="url(#barbs)"
            style={{ fill: "url(#barbs)" }}
          />
          <path
            d="M-2 78L-1 -110L1 -153L3 78Z"
            fill="#e4ff64"
            stroke="#778c19"
            strokeWidth=".7"
          />
        </g>
      </defs>
      <g transform="translate(115,212) rotate(54) scale(.91)">
        {Array.from({ length: 16 }, (_, i) => Math.cos((i * Math.PI) / 8))
          .sort((a, b) => Math.abs(b) - Math.abs(a))
          .map((v, i) => (
            <g
              key={i}
              transform={`translate(${v * 58} ${-85 + (i % 2) * 8}) rotate(${v * 19}) scale(${0.52 + 0.48 * Math.sqrt(1 - v * v)} 1)`}
            >
              <use href="#feather" />
            </g>
          ))}
        {[38, 52].map((y) => (
          <path
            key={y}
            d={`M${-29 - y * 0.34} -${y} q${29 + y * 0.34} 9 ${58 + y * 0.68} 0`}
            stroke="#dbff4a"
            strokeWidth="4"
            fill="none"
          />
        ))}
        <path
          d="M-35 -21 Q0 -15 35 -21L34 10A34 34 0 0 1 -34 10Z"
          fill="url(#cork)"
        />
        <path d="M-35 -16 Q0 -10 35 -16V-5Q0 1 -35 -5Z" fill="#202220" />
        <path d="M-35 -15 Q0 -9 35 -15" fill="none" stroke="#606158" />
      </g>
      <rect
        width="100%"
        height="100%"
        filter="url(#grain)"
        opacity=".12"
        style={{ mixBlendMode: "overlay" }}
      />
    </svg>
  );
}
