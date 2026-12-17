import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
  });

  it('usa o elemento video para ficheiros diretos', () => {
    render(<VideoEmbed url="https://cdn.exemplo.ao/campanha.mp4" title="Campanha direta" />);
    const video = screen.getByLabelText('Campanha direta');
    expect(video.tagName).toBe('VIDEO');
  });

  it('incorpora TikTok oficial só depois do clique', () => {
    render(<VideoEmbed url="https://www.tiktok.com/@marca/video/7312345678901234567" title="Campanha TikTok" />);
    expect(screen.queryByTitle('Campanha TikTok')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reproduzir Campanha TikTok' }));
    const frame = screen.getByTitle('Campanha TikTok');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', expect.stringContaining('tiktok.com/embed/v2/7312345678901234567'));
  });
});
