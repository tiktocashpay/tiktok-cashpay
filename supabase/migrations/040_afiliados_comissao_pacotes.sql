-- Afiliados: 5% sobre pacotes confirmados, não sobre levantamentos.

alter table public.affiliate_commissions
  add column if not exists purchase_id uuid unique references public.package_purchases (id) on delete restrict;

alter table public.affiliate_commissions
  alter column withdrawal_id drop not null;

drop trigger if exists affiliate_commission_on_withdrawal on public.user_withdrawals;

create or replace function public.affiliate_commission_on_package_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affiliate uuid;
  v_amount numeric;
  v_amount_usd numeric;
begin
  if new.status = 'confirmed'
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    select r.affiliate_id into v_affiliate
    from public.affiliate_referrals r
    where r.referred_id = new.buyer_id and r.status = 'active'
    limit 1;

    if v_affiliate is not null
       and not exists (select 1 from public.affiliate_commissions c where c.purchase_id = new.id) then
      v_amount := round(new.amount * 0.05, 2);
      v_amount_usd := round(public._amount_to_usd(v_amount, new.currency), 2);
      if v_amount > 0 then
        insert into public.affiliate_commissions
          (affiliate_id, referred_id, purchase_id, amount, currency, amount_usd, status)
        values
          (v_affiliate, new.buyer_id, new.id, v_amount, new.currency, v_amount_usd, 'approved');

        insert into public.user_earnings
          (user_id, amount, currency, status, source_type, source_id, description, approved_at)
        values
          (v_affiliate, v_amount, new.currency, 'approved', 'affiliate_commission', new.id,
           'Comissão de afiliado sobre pacote', now());
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists affiliate_commission_on_package_purchase on public.package_purchases;
create trigger affiliate_commission_on_package_purchase
  after insert or update of status on public.package_purchases
  for each row execute function public.affiliate_commission_on_package_purchase();

-- Reverte comissões antigas criadas sobre levantamentos.
update public.affiliate_commissions
set status = 'cancelled'
where withdrawal_id is not null
  and status = 'approved';

delete from public.user_earnings
where source_type = 'affiliate_commission'
  and description = 'Comissão de afiliado sobre levantamento'
  and exists (
    select 1 from public.affiliate_commissions c
    where c.status = 'cancelled'
      and c.withdrawal_id = public.user_earnings.source_id
  );
