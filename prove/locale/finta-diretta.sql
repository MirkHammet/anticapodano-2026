-- Annota i cambi delle tabelle pubblicate in Realtime, per la finta diretta di attrezzi.mjs. Solo in locale.
create table public.cambi_finti (id bigint generated always as identity primary key, tabella text, tipo text, riga jsonb);
grant select on public.cambi_finti to authenticated;
create function public.annota_cambio() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cambi_finti (tabella, tipo, riga) values (tg_table_name, tg_op, to_jsonb(case when tg_op = 'DELETE' then old else new end));
  return null;
end;
$$;
do $$ declare t text; begin
  for t in select tablename from pg_publication_tables where pubname = 'supabase_realtime' loop
    execute format('create trigger zz_annota after insert or update or delete on public.%I for each row execute function public.annota_cambio()', t);
  end loop;
end $$;
