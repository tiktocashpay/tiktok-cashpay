-- 133: remove a leitura direta de todos os perfis por qualquer staff.
-- As funções administrativas continuam a aceder aos dados de que precisam
-- através de RPCs security definer com verificações próprias. O próprio
-- utilizador mantém a leitura do seu perfil.

drop policy if exists profiles_select_staff on public.profiles;

comment on policy profiles_select_own on public.profiles is
  'Cada utilizador lê apenas o próprio perfil; o staff usa RPCs específicas.';

notify pgrst, 'reload schema';
