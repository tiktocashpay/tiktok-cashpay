-- 054: validação de links de vídeo e rejeição de URLs não suportadas.

begin;

do $$
begin
  assert public.is_supported_video_url('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://youtu.be/aqz-KE-bpKQ');
  assert not public.is_supported_video_url('https://vimeo.com/123456789');
  assert public.is_supported_video_url('https://cdn.example.com/video.mp4?token=abc');
  assert not public.is_supported_video_url('https://exemplo.com/pagina');
  assert not public.is_supported_video_url('javascript:alert(1)');
  assert not public.is_supported_video_url('https://youtube.com.evil.com/watch?v=aqz-KE-bpKQ');
end;
$$;

create temp table qa_video (video_url text) on commit drop;
create trigger qa_video_validate
  before insert on qa_video
  for each row execute function public.validate_supported_video_url();

insert into qa_video values ('https://youtu.be/aqz-KE-bpKQ');

do $$
begin
  begin
    insert into qa_video values ('https://exemplo.com/pagina');
    raise exception 'URL inválida foi aceite';
  exception when others then
    assert position('não suportado' in sqlerrm) > 0;
  end;
end;
$$;

select 'TikTok CashPay 054 VIDEO: OK' as result;

rollback;
