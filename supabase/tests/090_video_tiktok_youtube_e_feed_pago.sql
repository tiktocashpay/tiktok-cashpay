-- 090: apenas TikTok/YouTube (e ficheiros diretos) e feed com inventário pago.

begin;

do $$
begin
  assert public.is_supported_video_url('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://youtu.be/aqz-KE-bpKQ');
  assert public.is_supported_video_url('https://www.tiktok.com/@marca/video/7312345678901234567');
  assert public.is_supported_video_url('https://cdn.example.com/video.mp4?token=abc');
  assert not public.is_supported_video_url('https://vimeo.com/123456789');
  assert not public.is_supported_video_url('https://player.vimeo.com/video/123456789');
  assert not public.is_supported_video_url('https://exemplo.com/pagina');
  assert not public.is_supported_video_url('https://tiktok.com.evil.com/@marca/video/7312345678901234567');
  assert position(
    'pkg.id is not null or a.is_external or s.is_house'
    in pg_get_functiondef('public.next_ad(text)'::regprocedure)
  ) > 0;
end;
$$;

create temp table qa_090_video (video_url text) on commit drop;
create trigger qa_090_video_validate
  before insert on qa_090_video
  for each row execute function public.validate_supported_video_url();

insert into qa_090_video values ('https://www.tiktok.com/@marca/video/7312345678901234567');

do $$
begin
  begin
    insert into qa_090_video values ('https://vimeo.com/123456789');
    raise exception 'Vimeo foi aceite depois da política 090';
  exception when others then
    assert position('não suportado' in sqlerrm) > 0;
  end;
end;
$$;

select 'TikTok CashPay 090 VIDEO/FEED: OK' as result;

rollback;
