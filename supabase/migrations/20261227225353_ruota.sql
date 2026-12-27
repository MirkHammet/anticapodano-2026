-- Ruota del Bucio de culo (al posto della Sacra Rota), serie dei gadget, più peso allo Squizz. Regole di Mirko.
-- Toglie da rota_stato e rota_giri le colonne delle vecchie regole: le tabelle dei giri sono vuote. Le penitenze restano in archivio.

-- ================================================================== serie dei gadget

create table public.gadget_serie (
  id smallint primary key,
  nome text not null,
  colore text not null default '#e0b000'
);
comment on table public.gadget_serie is 'Le quattro serie stampate in 3D, ognuna con il suo spicchio alla Ruota. I nomi veri si caricano a parte.';
insert into public.gadget_serie (id, nome) select g, 'Serie ' || g from generate_series(1, 4) g;

alter table public.gadget add column serie smallint references public.gadget_serie (id);
update public.gadget set serie = case when id <= 5 then 1 when id <= 10 then 2 when id <= 14 then 3 else 4 end where serie is null;
alter table public.gadget alter column serie set not null;
create index gadget_serie_idx on public.gadget (serie);
alter table public.palline add column serie smallint references public.gadget_serie (id);
comment on column public.palline.serie is 'Se c''è, il pezzo esce da quella serie (spicchio della Ruota). Vuota: da tutta l''urna.';
create index palline_serie_idx on public.palline (serie);

-- Pezzi non ancora promessi: tutti, o di una sola serie. Ogni pallina chiusa ne prenota uno, nella sua serie se ce l'ha.
drop function private.palline_libere();
create function private.palline_libere(quale smallint default null) returns int
language sql stable set search_path = '' as $$
  select least(
    (select count(*) from private.urna) - (select count(*) from public.palline where aperta_il is null),
    case when quale is not null then
      (select count(*) from private.urna u join public.gadget g on g.id = u.gadget_id where g.serie = quale)
      - (select count(*) from public.palline p where p.aperta_il is null and p.serie = quale) end)::int;
$$;

-- Un pezzo a caso: dalla serie chiesta, oppure da tutte quelle che hanno ancora pezzi non prenotati.
create function private.pesca(quale smallint) returns table (gadget_id smallint, oro boolean)
language sql volatile set search_path = '' as $$
  select u.gadget_id, u.oro from private.urna u join public.gadget g on g.id = u.gadget_id
  where case when quale is not null then g.serie = quale
    else (select count(*) from private.urna x join public.gadget y on y.id = x.gadget_id where y.serie = g.serie)
         > (select count(*) from public.palline p where p.aperta_il is null and p.serie = g.serie) end
  order by random() limit 1;
$$;

drop function private.pallina_dai(uuid, text, text, text, timestamptz);
-- Dà una pallina chiusa. La può chiamare qualsiasi gioco: lo stesso riferimento vale una volta sola. Null se i pezzi sono finiti.
create function private.pallina_dai(chi uuid, gioco text, motivo text, riferimento text,
                                    quando timestamptz default clock_timestamp(), serie smallint default null) returns bigint
language plpgsql set search_path = '' as $$
declare
  n bigint;
begin
  perform 1 from public.gacha_stato where id = 1 for update;
  select p.id into n from public.palline p where p.gioco = pallina_dai.gioco and p.riferimento = pallina_dai.riferimento;
  if found then return n; end if;
  if private.palline_libere(pallina_dai.serie) <= 0 then return null; end if;
  insert into public.palline (profilo_id, gioco, motivo, riferimento, vinta_il, serie)
  values (chi, pallina_dai.gioco, pallina_dai.motivo, pallina_dai.riferimento, quando, pallina_dai.serie) returning id into n;
  return n;
end;
$$;

create or replace function private.pallina_apri(pallina bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.palline;
  u record;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  select * into p from public.palline where id = pallina and profilo_id = (select auth.uid()) for update;
  if not found then raise exception 'Questa pallina non è tua'; end if;
  if p.aperta_il is not null then return; end if;
  if clock_timestamp() < p.vinta_il then raise exception 'Un attimo di pazienza'; end if;
  select * into u from private.pesca(p.serie);
  if not found then raise exception 'I pezzi sono finiti, chiedi alla regia'; end if;
  update public.palline set gadget_id = u.gadget_id, oro = u.oro, aperta_il = clock_timestamp() where id = p.id;
end;
$$;

create or replace function private.asta_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.asta_stato;
  l public.asta_lotti;
  premio record;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.asta_stato where id = 1 for update;
  select * into l from public.asta_lotti where stato in ('aperto', 'sospeso') for update;
  if azione = 'apri' then
    if l.id is not null then raise exception 'C''è già un lotto in corso'; end if;
    perform 1 from public.gacha_stato where id = 1 for update;
    if private.palline_libere() <= 0 then raise exception 'Non ci sono altri pezzi'; end if;
    -- A caso dall'urna, come tutto il resto. Finché il lotto è in corso quel pezzo non può uscire da una pallina.
    select * into premio from private.pesca(null);
    insert into public.asta_lotti (gadget_id, oro, scade_il) values (premio.gadget_id, premio.oro, clock_timestamp() + make_interval(secs => s.prima_s + 3));
    update public.serata set modulo = 'asta' where id = 1;
  elsif azione = 'sospendi' then
    update public.asta_lotti set stato = 'sospeso' where id = l.id;
  elsif azione = 'riprendi' then
    update public.asta_lotti set stato = 'aperto',
      scade_il = clock_timestamp() + make_interval(secs => case when migliore is null then s.prima_s else s.rilancio_s end) where id = l.id;
    update public.serata set modulo = 'asta' where id = 1 and modulo <> 'asta';
  elsif azione = 'ritira' then
    update public.asta_lotti set stato = 'annullato' where id = l.id;
  elsif azione = 'togli_offerta' then
    -- Via l'ultima puntata: torna in testa chi c'era prima, e il tempo riparte.
    update public.asta_lotti set offerte = offerte - (-1), offerta = (offerte -> -2 ->> 'lire')::int, migliore = (offerte -> -2 ->> 'p')::uuid,
      scade_il = clock_timestamp() + make_interval(secs => s.prima_s) where id = l.id and jsonb_array_length(offerte) > 0;
  elsif azione = 'annulla_vendita' then
    update public.asta_lotti set stato = 'annullato' where id = (valori ->> 'lotto')::bigint and stato = 'venduto' returning * into l;
    if found then delete from public.palline where gioco = 'asta' and riferimento = 'lotto:' || l.id; end if;
  elsif azione = 'imposta' then
    update public.asta_stato set
      prima_s = coalesce((valori ->> 'prima_s')::smallint, prima_s), rilancio_s = coalesce((valori ->> 'rilancio_s')::smallint, rilancio_s),
      un_lotto_a_testa = coalesce((valori ->> 'un_lotto_a_testa')::boolean, un_lotto_a_testa) where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
-- ================================================================== Ruota del Bucio de culo

create table public.rota_spicchi (
  id smallint primary key,
  tipo text not null check (tipo in ('gadget', 'punti', 'lire', 'penitenza')),
  valore int check ((tipo in ('punti', 'lire')) = (valore is not null)),
  serie smallint references public.gadget_serie (id) check ((tipo = 'gadget') = (serie is not null)),
  -- Quando finisce una serie esce un gruppo intero, il 4 per primo: la distribuzione resta la stessa.
  gruppo smallint not null check (gruppo between 1 and 4),
  attivo boolean not null default true
);
create index rota_spicchi_serie_idx on public.rota_spicchi (serie);
comment on table public.rota_spicchi is '24 spicchi con la stessa probabilità: 4 gadget, 8 punti, 12 lire. Tagli piccoli frequenti, tagli grandi rari, sia a vincere sia a perdere.';
insert into public.rota_spicchi (id, tipo, valore, serie, gruppo) values
  (1, 'gadget', null, 1, 1), (2, 'gadget', null, 2, 2), (3, 'gadget', null, 3, 3), (4, 'gadget', null, 4, 4),
  (5, 'lire', 10000, null, 4), (6, 'punti', -1, null, 4), (7, 'lire', 20000, null, 2), (8, 'lire', -10000, null, 3), (9, 'punti', 1, null, 4),
  (10, 'lire', -50000, null, 1), (11, 'punti', 2, null, 2), (12, 'lire', 10000, null, 3), (13, 'punti', -1, null, 3), (14, 'lire', -20000, null, 2),
  (15, 'punti', 3, null, 1), (16, 'lire', -10000, null, 4), (17, 'lire', 10000, null, 4), (18, 'punti', -2, null, 2), (19, 'lire', 50000, null, 1),
  (20, 'punti', 1, null, 3), (21, 'lire', -20000, null, 3), (22, 'lire', 20000, null, 2), (23, 'punti', -3, null, 1), (24, 'lire', -10000, null, 1);

drop function public.rota_scegli(bigint, uuid);
drop function private.rota_scegli(bigint, uuid);
drop function private.rota_spicchi();
alter table public.rota_stato drop column probabilita, drop column punti, drop column ruba, drop column lire,
  add column max_premi smallint not null default 3;
alter table public.rota_turni add column lasciato boolean not null default false;
alter table public.rota_giri drop column tocca_a, drop constraint rota_giri_spicchio_check, drop constraint rota_giri_esito_check,
  add column valore int, add column serie smallint references public.gadget_serie (id),
  add constraint rota_giri_spicchio_fkey foreign key (spicchio) references public.rota_spicchi (id),
  add constraint rota_giri_esito_check check (esito in ('gadget', 'punti', 'lire', 'penitenza', 'niente'));
create index rota_giri_serie_idx on public.rota_giri (serie);
create index rota_giri_spicchio_idx on public.rota_giri (spicchio);

create function private.rota_premi(chi uuid) returns int
language sql stable set search_path = '' as $$
  select count(*)::int from public.rota_giri where profilo_id = chi and esito = 'gadget' and not annullato;
$$;

-- Serie finita: via il suo spicchio e un gruppo degli altri. Se un pezzo torna nell'urna, tornano anche loro.
create function private.rota_aggiorna() returns void
language sql set search_path = '' as $$
  with serie as (select id, private.palline_libere(id) > 0 as viva from public.gadget_serie),
  giusti as (select s.id, case when s.tipo = 'gadget' then (select viva from serie where serie.id = s.serie)
                               else s.gruppo <= greatest(1, (select count(*) from serie where viva)) end as attivo from public.rota_spicchi s)
  update public.rota_spicchi s set attivo = g.attivo from giusti g where g.id = s.id and s.attivo <> g.attivo;
$$;

-- Di chi è il turno a fine anno: tra chi ha girato meno volte e non è al massimo dei premi, l'ultimo di quell'anno.
create or replace function private.rota_prossimo(a int) returns uuid
language sql stable set search_path = '' as $$
  select x.chi from (
    select (e ->> 'p')::uuid as chi, sum((e ->> 'punti')::int) as fatti, count(*) filter (where (e ->> 'ok')::boolean) as giuste
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' group by 1) x
  where private.rota_premi(x.chi) < (select max_premi from public.rota_stato where id = 1)
  order by (select count(distinct t.id) from public.rota_turni t left join public.rota_giri g on g.turno_id = t.id and not g.annullato
            where t.profilo_id = x.chi and not t.libera and (t.lasciato or g.id is not null)), x.fatti, x.giuste, random() limit 1;
$$;

create or replace function private.rota_lancia(chi uuid, richiesta uuid, forza real) returns void
language plpgsql set search_path = '' as $$
declare
  s public.rota_stato;
  t public.rota_turni;
  g public.rota_giri;
  sp public.rota_spicchi;
  n int;
  e text;
begin
  select * into s from public.rota_stato where id = 1 for update;
  -- La stessa leva mandata due volte dalla rete vale una volta sola.
  if exists (select 1 from public.rota_giri x where x.richiesta = rota_lancia.richiesta) then return; end if;
  select * into g from public.rota_giri where not annullato order by id desc limit 1;
  if found and clock_timestamp() < g.fermo_il + interval '1 second' then raise exception 'La Ruota sta ancora girando'; end if;

  select * into t from public.rota_turni where aperto;
  if found and t.profilo_id <> chi then raise exception 'Non è il tuo turno'; end if;
  if not found then
    if not s.libera then raise exception 'Non è il tuo turno'; end if;
    if exists (select 1 from public.rota_giri x where x.profilo_id = chi and not x.annullato
               and x.lanciato_il > clock_timestamp() - make_interval(mins => s.pausa_libera_min)) then
      raise exception 'Hai appena girato, lascia spazio agli altri';
    end if;
    insert into public.rota_turni (profilo_id, libera) values (chi, true) returning * into t;
  end if;

  perform 1 from public.gacha_stato where id = 1 for update;
  perform private.rota_aggiorna();
  select count(*) + 1 into n from public.rota_giri x where x.turno_id = t.id and not x.annullato;
  -- Probabilità uguale per ogni spicchio, a ogni giro e per tutti.
  select * into sp from public.rota_spicchi where attivo order by random() limit 1;
  e := case when sp.tipo = 'gadget' and t.libera then 'niente' else sp.tipo end;

  insert into public.rota_giri (turno_id, profilo_id, richiesta, numero, spicchio, esito, valore, serie, forza, testo)
  values (t.id, chi, rota_lancia.richiesta, n, sp.id, e, sp.valore, sp.serie, least(1, greatest(0, coalesce(forza, 0.5))),
          case when e = 'penitenza' then private.rota_penitenza() end) returning * into g;
  if e = 'gadget' then
    -- Compare sul telefono solo quando la ruota si ferma.
    perform private.pallina_dai(chi, 'rota', 'Ruota del Bucio de culo', 'giro:' || g.id, g.fermo_il, sp.serie);
  elsif e = 'punti' then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento) values (chi, sp.valore, 'rota', 'Ruota del Bucio de culo', 'giro:' || g.id);
  elsif e = 'lire' then
    -- Sotto zero non si va: chi è al verde perde solo quello che ha.
    insert into public.lire (profilo_id, lire, motivo, riferimento)
    select chi, greatest(sp.valore, -greatest(0, p.lire)), 'Ruota del Bucio de culo', 'giro:' || g.id from public.portafogli p where p.profilo_id = chi;
  end if;
  if t.libera or e = 'gadget' then update public.rota_turni set aperto = false where id = t.id; end if;
end;
$$;

-- Chi è di turno può andarsene quando vuole, anche prima del primo giro.
create function private.rota_lascia() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.rota_stato where id = 1 for update;
  if exists (select 1 from public.rota_giri g join public.rota_turni t on t.id = g.turno_id
             where t.aperto and not g.annullato and clock_timestamp() < g.fermo_il) then raise exception 'Troppo tardi, la Ruota gira'; end if;
  update public.rota_turni set aperto = false, lasciato = true where aperto and profilo_id = (select auth.uid());
end;
$$;

create or replace function private.rota_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  chi uuid := (valori ->> 'profilo_id')::uuid;
  g public.rota_giri;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.rota_stato where id = 1 for update;
  if azione = 'turno' then
    chi := coalesce(chi, private.rota_prossimo((valori ->> 'anno')::int));
    if chi is null then raise exception 'Scegli chi gira'; end if;
    if private.rota_premi(chi) >= (select max_premi from public.rota_stato where id = 1) then raise exception 'Ha già vinto il massimo di premi alla Ruota'; end if;
    perform private.rota_aggiorna();
    update public.rota_turni set aperto = false where aperto;
    insert into public.rota_turni (profilo_id, anno) values (chi, (valori ->> 'anno')::smallint);
    update public.serata set modulo = 'rota' where id = 1;
  elsif azione = 'chiudi' then
    update public.rota_turni set aperto = false where aperto;
  elsif azione = 'libera' then
    update public.rota_stato set libera = (valori ->> 'attiva')::boolean where id = 1;
    if (valori ->> 'attiva')::boolean then
      update public.rota_turni set aperto = false where aperto;
      update public.serata set modulo = 'rota' where id = 1;
    end if;
  elsif azione = 'gira' then
    -- Il telefono di chi è di turno non va: la leva la tira la regia.
    select profilo_id into chi from public.rota_turni where aperto;
    if chi is null then raise exception 'Nessun turno aperto'; end if;
    perform private.rota_lancia(chi, gen_random_uuid(), 0.7);
  elsif azione = 'altra_penitenza' then
    update public.rota_giri set testo = private.rota_penitenza() where id = (valori ->> 'giro')::bigint and testo is not null and not annullato;
  elsif azione = 'annulla' then
    update public.rota_giri set annullato = true where id = (valori ->> 'giro')::bigint and not annullato returning * into g;
    if not found then return; end if;
    delete from public.punti where gioco = 'rota' and riferimento = 'giro:' || g.id;
    delete from public.lire where riferimento = 'giro:' || g.id;
    delete from public.palline where gioco = 'rota' and riferimento = 'giro:' || g.id;
    -- Il giro annullato si rifà, se nel frattempo non è iniziato il turno di un altro.
    if not exists (select 1 from public.rota_turni where aperto) then
      update public.rota_turni t set aperto = true where t.id = g.turno_id and not t.libera and t.id = (select max(id) from public.rota_turni);
    end if;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
-- ================================================================== Squizz: più peso e premi per categoria

alter table public.squizz_round add column categoria text;
comment on column public.squizz_round.categoria is 'Scritta alla chiusura: prezzi, musica, schermo (cinema, tv e fatti) o cartoni (cartoni, giochi, videogiochi e merende).';

create function private.squizz_categoria(r public.squizz_round) returns text
language sql stable set search_path = '' as $$
  select case r.tipo when 'prezzo' then 'prezzi' when 'brano' then 'musica' when 'domanda' then
    (select case when d.filone = 'musica' then 'musica' when d.filone in ('cartoni', 'videogiochi', 'giochi', 'merenda') then 'cartoni' else 'schermo' end
     from bozze.squizz_domande d where d.anno = coalesce(r.anno_vero, r.anno) and d.posizione = r.usata limit 1) end;
$$;

create or replace function private.squizz_chiudi(r public.squizz_round) returns void
language plpgsql set search_path = '' as $$
declare
  sol private.squizz_soluzioni;
  e jsonb;
begin
  select * into sol from private.squizz_soluzioni where round_id = r.id;
  with valutate as (
    select a.profilo_id, a.scelta, a.valore, a.ms,
           case when r.tipo = 'prezzo' then abs(a.valore - sol.valore) * 100 <= sol.valore * sol.tolleranza_perc
                else a.scelta = sol.giusta end as ok,
           case when r.tipo = 'prezzo' then abs(a.valore - sol.valore) end as distanza
    from private.squizz_risposte a where a.round_id = r.id
  ), graduate as (
    select v.*, case when r.tipo = 'prezzo' then row_number() over (order by distanza, ms)
                     when ok then row_number() over (partition by ok order by ms) end as posto
    from valutate v
  ), finali as (
    select g.*, case when ok then 6 else 0 end + greatest(0, 5 - coalesce(posto, 5))::int as punti from graduate g
  )
  select coalesce(jsonb_agg(jsonb_build_object('p', profilo_id, 'ok', ok, 'punti', punti, 'ms', ms, 'scelta', scelta, 'valore', valore)
                            order by punti desc, ms), '[]') into e
  from finali;
  update public.squizz_round
  set stato = 'chiuso', categoria = private.squizz_categoria(r), giusta = sol.giusta, soluzione = sol.soluzione, esiti = e where id = r.id;
  perform private.squizz_punti_anno(r.anno);
end;
$$;
-- In classifica generale: il piazzamento dell'anno (10, 8, 6, 5, 4, 3, 2, poi 1) e 2 punti al migliore di ogni categoria.
create or replace function private.squizz_punti_anno(a int) returns void
language sql set search_path = '' as $$
  with fatte as (
    select r.categoria, (e ->> 'p')::uuid as chi, (e ->> 'punti')::int as punti, (e ->> 'ok')::boolean as ok, (e ->> 'ms')::int as ms
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and a not in (1, 1989)
  ), somme as (
    select chi, sum(punti) as fatti, count(*) filter (where ok) as giuste from fatte group by 1
  ), posti as (
    select chi, fatti, rank() over (order by fatti desc, giuste desc)::int as posto from somme
  ), migliori as (
    select distinct on (categoria) categoria, chi from (
      select categoria, chi, sum(punti) as fatti, count(*) filter (where ok) as giuste, sum(ms) as ms
      from fatte where categoria is not null and a > 1989 group by 1, 2) c
    where giuste > 0 order by categoria, fatti desc, giuste desc, ms
  ), nuovi as (
    select chi, case when fatti > 0 then coalesce((array[10, 8, 6, 5, 4, 3, 2])[posto], 1) else 1 end as valgono,
           'Squizz ' || case a when 0 then 'misto' else a::text end || ', posto ' || posto as motivo, 'anno:' || a as rif from posti
    union all
    select chi, 2, 'Squizz ' || a || ', migliore in ' || case categoria when 'prezzi' then 'prezzi' when 'musica' then 'musica'
           when 'cartoni' then 'cartoni e giochi' else 'cinema, TV e fatti' end, 'categoria:' || a || ':' || categoria from migliori
  ), via as (
    delete from public.punti x where x.gioco = 'squizz' and (x.riferimento = 'anno:' || a or x.riferimento like 'categoria:' || a || ':%')
      and not exists (select 1 from nuovi n where n.chi = x.profilo_id and n.rif = x.riferimento)
  )
  insert into public.punti as x (profilo_id, punti, gioco, motivo, riferimento)
  select chi, valgono, 'squizz', motivo, rif from nuovi
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (x.punti, x.motivo) is distinct from (excluded.punti, excluded.motivo);
$$;

-- ================================================================== permessi e porte pubbliche

create function public.rota_lascia() returns void
language sql set search_path = '' as $$ select private.rota_lascia(); $$;

do $$
declare t text; f record;
begin
  foreach t in array array['gadget_serie', 'rota_spicchi'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "membri leggono" on public.%I for select to authenticated using ((select private.e_membro()))', t);
  end loop;
  for f in select p.oid::regprocedure as firma, p.proname as nome from pg_catalog.pg_proc p
           join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private')
             and p.proname in ('palline_libere', 'pesca', 'pallina_dai', 'rota_premi', 'rota_aggiorna', 'rota_lascia', 'squizz_categoria') loop
    execute format('revoke all on function %s from public, anon', f.firma);
    if f.nome = 'rota_lascia' then execute format('grant execute on function %s to authenticated', f.firma); end if;
  end loop;
end $$;

alter publication supabase_realtime add table public.rota_spicchi;
