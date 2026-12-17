-- Wordmark AIRTM (vetorial, fundo transparente) usado nos cartões de parceiros.
update public.company_partners
set logo_url = '/media/airtm-logo.svg'
where lower(trim(name)) = 'airtm';
