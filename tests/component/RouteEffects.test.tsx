import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { RouteEffects } from '../../src/components/RouteEffects';
import { publicUrl } from '../../src/lib/config';

describe('RouteEffects', () => {
  beforeEach(() => {
    document.head.querySelector('link[rel="canonical"]')?.remove();
  });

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
      `${publicUrl}/tabelas/`,
    );
    window.scrollTo = scrollTo;
  });

  it('marca rotas privadas como noindex', () => {
    const scrollTo = window.scrollTo;
    window.scrollTo = () => undefined;
    render(
      <MemoryRouter initialEntries={['/entrar']}>
        <RouteEffects />
      </MemoryRouter>,
    );

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,follow',
    );
    window.scrollTo = scrollTo;
  });

  it('dá metadados próprios à compra de pacotes', () => {
    const scrollTo = window.scrollTo;
    window.scrollTo = () => undefined;
    render(
      <MemoryRouter initialEntries={['/pacotes/loja-demo/pacote-1']}>
        <RouteEffects />
      </MemoryRouter>,
    );

    expect(document.title).toBe('Comprar pacote · TikTok CashPay');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,follow',
    );
    window.scrollTo = scrollTo;
  });

  it('marca endereços desconhecidos como 404 e remove o canónico', () => {
    const scrollTo = window.scrollTo;
    window.scrollTo = () => undefined;
    render(
      <MemoryRouter initialEntries={['/rota-inexistente']}>
        <RouteEffects />
      </MemoryRouter>,
    );

    expect(document.title).toBe('Página não encontrada · TikTok CashPay');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,follow',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    window.scrollTo = scrollTo;
  });
});
