import { publicAsset } from './assets';

const LOCAL_VARIANTS: Record<string, number[]> = {
  '/media/hero-market.jpg': [480, 768, 1000],
  '/media/carousel-storefront.jpg': [480, 768, 900],
  '/media/carousel-payment.jpg': [480, 768, 900],
  '/media/carousel-retail.jpg': [480, 768, 900],
};

export function responsiveImage(src: string, sizes: string) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const localSrc = base && src.startsWith(`${base}/`) ? src.slice(base.length) : src;
  const widths = LOCAL_VARIANTS[localSrc];
  if (!widths) return { src: publicAsset(src) };
  const stem = localSrc.slice(0, localSrc.lastIndexOf('.'));
  return {
    src: publicAsset(src),
    srcSet: widths.map((width) => `${publicAsset(`${stem}-${width}.webp`)} ${width}w`).join(', '),
    sizes,
  };
}
