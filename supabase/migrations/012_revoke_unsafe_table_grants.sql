-- TRUNCATE, TRIGGER e REFERENCES não são filtrados por RLS e não são
-- necessários aos clientes. Removê-los evita que a chave anon apague tabelas.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

alter default privileges in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;
