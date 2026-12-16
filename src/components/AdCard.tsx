import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import type { Ad } from '../types';
import { formatMoney } from '../lib/format';
import { VideoThumbnail } from './VideoEmbed';

export function AdCard({ ad }: { ad: Ad }) {
  return (
    <Link
      to={`/anuncio/${ad.id}`}
      className="card group overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-card"
    >
      <div className="relative aspect-video overflow-hidden bg-navy-900">
        <div className="h-full w-full transition duration-500 group-hover:scale-[1.03]">
          <VideoThumbnail url={ad.video_url} alt={ad.title} />
        </div>
        <span className="absolute left-2 top-2 rounded bg-navy-950/80 px-2 py-0.5 text-[11px] font-medium text-white">
          {ad.category}
        </span>
      </div>
      <div className="p-4">
        <p className="line-clamp-1 font-semibold text-navy-900 group-hover:text-navy-700">{ad.title}</p>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-600">{ad.description}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
            <Store className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{ad.external_company_name ?? ad.store_name}</span>
          </span>
          <span className="shrink-0 text-sm font-bold text-navy-900">
            {ad.is_external ? 'Publicidade' : formatMoney(ad.price, ad.currency)}
          </span>
        </div>
      </div>
    </Link>
  );
}
