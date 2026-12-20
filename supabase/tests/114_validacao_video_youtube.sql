begin;

do $$
begin
  assert public.is_supported_video_url('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://www.youtube.com/watch/?v=aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://music.youtube.com/watch?v=aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://www.youtube.com/v/aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://youtu.be/aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://www.tiktok.com/@marca/video/7312345678901234567');
  assert public.is_supported_video_url('https://cdn.example.com/video.mp4?token=abc');
  assert not public.is_supported_video_url('https://vimeo.com/123456789');
  assert not public.is_supported_video_url('https://youtube.com.evil.com/watch?v=aqz-KE-bpKQ');
end $$;

rollback;
