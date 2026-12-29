import type { ReactNode } from 'react';

function Drawing({ children, size = 44 }: { children: ReactNode; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" stroke="#292722" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">{children}</svg>;
}

export const cards = [
  { name: 'Solve math', color: 'blue', art: <Drawing>
    <g transform="rotate(-10 24 24)">
      <rect x="8" y="5" width="31" height="39" rx="5.5" fill="#679ce4"/>
      <rect x="8" y="3" width="30" height="38" rx="5" fill="#8ebeff"/>
      <rect x="13" y="8" width="20" height="9" rx="1.8" fill="#f4fbff"/>
      <path d="M26 12h3m-14 12h5m-2.5-2.5v5M26 24h5m-16 7 4 4m0-4-4 4m11-3.5h5m-5 3h5"/>
    </g>
    <path d="m41 4 1-2m1 6 3-.5" strokeWidth="1.8"/>
  </Drawing> },
  { name: 'Explain a topic', color: 'peach', art: <Drawing>
    <g transform="rotate(9 24 24)">
      <path d="M18 34c0-7-7-8-7-16C11 1 37 0 37 18c0 8-7 10-7 16Z" fill="#ffda56"/>
      <path d="M17.5 33h13v6c-2 6-10 6-13 0Z" fill="#fcf9ec"/>
      <path d="M22 32v-8l-4-5 6 2.5 6-3-4 6V32m-8 5h12m-10 4h8" strokeWidth="1.8"/>
      <path d="M15.5 17q.5-4 4.5-5" stroke="white" strokeWidth="3"/>
      <path d="m9 6-3-3m-1 16H1m8 10-3 3M39 6l3-3m1 15h4m-8 10 3 3"/>
    </g>
  </Drawing> },
  { name: 'Check writing', color: 'green', art: <Drawing>
    <path d="M6 40 9 27 33 3q3-3 9 3t2 9L20 38Z" fill="#ffda64"/>
    <path d="m27 9 6-6q3-3 9 3t2 9l-5 5Z" fill="#ff8c81"/>
    <path d="m25 12 4-4 11 11-4 4Z" fill="#fffef7"/>
    <path d="m9 27 6 1 5 10L6 40Z" fill="#ffe3c8"/>
    <path d="m7 34 5 5-6 1Z" fill="#272722"/>
    <path d="m15 28 14-13M22 43q4-4 9-2t11-2"/>
  </Drawing> },
  { name: 'Quiz me', color: 'purple', art: <Drawing>
    <path d="M7 7h24a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4Z" fill="#f8f4ff" transform="rotate(-12 19 24)"/>
    <g transform="rotate(10 27 24)">
      <rect x="12" y="6" width="30" height="36" rx="4.5" fill="#c9b5fb"/>
      <path d="M21 19c0-7 12-7 12 0 0 5-6 4-6 8" strokeWidth="3.4"/>
      <circle cx="27" cy="33" r="2" stroke="none" fill="#282623"/>
    </g>
  </Drawing> },
];

export function Flame({ size = 22 }) {
  return <Drawing size={size}>
    <path d="M22 2c5 11-9 14-8 24-4-2-5-6-5-9C-3 35 13 46 24 46c17 0 26-16 14-32q0 6-4 7C35 11 29 6 22 2Z" fill="#ff8549" strokeWidth="2.6"/>
    <path d="M24 24c0 7-8 7-8 13 0 10 17 10 17 0 0-5-4-9-9-13Z" fill="#ffdf61" stroke="none"/>
  </Drawing>;
}

export function ClockArt() {
  return <Drawing size={39}>
    <g transform="rotate(-9 24 24)">
      <path d="M14 38 9 44m24-6 5 6" strokeWidth="3.4"/>
      <path d="M13 4C5 1-1 10 5 15Zm21 0c9-4 15 5 10 11Z" fill="#ff9680"/>
      <circle cx="24" cy="24" r="18.5" fill="#ff9579"/>
      <circle cx="24" cy="24" r="14" fill="#fffdf4"/>
      <path d="M24 16v9l6 3" strokeWidth="2.7"/>
    </g>
  </Drawing>;
}

export function Face({ color = '#c7b6fa', size = 40 }: { color?: string; size?: number }) {
  return <Drawing size={size}>
    <circle cx="24" cy="24" r="22.5" fill={color} strokeWidth="1.7"/>
    <g transform="rotate(9 24 24)">
      <path d="M17 19v4m14-4v4" strokeWidth="3.5"/>
      <path d="M17 29c2 6 12 6 14 0" strokeWidth="2.5"/>
    </g>
  </Drawing>;
}
