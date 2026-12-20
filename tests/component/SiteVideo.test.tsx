import { beforeEach, describe, expect, it } from 'vitest';
import { LocalBackend, resetDemoData } from '../../src/lib/localBackend';
import { youtubeEmbedUrl, youtubeId } from '../../src/lib/youtube';

const PASSWORD = 'palavra-passe-forte';
const STORAGE_KEY = 'tiktokcashpay.demo.v1';

function promoteToAdmin(userId: string) {
  const db = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  db.roles[userId] = ['admin'];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

describe('Vídeo do YouTube', () => {
  const backend = new LocalBackend();

  beforeEach(() => {
    resetDemoData();
  });

  it('extrai o identificador dos formatos de link mais usados', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ?si=abc')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/watch/?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('Veja: https://youtu.be/dQw4w9WgXcQ.')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://example.com/video')).toBeNull();
    expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ', true)).toContain('autoplay=1');
    expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ', true)).toContain('mute=1');
  });

  it('permite ao administrador gerir o vídeo e esconde os inativos', async () => {
    const admin = await backend.signUp('Admin Vídeo', 'admin.video@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.signOut();
    await backend.signIn('admin.video@example.com', PASSWORD);

    const created = await backend.saveSiteVideo({
      youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
      title: 'Vídeo de teste',
      subtitle: 'Descrição',
      sort_order: 1,
      is_active: true,
      autoplay: true,
    });
    expect((await backend.listSiteVideos()).some((row) => row.id === created.id)).toBe(true);

    await backend.saveSiteVideo({ ...created, is_active: false });
    expect((await backend.listSiteVideos()).some((row) => row.id === created.id)).toBe(false);

    await backend.deleteSiteVideo(created.id);
    expect((await backend.adminSiteVideos()).some((row) => row.id === created.id)).toBe(false);
  });

  it('aceita ficheiros MP4 e normaliza links do YouTube', async () => {
    const admin = await backend.signUp('Admin Vídeo 2', 'admin.video2@example.com', PASSWORD, 'Reino Unido');
    promoteToAdmin(admin.id);
    await backend.signOut();
    await backend.signIn('admin.video2@example.com', PASSWORD);

    const file = await backend.saveSiteVideo({
      youtube_url: 'https://cdn.exemplo.ao/video/campanha.mp4',
      title: 'Vídeo MP4',
      subtitle: '',
      sort_order: 2,
      is_active: true,
      autoplay: true,
    });
    expect(file.youtube_url).toBe('https://cdn.exemplo.ao/video/campanha.mp4');

    const youtube = await backend.saveSiteVideo({
      youtube_url: 'Veja: https://youtu.be/dQw4w9WgXcQ.',
      title: 'Vídeo YouTube',
      subtitle: '',
      sort_order: 3,
      is_active: true,
      autoplay: true,
    });
    expect(youtube.youtube_url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });
});
