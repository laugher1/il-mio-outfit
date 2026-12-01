-- Già applicata al database (progetto Supabase gzmzjymumzqufdnsicrx) il 1° dicembre 2026.
-- Armadio senza link personale: ogni telefono riceve da solo un codice anonimo.
alter table public.outfit_profili alter column email drop not null;
alter table public.outfit_profili drop constraint outfit_profili_codice_check;
alter table public.outfit_profili add constraint outfit_profili_codice_check check (codice ~ '^[a-z0-9]{6,32}$');

create or replace function public.outfit_nuovo_armadio()
returns text language plpgsql security definer set search_path to 'public' as $function$
declare v_codice text;
begin
  -- freno contro gli abusi: al massimo 300 nuovi armadi all'ora in tutto
  if (select count(*) from outfit_profili where email is null and creato_il > now() - interval '1 hour') >= 300 then
    raise exception 'Troppe richieste in questo momento: riprova più tardi';
  end if;
  loop
    v_codice := replace(gen_random_uuid()::text, '-', '');
    exit when not exists (select 1 from outfit_profili where codice = v_codice);
  end loop;
  insert into outfit_profili (codice) values (v_codice);
  return v_codice;
end $function$;

revoke all on function public.outfit_nuovo_armadio() from public;
grant execute on function public.outfit_nuovo_armadio() to anon, authenticated, service_role;
