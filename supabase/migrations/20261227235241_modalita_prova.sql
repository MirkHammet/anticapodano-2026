-- Modalità prova: Mirko prova tutto senza rovinarsi le sorprese e senza sporcare la festa.
-- * Il materiale segreto (Squizz, prezzi, brani, videogiochi, missioni, icone) ha un gemello finto nello schema bozze_test.
--   I giochi leggono sempre dalle viste dello schema "materiale", che pescano da uno solo dei due.
-- * All'accensione punti, lire, gacha e partite vere vanno in private.festa_salvata; allo spegnimento la prova si butta e tornano loro.
-- Le istruzioni "delete" stanno solo dentro le funzioni: installare questa migrazione non cancella niente.

alter table public.serata add column prova boolean not null default false;
comment on column public.serata.prova is 'Vero = modalità prova: materiale finto, risultati buttati allo spegnimento. Si cambia solo con prova_regia().';

create function private.in_prova() returns boolean
language sql stable security definer set search_path = '' as $$ select prova from public.serata where id = 1; $$;
revoke all on function private.in_prova() from public, anon, authenticated;

-- ================================================================== materiale

-- Scontro tra icone e presentazione degli anni. Le presentazioni non sono un gioco: sono vere anche in prova.
create table bozze.icone (
  id smallint primary key,
  anno smallint not null check (anno between 1990 and 2000),
  nome text not null check (char_length(nome) <= 40),
  categoria text not null default '',
  frase text not null check (char_length(frase) <= 90),
  riserva boolean not null default false,
  -- Strisce da 256x256, 4 per riga: fermo 16 fotogrammi, colpo 8, sconfitta 8. Ritratto: uno solo.
  fermo text, colpo text, sconfitta text, ritratto text,
  -- Disegno unico, se le strisce non ci sono.
  immagine text
);
create table bozze.anni_schede (
  anno smallint not null check (anno between 1989 and 2000),
  -- 0 = apertura dell'anno, senza immagine; poi le pagine.
  ordine smallint not null check (ordine between 0 and 12),
  tipo text not null default '',
  data text check (char_length(data) <= 40),
  titolo text not null check (char_length(titolo) <= 60),
  testo text not null default '' check (char_length(testo) <= 400),
  immagine text check (immagine ~ '^data:image/(png|webp|jpeg);base64,' and char_length(immagine) <= 120000),
  primary key (anno, ordine)
);

create schema bozze_test;
revoke all on schema bozze_test from public;
grant usage on schema bozze_test to service_role;
create table bozze_test.squizz_domande (like bozze.squizz_domande including all);
create table bozze_test.houston_prezzi (like bozze.houston_prezzi including all);
create table bozze_test.squizz_brani (like bozze.squizz_brani including all);
create table bozze_test.squizz_videogiochi (like bozze.squizz_videogiochi including all);
create table bozze_test.icone (like bozze.icone including all);
do $$
begin
  -- Le missioni di prova ci sono già, solo in un altro posto.
  if to_regclass('bozze.missioni_test') is not null then
    alter table bozze.missioni_test set schema bozze_test;
    alter table bozze_test.missioni_test rename to missioni;
  else
    create table bozze_test.missioni (like bozze.missioni including all);
  end if;
end $$;

create schema materiale;
revoke all on schema materiale from public;
do $$
declare
  t text;
begin
  foreach t in array array['squizz_domande', 'houston_prezzi', 'squizz_brani', 'squizz_videogiochi', 'missioni', 'icone'] loop
    execute format('alter table bozze_test.%I enable row level security', t);
    execute format('revoke all on bozze_test.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on bozze_test.%I to service_role', t);
    execute format('create view materiale.%1$I with (security_invoker = true) as select * from bozze.%1$I where not private.in_prova()
      union all select * from bozze_test.%1$I where private.in_prova()', t);
    execute format('revoke all on materiale.%I from public, anon, authenticated', t);
  end loop;
end $$;
alter table bozze.icone enable row level security;
alter table bozze.anni_schede enable row level security;
revoke all on bozze.icone, bozze.anni_schede from public, anon, authenticated;
grant select, insert, update, delete on bozze.icone, bozze.anni_schede to service_role;

-- Tutte le funzioni che leggevano "bozze" ora leggono "materiale": stesso testo, cambia solo lo schema.
-- squizz_regia resta com'è: nomina "bozze" soltanto per caricare i disegni veri dei prezzi.
do $$
declare
  f oid;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.prosrc like '%bozze.%' and p.proname <> 'squizz_regia' loop
    execute replace(pg_get_functiondef(f), 'bozze.', 'materiale.');
  end loop;
  execute replace(pg_get_functiondef('private.pallina_apri(bigint)'::regprocedure), 'Questa pallina non è tua', 'Questo gacha non è tuo');
end $$;

-- Come prima, ma in prova le missioni finte si ripetono: non deve mai mancare, né uscirne una vera.
alter table public.missioni drop constraint missioni_origine_key;
create index missioni_origine_idx on public.missioni (origine);
create or replace function private.missioni_assegna(chi uuid, gratis boolean default false) returns void
language plpgsql set search_path = '' as $$
declare
  s public.missioni_stato;
  fatte int;
  lettore boolean;
begin
  select * into s from public.missioni_stato where id = 1;
  if exists (select 1 from public.missioni where profilo_id = chi and stato in ('in_corso', 'da_confermare')) then return; end if;
  select count(*) into fatte from public.missioni where profilo_id = chi and stato in ('riuscita', 'bruciata', 'fallita');
  if not gratis and (not s.attive or fatte >= s.a_testa) then return; end if;
  -- Chi ha preparato la festa ha già letto alcune missioni: quelle toccano solo a lui, le altre mai.
  select p.slug = coalesce((select valore from public.impostazioni where chiave = 'lettore_missioni'), 'mirko') into lettore from public.profili p where p.id = chi;
  insert into public.missioni (profilo_id, origine, difficolta, titolo, testo, riuscita)
  select chi, b.id, b.difficolta, b.titolo, b.testo, b.riuscita
  from materiale.missioni b, lateral (select count(*) as volte from public.missioni m where m.origine = b.id) u
  where b.attiva and b.vista_da_mirko = lettore and (u.volte = 0 or private.in_prova())
  order by u.volte, abs(b.difficolta - least(2, fatte + 1)), random() limit 1;
end;
$$;

-- Carica materiale dalla rete con un profilo di regia. Non restituisce mai niente di ciò che c'è già.
-- Il quiz vero non si tocca da qui: in "bozze" accetta solo icone e presentazioni.
create function private.bozze_carica(prova boolean, tabella text, righe jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  dove text := case when prova then 'bozze_test' else 'bozze' end;
  chiave text := case tabella when 'icone' then 'id' when 'anni_schede' then 'anno, ordine' when 'squizz_videogiochi' then 'posizione'
    when 'houston_prezzi' then 'anno, oggetto' when 'squizz_domande' then 'anno, posizione' when 'squizz_brani' then 'anno, posizione' end;
  colonne text;
  n int;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if chiave is null or (prova and tabella = 'anni_schede') or (not prova and tabella not in ('icone', 'anni_schede')) then raise exception 'Tabella non ammessa'; end if;
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into colonne from information_schema.columns c
  where c.table_schema = dove and c.table_name = tabella and c.is_identity = 'NO' and righe -> 0 ? c.column_name;
  execute format('delete from %1$I.%2$I where (%3$s) in (select %3$s from jsonb_populate_recordset(null::%1$I.%2$I, $1))', dove, tabella, chiave) using righe;
  execute format('insert into %1$I.%2$I (%3$s) select %3$s from jsonb_populate_recordset(null::%1$I.%2$I, $1)', dove, tabella, colonne) using righe;
  get diagnostics n = row_count;
  return n;
end;
$$;
create function public.bozze_carica(prova boolean, tabella text, righe jsonb) returns int
language sql set search_path = '' as $$ select private.bozze_carica(prova, tabella, righe); $$;

-- ================================================================== interruttore

create table private.festa_salvata (
  tabella text primary key,
  righe jsonb not null,
  salvata_il timestamptz not null default clock_timestamp()
);
alter table private.festa_salvata enable row level security;
revoke all on private.festa_salvata from public, anon, authenticated;

-- Le tabelle con i risultati della serata, prima quelle a cui si appoggiano le altre. Un gioco nuovo aggiunge qui le sue.
create function private.tabelle_serata() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.punti', 'public.lire', 'public.palline', 'public.scambi', 'public.squizz_round', 'private.squizz_soluzioni', 'private.squizz_risposte',
    'public.squizz_immagini', 'public.rota_turni', 'public.rota_giri', 'public.asta_lotti', 'public.missioni', 'public.missioni_accuse',
    'public.missioni_contestazioni', 'public.missioni_decisioni'];
$$;

-- Svuota i risultati e ferma i giochi. I pezzi dell'Antinatale tornano a chi li ha vinti; tempi e regole impostati in regia restano.
create function private.serata_svuota() returns void
language plpgsql set search_path = '' as $$
declare
  t text[] := private.tabelle_serata();
begin
  for i in reverse cardinality(t) .. 1 loop
    execute format('delete from %s where true', t[i]);
  end loop;
  update public.rota_spicchi set attivo = true where not attivo;
  update public.squizz_stato set anno = null, attivo = false, prossimo_il = null, extra = null, promemoria_il = null where id = 1;
  update public.missioni_stato set attive = false, pausa = false where id = 1;
  update public.rota_stato set libera = false where id = 1;
  perform private.antinatale_collega(x.di, x.profilo_id) from (select distinct di, profilo_id from public.antinatale_gacha where profilo_id is not null) x;
end;
$$;

create function private.prova_regia(azione text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.serata;
  t text;
  i record;
  colonne text;
  valori text;
  valide text;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.serata where id = 1 for update;
  if (azione = 'accendi') = s.prova then return; end if;
  -- Prima si mette in pausa quello che è in onda, poi nessuno scrive finché non è finito.
  update public.serata set modulo = 'attesa', annuncio = null, annuncio_scade_il = null where id = 1;
  foreach t in array private.tabelle_serata() loop execute format('lock table %s in share row exclusive mode', t); end loop;

  if azione = 'accendi' then
    delete from private.festa_salvata where true;
    foreach t in array private.tabelle_serata() loop
      execute format('insert into private.festa_salvata (tabella, righe) select %1$L, coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %1$s x', t);
    end loop;
    insert into private.festa_salvata (tabella, righe) values ('stato', jsonb_build_object('anno', s.anno, 'mezzanotte', s.mezzanotte,
      'attive', (select attive from public.missioni_stato), 'pausa', (select pausa from public.missioni_stato), 'libera', (select libera from public.rota_stato),
      'spenti', (select coalesce(jsonb_agg(id), '[]') from public.rota_spicchi where not attivo)));
    perform private.serata_svuota();
    update public.serata set prova = true, anno = null where id = 1;
  elsif azione = 'azzera' then
    perform private.serata_svuota();
    update public.serata set anno = null where id = 1;
  elsif azione = 'spegni' then
    if not exists (select 1 from private.festa_salvata where tabella = 'stato') then raise exception 'Manca la copia della festa'; end if;
    perform private.serata_svuota();
    -- I pezzi dell'Antinatale rimessi da serata_svuota lasciano il posto a quelli salvati, che possono essere stati scambiati.
    delete from public.palline where true;
    foreach t in array private.tabelle_serata() loop
      -- Un profilo può essere stato cancellato durante la prova: via le sue righe, vuoti i riferimenti facoltativi.
      select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
        string_agg(case when k.confdeltype = 'n' then format('case when exists (select 1 from %s y where y.%I = x.%I) then x.%I end', k.confrelid::regclass, r.attname, a.attname, a.attname)
          else format('x.%I', a.attname) end, ', ' order by a.attnum),
        coalesce(string_agg(format('(x.%1$I is null or exists (select 1 from %2$s y where y.%3$I = x.%1$I))', a.attname, k.confrelid::regclass, r.attname), ' and ')
          filter (where k.confdeltype <> 'n'), 'true')
      into colonne, valori, valide
      from pg_catalog.pg_attribute a
      left join pg_catalog.pg_constraint k on k.conrelid = a.attrelid and k.contype = 'f' and k.conkey = array[a.attnum]
      left join pg_catalog.pg_attribute r on r.attrelid = k.confrelid and r.attnum = k.confkey[1]
      where a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped;
      execute format('insert into %1$s (%2$s) overriding system value select %3$s from jsonb_populate_recordset(null::%1$s, (select righe from private.festa_salvata where tabella = %4$L)) x where %5$s',
        t, colonne, valori, t, valide);
    end loop;
    select righe as r into i from private.festa_salvata where tabella = 'stato';
    update public.missioni_stato set attive = (i.r ->> 'attive')::boolean, pausa = (i.r ->> 'pausa')::boolean where id = 1;
    update public.rota_stato set libera = (i.r ->> 'libera')::boolean where id = 1;
    update public.rota_spicchi set attivo = false where i.r -> 'spenti' @> to_jsonb(id);
    -- Chi si è iscritto durante la prova trova comunque i suoi pezzi dell'Antinatale. Quelli già salvati restano di chi li ha.
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, vinta_il, aperta_il)
    select x.profilo_id, 'antinatale', 'Vinto all''Antinatale', 'pezzo:' || x.gadget_id, x.gadget_id, false, '2026-12-19 23:00+01', '2026-12-19 23:00+01'
    from public.antinatale_gacha x where x.profilo_id is not null on conflict (gioco, riferimento) do nothing;
    update public.serata set prova = false, anno = (i.r ->> 'anno')::smallint, mezzanotte = (i.r ->> 'mezzanotte')::timestamptz where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
comment on function private.prova_regia is 'accendi | azzera | spegni. Spegnere butta la prova e rimette i dati della festa com''erano.';
create function public.prova_regia(azione text) returns void
language sql set search_path = '' as $$ select private.prova_regia(azione); $$;

-- Quante righe di materiale ci sono, vere e di prova: solo numeri, per la scheda Salute.
create function private.prova_materiale() returns table (cosa text, vere int, finte int)
language sql stable security definer set search_path = '' as $$
  select x.cosa, x.vere::int, x.finte::int from (values
    ('Domande', (select count(*) from bozze.squizz_domande), (select count(*) from bozze_test.squizz_domande)),
    ('Prezzi', (select count(*) from bozze.houston_prezzi), (select count(*) from bozze_test.houston_prezzi)),
    ('Brani', (select count(*) from bozze.squizz_brani), (select count(*) from bozze_test.squizz_brani)),
    ('Videogiochi', (select count(*) from bozze.squizz_videogiochi), (select count(*) from bozze_test.squizz_videogiochi)),
    ('Missioni', (select count(*) from bozze.missioni), (select count(*) from bozze_test.missioni)),
    ('Icone', (select count(*) from bozze.icone), (select count(*) from bozze_test.icone)),
    ('Pagine degli anni', (select count(*) from bozze.anni_schede), (select count(*) from bozze.anni_schede))) x (cosa, vere, finte)
  where private.e_staff();
$$;
create function public.prova_materiale() returns table (cosa text, vere int, finte int)
language sql stable set search_path = '' as $$ select * from private.prova_materiale(); $$;

revoke all on function private.tabelle_serata(), private.serata_svuota() from public, anon, authenticated;
revoke all on function private.bozze_carica(boolean, text, jsonb), private.prova_regia(text), private.prova_materiale(),
  public.bozze_carica(boolean, text, jsonb), public.prova_regia(text), public.prova_materiale() from public, anon;
grant execute on function private.bozze_carica(boolean, text, jsonb), private.prova_regia(text), private.prova_materiale(),
  public.bozze_carica(boolean, text, jsonb), public.prova_regia(text), public.prova_materiale() to authenticated;
