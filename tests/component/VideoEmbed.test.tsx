import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoEmbed } from '../../src/components/VideoEmbed';

describe('VideoEmbed', () => {
  it('sinaliza links não reproduzíveis', () => {
    render(<VideoEmbed url="https://exemplo.com/pagina" title="Campanha" />);
    expect(screen.getByText('Vídeo não reproduzível')).toBeInTheDocument();
  });

  it('incorpora YouTube num iframe só depois do clique', () => {
    render(<VideoEmbed url="https://www.youtube.com/watch?v=aqz-KE-bpKQ" title="Campanha" />);
    expect(screen.queryByTitle('Campanha')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir Campanha' }));
    const frame = screen.getByTitle('Campanha');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/aqz-KE-bpKQ'));
    expect(frame).toHaveAttribute('src', expect.stringContaining('enablejsapi=1'));
  });

  it('ativa e desativa o som sem recarregar o iframe do YouTube', () => {
    const { rerender } = render(
      <VideoEmbed url="https://www.youtube.com/watch?v=aqz-KE-bpKQ" title="Campanha" muted />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir Campanha' }));
    const frame = screen.getByTitle('Campanha') as HTMLIFrameElement;
    const postMessage = vi.spyOn(frame.contentWindow!, 'postMessage');

    rerender(<VideoEmbed url="https://www.youtube.com/watch?v=aqz-KE-bpKQ" title="Campanha" muted={false} />);

    expect(screen.getByTitle('Campanha')).toBe(frame);
    expect(postMessage).toHaveBeenCalledWith(expect.stringContaining('"func":"unMute"'), '*');
  });

  it('aplica o som diretamente ao elemento video', () => {
    const { rerender } = render(
      <VideoEmbed url="https://cdn.exemplo.ao/campanha.mp4" title="Campanha direta" muted />,
    );
    const video = screen.getByLabelText('Campanha direta') as HTMLVideoElement;
    expect(video.muted).toBe(true);

    rerender(<VideoEmbed url="https://cdn.exemplo.ao/campanha.mp4" title="Campanha direta" muted={false} />);
    expect(video.muted).toBe(false);
  });

  it('usa o elemento video para ficheiros diretos', () => {
    render(<VideoEmbed url="https://cdn.exemplo.ao/campanha.mp4" title="Campanha direta" />);
    const video = screen.getByLabelText('Campanha direta');
    expect(video.tagName).toBe('VIDEO');
  });

  it('reproduz MP4 automaticamente, sem som e em loop', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    render(<VideoEmbed url="https://cdn.exemplo.ao/campanha.mp4" title="Campanha direta" autoPlay muted loop />);
    const video = screen.getByLabelText('Campanha direta') as HTMLVideoElement;
    expect(video).toHaveAttribute('autoplay');
    expect(video).toHaveAttribute('loop');
    expect(video.muted).toBe(true);
    play.mockRestore();
  });

  it('incorpora TikTok oficial só depois do clique', () => {
    render(<VideoEmbed url="https://www.tiktok.com/@marca/video/7312345678901234567" title="Campanha TikTok" />);
    expect(screen.queryByTitle('Campanha TikTok')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir Campanha TikTok' }));
    const frame = screen.getByTitle('Campanha TikTok');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', expect.stringContaining('tiktok.com/player/v1/7312345678901234567'));
  });

  it('esconde controlos e bloqueia cliques no TikTok dentro do feed', () => {
    render(
      <VideoEmbed
        url="https://www.tiktok.com/@marca/video/7312345678901234567"
        title="Campanha TikTok"
        autoPlay
        muted
        controls={false}
      />,
    );
    const frame = screen.getByTitle('Campanha TikTok');
    const src = frame.getAttribute('src') ?? '';
    expect(src).toContain('autoplay=1');
    expect(src).toContain('muted=1');
    expect(src).toContain('controls=0');
    expect(src).toContain('play_button=0');
    expect(src).toContain('progress_bar=0');
    expect(src).toContain('rel=0');
    expect(frame.className).toContain('pointer-events-none');
    expect(frame).toHaveAttribute('tabindex', '-1');
    expect(frame).not.toHaveAttribute('allowfullscreen');
  });

  it('pré-carrega o próximo TikTok sem mostrar o ecrã de carregamento', () => {
    render(
      <VideoEmbed
        url="https://www.tiktok.com/@marca/video/7312345678901234567"
        title="Próximo TikTok"
        autoPlay
        preload
        active={false}
        muted
        controls={false}
      />,
    );
    const frame = screen.getByTitle('Próximo TikTok');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', expect.stringContaining('autoplay=1'));
    expect(screen.queryByText('A carregar do banco de anúncios…')).toBeNull();
  });
});
