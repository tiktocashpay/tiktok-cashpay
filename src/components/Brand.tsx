import { useId } from 'react';
import { Link } from 'react-router-dom';

export function Brand({ light = false, to = '/' }: { light?: boolean; to?: string }) {
  const gradientId = `brand-lime-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const foreground = light ? '#ffffff' : '#071528';
  const cutout = light ? '#071528' : '#ffffff';

  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="PUBLYX — início">
      <svg
        viewBox="0 0 48 44"
        className="h-9 w-9 shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.18)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="14" y1="15" x2="34" y2="29" gradientUnits="userSpaceOnUse">
            <stop stopColor="#c6f24e" />
            <stop offset="1" stopColor="#22c55e" />
          </linearGradient>
        </defs>
        <path
          d="M8 41V14C8 7.4 13.4 3 20.3 3h7.5C36.1 3 42 8.7 42 16.2c0 7.5-5.9 13.2-14.2 13.2h-7.1V41H8Z"
          fill={foreground}
        />
        <path
          d="M20.7 11.7h6.8c4.3 0 7.4 1.8 7.4 4.1s-3.1 4.1-7.4 4.1h-6.8v-8.2Z"
          fill={cutout}
        />
        <path d="M14.5 15.3 33 22l-18.5 6.7V15.3Z" fill={`url(#${gradientId})`} />
      </svg>
      <span className={`font-display text-[1.35rem] font-medium leading-none tracking-[0.16em] ${light ? 'text-white' : 'text-navy-950'}`}>
        PUBLY<span className="bg-gradient-to-br from-lime-400 to-emerald-500 bg-clip-text text-transparent">X</span>
      </span>
    </Link>
  );
}
