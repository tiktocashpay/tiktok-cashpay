-- 122: alinha o nome do pacote ativo com o seed local e a marca.
update public.ad_packages
set name = 'Starter'
where code = 'starter' and name = 'Tik Tok 1';

notify pgrst, 'reload schema';
