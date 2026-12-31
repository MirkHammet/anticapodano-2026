-- Avatar da donna. Chi lo ha lo dice `profili.donna`: lo segna il nome all'iscrizione, o la regia con un tocco.
-- I nomi NON stanno qui, il repository è pubblico: si danno una volta sola con private.avatar_donne('...'), vedi docs/avatar-donna.md.
alter table public.profili add column donna boolean;
comment on column public.profili.donna is 'Avatar da donna. Vuoto = non deciso, vale come no, e può ancora segnarlo il nome.';

-- Una parola del nome è nell'elenco? Parole minuscole senza accenti, separate da virgola; % = qualunque finale.
create function private.nome_da_donna(slug text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.impostazioni i, unnest(string_to_array(i.valore, ',')) n, unnest(string_to_array(nome_da_donna.slug, '-')) parola
    where i.chiave = 'avatar_donne' and trim(n) <> '' and parola like lower(trim(n)));
$$;

-- Chi si iscrive viene segnato dal nome. Se poi cambia, l'avatar vecchio si butta e la TV lo rifà.
create function private.profilo_donna() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.donna is null and private.nome_da_donna(new.slug) then new.donna := true; end if;
  elsif coalesce(new.donna, false) <> coalesce(old.donna, false) then
    delete from public.avatar_modelli where profilo_id = new.id;
    -- Agli schermi serve solo che la data sia diversa: così rileggono, senza guardare l'ora.
    new.faccia_il := new.faccia_il + interval '1 millisecond';
  end if;
  return new;
end;
$$;
create trigger profilo_donna before insert or update of donna on public.profili for each row execute function private.profilo_donna();

create function private.avatar_donna(chi uuid, donna boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  update public.profili p set donna = coalesce(avatar_donna.donna, false) where p.id = chi;
  if not found then raise exception 'Questa persona non c''è'; end if;
end;
$$;
create function public.avatar_donna(chi uuid, donna boolean) returns void language sql set search_path = '' as $$ select private.avatar_donna(chi, donna); $$;

-- L'elenco dei nomi, da chi amministra il database. Vale per chi si iscriverà e per chi c'è già; ciò che ha deciso la regia resta. Dice quanti ne ha segnati.
create function private.avatar_donne(nomi text) returns int language plpgsql security definer set search_path = '' as $$
declare quanti int;
begin
  insert into public.impostazioni (chiave, valore) values ('avatar_donne', nomi) on conflict (chiave) do update set valore = excluded.valore;
  update public.profili p set donna = true where p.donna is null and private.nome_da_donna(p.slug);
  get diagnostics quanti = row_count;
  return quanti;
end;
$$;

revoke all on function private.nome_da_donna(text), private.profilo_donna(), private.avatar_donna(uuid, boolean), private.avatar_donne(text), public.avatar_donna(uuid, boolean) from public, anon, authenticated;
grant execute on function private.avatar_donna(uuid, boolean), public.avatar_donna(uuid, boolean) to authenticated;
