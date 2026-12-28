-- Modelli 3D dei gacha per la TV. Come le immagini: solo nel database, visibili agli invitati, caricati dalla regia.
create table public.gadget_modelli (
  gadget_id smallint primary key references public.gadget (id),
  colore text not null check (colore ~ '^#[0-9a-f]{6}$'),
  modello text not null check (modello ~ '^[A-Za-z0-9+/]+=*$' and char_length(modello) <= 600000)
);
alter table public.gadget_modelli enable row level security;
revoke all on public.gadget_modelli from anon, authenticated;
grant select on public.gadget_modelli to authenticated;
grant all on public.gadget_modelli to service_role;
create policy "membri leggono" on public.gadget_modelli for select to authenticated using ((select private.e_membro()));

create function private.gacha_modello(gadget smallint, colore text, modello text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  insert into public.gadget_modelli as m (gadget_id, colore, modello) values (gacha_modello.gadget, gacha_modello.colore, gacha_modello.modello)
  on conflict (gadget_id) do update set colore = excluded.colore, modello = excluded.modello;
end;
$$;
create function public.gacha_modello(gadget smallint, colore text, modello text) returns void
language sql set search_path = '' as $$ select private.gacha_modello(gadget, colore, modello); $$;
revoke all on function private.gacha_modello(smallint, text, text), public.gacha_modello(smallint, text, text) from public, anon;
grant execute on function private.gacha_modello(smallint, text, text), public.gacha_modello(smallint, text, text) to authenticated;
