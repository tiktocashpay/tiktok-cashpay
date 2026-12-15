import { Link } from 'react-router-dom';

export function Brand({ light = false, to = '/' }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2" aria-label="PUBLYX — início">
      <span className="relative flex h-8 w-8 items-center justify-center rounded-md bg-navy-900">
        <span className="absolute left-[7px] top-[7px] h-[14px] w-[5px] rounded-sm bg-lime-500" />
        <span className="absolute right-[7px] top-[7px] h-[5px] w-[9px] rounded-sm bg-white" />
        <span className="absolute bottom-[7px] right-[7px] h-[5px] w-[9px] rounded-sm bg-white/60" />
      </span>
      <span className={`text-lg font-extrabold tracking-[0.18em] ${light ? 'text-white' : 'text-navy-900'}`}>
        PUBLYX
      </span>
    </Link>
  );
}
