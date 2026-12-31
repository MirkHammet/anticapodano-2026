-- Un anno ogni mezz'ora: dall'ora di partenza (il 1989), ogni 30 minuti è ora dell'anno dopo. Gli schermi avvisano, l'anno cambia solo quando la regia conferma.
-- Va installata prima di pubblicare le pagine: quelle nuove leggono colonne e tabella nuove. Le pagine vecchie continuano a funzionare. Nessun dato viene cancellato.

alter table public.serata
  add column anni_a_tempo boolean not null default true,
  add column anni_da timestamptz not null default '2026-12-31 18:00+01';
comment on column public.serata.anni_a_tempo is 'Se vero, ogni mezz''ora gli schermi dicono che è ora dell''anno dopo.';
comment on column public.serata.anni_da is 'Quando è ora del 1989; ogni anno dopo, mezz''ora più tardi. Sull''ora della festa, private.adesso().';
-- Come le altre impostazioni della serata: chi può lo dice già la regola della tabella, solo la regia.
grant update (anni_a_tempo, anni_da) on public.serata to authenticated;

-- Gli anni già passati in onda. In coda ci sono quelli di cui è scattata l'ora e che qui mancano.
create table public.anni_confermati (anno smallint primary key check (anno between 1989 and 2000));
alter table public.anni_confermati enable row level security;
revoke all on public.anni_confermati from public, anon, authenticated;
grant select on public.anni_confermati to authenticated;
create policy "la regia legge gli anni confermati" on public.anni_confermati for select to authenticated using ((select private.e_staff()));
alter publication supabase_realtime add table public.anni_confermati;

-- Mezz'ora per anno: lo stesso passo di `scattoAnno()` in src/comune/anniATempo.ts.
create function private.anno_scatta(quale int) returns timestamptz
language sql stable set search_path = '' as $$
  select s.anni_da + (quale - 1989) * interval '30 minutes' from public.serata s where s.id = 1;
$$;

create function private.anno_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  quale smallint := (valori ->> 'anno')::smallint;
  primo smallint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if quale is null or quale not between 1989 and 2000 then raise exception 'Scegli un anno'; end if;
  -- Stesso ordine della catena, così due tablet insieme non si bloccano a vicenda.
  perform 1 from public.scaletta where id = 1 for update;
  if azione = 'conferma' then
    -- Doppio tocco, o due tablet: quell'anno è già partito.
    if exists (select 1 from public.anni_confermati where anno = quale) then return; end if;
    select min(a) into primo from generate_series(1989, 2000) a, public.serata s
    where s.id = 1 and s.anni_a_tempo and private.anno_scatta(a) <= private.adesso() and not exists (select 1 from public.anni_confermati c where c.anno = a);
    if primo is null then raise exception 'Non è ancora ora del %', quale; end if;
    if quale <> primo then raise exception 'Prima tocca al %', primo; end if;
    begin
      perform private.scaletta_regia('via', jsonb_build_object('anno', quale));
    exception when raise_exception then
      -- Nella catena non c'è niente da giocare per quell'anno: l'anno cambia lo stesso.
      update public.serata set anno = quale where id = 1;
    end;
    insert into public.anni_confermati (anno) values (quale) on conflict do nothing;
  elsif azione = 'fatto' then
    -- Lo toglie dalla coda senza giocarlo, o ce lo rimette.
    if (valori ->> 'si')::boolean then insert into public.anni_confermati (anno) values (quale) on conflict do nothing;
    else delete from public.anni_confermati where anno = quale; end if;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
comment on function private.anno_regia is 'conferma {anno}: il primo in coda diventa l''anno in corso e parte la sua catena | fatto {anno, si}: lo toglie dalla coda o ce lo rimette.';
create function public.anno_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.anno_regia(azione, valori); $$;

-- Un anno mandato in onda per un'altra strada (catena, scheda Anni, tasti dell'anno) non torna in coda.
-- Da mezz'ora prima della partenza: gli anni scelti durante i preparativi non contano.
create function private.anno_in_onda() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.adesso() >= new.anni_da - interval '30 minutes' then
    insert into public.anni_confermati (anno) values (new.anno) on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger anno_in_onda after update of anno on public.serata for each row
  when (new.anno is not null and old.prova = new.prova) execute function private.anno_in_onda();

-- Orologio di prova: tornando indietro gli anni la cui ora deve ancora scattare tornano da fare, così ricompaiono.
create function private.anni_orologio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.anni_confermati where private.anno_scatta(anno) > private.adesso();
  return null;
end;
$$;
create trigger anni_orologio after update of ora_scarto_ms on public.serata for each row
  when (new.prova and old.ora_scarto_ms <> new.ora_scarto_ms) execute function private.anni_orologio();

-- In modalità test si parte da zero, e spegnendola tornano quelli della festa.
create or replace function private.tabelle_serata() returns text[] language sql immutable set search_path = '' as $$
  select array['public.punti', 'public.lire', 'public.palline', 'public.scambi', 'private.riserva', 'private.anni_premiati', 'public.squizz_round', 'private.squizz_soluzioni', 'private.squizz_risposte',
    'public.squizz_immagini', 'public.rota_turni', 'public.rota_giri', 'public.asta_lotti', 'public.missioni', 'public.missioni_accuse',
    'public.missioni_contestazioni', 'public.missioni_decisioni', 'public.icone_scontri', 'private.icone_voti',
    'public.fotten_incontri', 'public.fotten_partite', 'public.fotten_partecipanti',
    'public.tombola_partita', 'private.tombola_eventi', 'private.tombola_cartelle', 'public.tombola_chiamate', 'public.tombola_segnalazioni', 'public.tombola_premi', 'public.anni_confermati'];
$$;

revoke all on function private.anno_scatta(int), private.anno_in_onda(), private.anni_orologio() from public, anon, authenticated;
revoke all on function private.anno_regia(text, jsonb), public.anno_regia(text, jsonb) from public, anon;
grant execute on function private.anno_regia(text, jsonb), public.anno_regia(text, jsonb) to authenticated;
