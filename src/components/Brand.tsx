import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';

export function Brand({
  light = false,
  to = '/',
  accent = 'tiktok',
}: {
  light?: boolean;
  to?: string;
  accent?: 'lime' | 'tiktok';
}) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="TikTok CashPay — início">
      <BrandMark className="h-10 w-10 shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.18)]" />
      <span className={`font-sans text-[1.15rem] font-extrabold leading-none tracking-tight ${light ? 'text-white' : 'text-navy-950'}`}>
        TikTok{' '}
        <span
          className={
            accent === 'tiktok'
              ? 'bg-gradient-to-r from-[#25f4ee] via-white to-[#fe2c55] bg-clip-text text-transparent'
              : 'bg-gradient-to-br from-[#25f4ee] via-white to-[#fe2c55] bg-clip-text text-transparent'
          }
        >
          CashPay
        </span>
      </span>
    </Link>
  );
}
