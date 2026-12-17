import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RouteEffects } from '../../src/components/RouteEffects';

describe('RouteEffects', () => {
  it('atualiza título, descrição e canónico por rota', () => {
    const scrollTo = window.scrollTo;
    window.scrollTo = () => undefined;
    render(
      <MemoryRouter initialEntries={['/tabelas']}>
        <RouteEffects />
      </MemoryRouter>,
    );

    expect(document.title).toBe('Anúncios à venda, valores e prazos · TikTok CashPay');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toContain('Tabelas públicas');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://tiktok-cashpay.vercel.app/tabelas',
    );
    window.scrollTo = scrollTo;
  });
});
