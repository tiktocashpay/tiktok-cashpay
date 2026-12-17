-- 055: links canónicos do TikTok aceites; links curtos e hosts falsos rejeitados.

begin;

do $$
begin
  assert public.is_supported_video_url('https://www.tiktok.com/@marca/video/7312345678901234567');
  assert public.is_supported_video_url('https://m.tiktok.com/@marca/video/7312345678901234567?lang=pt');
  assert public.is_supported_video_url('https://www.tiktok.com/embed/v2/7312345678901234567');
  assert not public.is_supported_video_url('https://vm.tiktok.com/ZMabc123/');
  assert not public.is_supported_video_url('https://tiktok.com.evil.com/@marca/video/7312345678901234567');
  assert not public.is_supported_video_url('https://www.tiktok.com/@marca');
end;
$$;

create temp table qa_tiktok_video (video_url text) on commit drop;
create trigger qa_tiktok_video_validate
  before insert on qa_tiktok_video
  for each row execute function public.validate_supported_video_url();

insert into qa_tiktok_video values ('https://www.tiktok.com/@marca/video/7312345678901234567');

do $$
begin
  begin
    insert into qa_tiktok_video values ('https://vm.tiktok.com/ZMabc123/');
    raise exception 'Link curto do TikTok foi aceite';
  exception when others then
    assert position('não suportado' in sqlerrm) > 0;
  end;
end;
$$;

select 'TikTok CashPay 055 TIKTOK: OK' as result;

rollback;
