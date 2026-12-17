-- Reposiciona a mensagem principal no participante, não apenas na loja.
update public.site_media
set title = 'Publicidade que faz o participante crescer.',
    subtitle = 'Participantes, lojas e empresas, com regras claras e distribuição auditada.'
where slot = 'hero'
  and title = 'Publicidade que faz a loja crescer.';
