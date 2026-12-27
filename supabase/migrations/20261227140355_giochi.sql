-- Squizz (brani extra, misto, punti per anno, immagini dei prezzi), gadget, Sacra Rota, asta, missioni, stato dei telefoni.
-- Solo struttura e logica, nessun contenuto. Applicandola non si cancella nessun dato: i "delete" qui dentro stanno nelle
-- funzioni e servono ai comandi di annullo della regia.

-- ================================================================== Squizz

alter table public.squizz_stato add column extra smallint check (extra between 0 and 60);
comment on column public.squizz_stato.extra is 'Quante domande fuori serie restano (brani extra, misto o videogiochi); null = serie normale dell''anno.';
alter table public.squizz_stato drop constraint squizz_stato_anno_check;
alter table public.squizz_stato add constraint squizz_stato_anno_check check (anno in (0, 1) or anno between 1989 and 2000);
comment on column public.squizz_stato.anno is 'Anno in gioco; 0 = misto, con le domande avanzate di tutti gli anni; 1 = colonne sonore dei videogiochi, senza punti.';
alter table public.squizz_round add column anno_vero smallint;
comment on column public.squizz_round.anno_vero is 'Solo nel misto (anno 0): l''anno da cui arriva la domanda.';

alter table public.squizz_round drop constraint squizz_round_tipo_check;
alter table public.squizz_round add constraint squizz_round_tipo_check check (tipo in ('domanda', 'prezzo', 'brano', 'videogioco'));

-- Più brani di scorta per anno: fino a trenta, dalla posizione 31, dal migliore in giù. Le posizioni vuote si saltano.
alter table bozze.squizz_brani drop constraint squizz_brani_posizione_check;
alter table bozze.squizz_brani add constraint squizz_brani_posizione_check
  check (posizione in (4, 9, 14, 19, 24) or posizione between 31 and 60);
create table bozze.squizz_videogiochi (
  id int generated always as identity primary key,
  posizione smallint not null unique check (posizione > 0),
  gioco text not null,
  brano text,
  anno smallint,
  alternative text[] not null check (cardinality(alternative) = 3),
  file text not null unique check (file ~ '^[0-9a-f]{8}\.mp3$'),
  durata_s smallint not null default 20,
  fonte text,
  verificato boolean not null default false
);
alter table bozze.squizz_videogiochi enable row level security;
revoke all on bozze.squizz_videogiochi from anon, authenticated;
grant select, insert, update, delete on bozze.squizz_videogiochi to service_role;

-- Le immagini dei prezzi pesano: stanno fuori dal round e ogni schermo le legge una volta sola.
alter table bozze.houston_prezzi add column immagine text check (char_length(immagine) < 6000 and immagine like 'data:image/png;base64,%');
create table public.squizz_immagini (
  round_id bigint primary key references public.squizz_round (id) on delete cascade,
  immagine text not null
);
alter table public.squizz_immagini enable row level security;
revoke all on public.squizz_immagini from anon, authenticated;
grant select on public.squizz_immagini to authenticated;
create policy "membri leggono le immagini" on public.squizz_immagini for select to authenticated using ((select private.e_membro()));

create function private.squizz_usata(a int, t text, q int) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.squizz_round r where coalesce(r.anno_vero, r.anno) = a and r.tipo = t and r.usata = q);
$$;

-- Apre il round alla posizione p con la riga (anno a, posizione q, tipo t) del materiale.
create function private.squizz_crea(s public.squizz_stato, p int, a int, q int, t text) returns void
language plpgsql set search_path = '' as $$
declare
  d bozze.squizz_domande;
  h bozze.houston_prezzi;
  b bozze.squizz_brani;
  v bozze.squizz_videogiochi;
  testi text[];
  ordine int[];
  nuovo bigint;
  parte timestamptz := clock_timestamp() + interval '2.5 seconds';
  altro_anno smallint := nullif(a, s.anno);
begin
  if t = 'prezzo' then
    select * into h from bozze.houston_prezzi x where x.anno = a and x.posizione = q and not x.riserva limit 1;
    -- Il prezzo si scrive a mano: cinque secondi in più.
    insert into public.squizz_round (anno, anno_vero, posizione, usata, tipo, testo, inizia_il, scade_il)
    values (s.anno, altro_anno, p, q, t, h.oggetto, parte, parte + make_interval(secs => s.tempo_s + 5)) returning id into nuovo;
    insert into private.squizz_soluzioni (round_id, valore, tolleranza_perc, soluzione)
    values (nuovo, h.prezzo_lire, h.tolleranza_perc, h.prezzo_lire::text);
    insert into public.squizz_immagini (round_id, immagine) select nuovo, h.immagine where h.immagine is not null;
    return;
  end if;

  select array_agg(g order by random()) into ordine from generate_series(1, 4) g;
  if t = 'videogioco' then
    select * into v from bozze.squizz_videogiochi x where x.posizione = q;
    testi := v.gioco || v.alternative;
  elsif t = 'brano' then
    select * into b from bozze.squizz_brani x where x.anno = a and x.posizione = q;
    -- La giusta si scrive come le sbagliate ("Artista - Titolo" oppure "Sigla di ..."), e senza parentesi: il formato
    -- non deve tradirla.
    testi := case when b.alternative[1] ilike 'sigla %' then 'Sigla di ' || split_part(b.titolo, ' - ', 1)
                  else b.artista || ' - ' || b.titolo end || b.alternative;
    select array_agg(btrim(regexp_replace(x, '\s*\([^)]*\)', '', 'g')) order by n) into testi from unnest(testi) with ordinality u(x, n);
  else
    select * into d from bozze.squizz_domande x where x.anno = a and x.posizione = q;
    testi := array[d.giusta, d.plausibile, d.ignorante, d.goliardica];
  end if;
  insert into public.squizz_round (anno, anno_vero, posizione, usata, tipo, testo, opzioni, file, inizia_il, scade_il)
  values (s.anno, altro_anno, p, q, t, case t when 'brano' then 'Che canzone è?' when 'videogioco' then 'Che videogioco è?' else d.domanda end,
          array(select testi[o] from unnest(ordine) with ordinality u(o, n) order by n), case t when 'brano' then b.file when 'videogioco' then v.file end,
          parte, parte + make_interval(secs => s.tempo_s)) returning id into nuovo;
  insert into private.squizz_soluzioni (round_id, giusta, soluzione) values (nuovo, array_position(ordine, 1), testi[1]);
end;
$$;

-- Apre la prossima domanda. Restituisce falso se non ce ne sono più.
create or replace function private.squizz_apri(s public.squizz_stato) returns boolean
language plpgsql set search_path = '' as $$
declare
  p int;
  q int;
  m record;
begin
  if s.anno = 0 then
    -- Misto: riserve, brani di scorta e ciò che è avanzato dagli anni già passati. Prima si sorteggia il tipo, poi la domanda.
    with limite as (
      select coalesce(max(r.anno), 0) as anno from public.squizz_round r where r.anno > 1989
    ), avanzi as (
      select x.anno, x.posizione, 'domanda' as tipo from bozze.squizz_domande x, limite l where x.anno > 1989 and (x.posizione > 25 or x.anno < l.anno)
      union all
      select x.anno, x.posizione, 'prezzo' from bozze.houston_prezzi x, limite l where x.posizione is not null and not x.riserva and x.anno < l.anno
      union all
      select x.anno, x.posizione, 'brano' from bozze.squizz_brani x, limite l where s.brani_pronti and (x.posizione > 30 or x.anno < l.anno)
    ), liberi as (
      select * from avanzi x where not private.squizz_usata(x.anno, x.tipo, x.posizione)
    ), sorte as (
      select tipo from (select distinct tipo from liberi) t order by random() limit 1
    )
    select l.* into m from liberi l join sorte using (tipo) order by random() limit 1;
    if not found then return false; end if;
    select coalesce(max(r.posizione), 0) + 1 into p from public.squizz_round r where r.anno = 0;
    perform private.squizz_crea(s, p, m.anno, m.posizione, m.tipo);
    return true;
  end if;

  if s.anno = 1 then
    -- Colonne sonore dei videogiochi, dalla più facile.
    select x.posizione into q from bozze.squizz_videogiochi x
    where s.brani_pronti and not private.squizz_usata(1, 'videogioco', x.posizione) order by x.posizione limit 1;
    if q is null then return false; end if;
    select coalesce(max(r.posizione), 0) + 1 into p from public.squizz_round r where r.anno = 1;
    perform private.squizz_crea(s, p, 1, q, 'videogioco');
    return true;
  end if;

  for p in
    select g from generate_series(case when s.extra is null then 1 else 31 end, case when s.extra is null then s.quante else 60 end) g
    where not exists (select 1 from public.squizz_round r where r.anno = s.anno and r.posizione = g)
    order by g
  loop
    if not private.squizz_usata(s.anno, 'prezzo', p)
       and exists (select 1 from bozze.houston_prezzi x where x.anno = s.anno and x.posizione = p and not x.riserva) then
      perform private.squizz_crea(s, p, s.anno, p, 'prezzo');
      return true;
    end if;
    if s.brani_pronti and not private.squizz_usata(s.anno, 'brano', p)
       and exists (select 1 from bozze.squizz_brani x where x.anno = s.anno and x.posizione = p) then
      perform private.squizz_crea(s, p, s.anno, p, 'brano');
      return true;
    end if;
    -- Le posizioni oltre la 30 sono solo brani di scorta: niente domande al loro posto.
    continue when p > 30;
    -- La domanda di quella posizione, altrimenti una riserva: le posizioni oltre la 25 e le domande coperte da un prezzo.
    select x.posizione into q from bozze.squizz_domande x
    where x.anno = s.anno and not private.squizz_usata(s.anno, 'domanda', x.posizione)
      and (x.posizione = p or x.posizione > 25
           or exists (select 1 from bozze.houston_prezzi y where y.anno = s.anno and y.posizione = x.posizione and not y.riserva))
    order by x.posizione <> p, x.posizione limit 1;
    continue when q is null;
    perform private.squizz_crea(s, p, s.anno, q, 'domanda');
    return true;
  end loop;
  return false;
end;
$$;

-- In classifica generale entra il piazzamento dell'anno: 6, 5, 4, 3 e 2 ai primi cinque, 1 a chi ha giocato.
-- Si rifà a ogni domanda chiusa, annullata o rimessa: un anno lasciato a metà vale per com'è rimasto.
create function private.squizz_punti_anno(a int) returns void
language sql set search_path = '' as $$
  with somme as (
    select (e ->> 'p')::uuid as chi, sum((e ->> 'punti')::int) as fatti, count(*) filter (where (e ->> 'ok')::boolean) as giuste
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and a not in (1, 1989) group by 1
  ), posti as (
    select chi, fatti, rank() over (order by fatti desc, giuste desc)::int as posto from somme
  ), nuovi as (
    select chi, posto, case when fatti > 0 then coalesce((array[6, 5, 4, 3, 2])[posto], 1) else 1 end as valgono from posti
  ), via as (
    delete from public.punti x where x.gioco = 'squizz' and x.riferimento = 'anno:' || a and x.profilo_id not in (select chi from nuovi)
  )
  insert into public.punti as x (profilo_id, punti, gioco, motivo, riferimento)
  select chi, valgono, 'squizz', 'Squizz ' || case a when 0 then 'misto' else a::text end || ', posto ' || posto, 'anno:' || a from nuovi
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (x.punti, x.motivo) is distinct from (excluded.punti, excluded.motivo);
$$;

-- Dentro l'anno: 6 a chi indovina, più 4, 3, 2 e 1 ai quattro più veloci. Nei prezzi il bonus va ai quattro più vicini,
-- anche fuori tolleranza. Il 1989 (anno zero) e i videogiochi si giocano senza punti.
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
  set stato = 'chiuso', giusta = sol.giusta, soluzione = sol.soluzione, esiti = e where id = r.id;
  perform private.squizz_punti_anno(r.anno);
end;
$$;

create or replace function private.squizz_avanza() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.squizz_stato;
  r public.squizz_round;
  ora timestamptz;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  -- Dieci telefoni possono chiamarla insieme: lavora il primo, gli altri escono subito.
  select * into s from public.squizz_stato where id = 1 for update skip locked;
  if not found then return; end if;
  ora := clock_timestamp();
  -- "for update": se una risposta sta entrando, si aspetta che sia registrata prima di fare i conti.
  select * into r from public.squizz_round where stato = 'aperto' order by id desc limit 1 for update;
  if found then
    -- 1,2 secondi di tolleranza per le risposte ancora in viaggio.
    if ora >= r.scade_il + interval '1.2 seconds' then
      perform private.squizz_chiudi(r);
      update public.squizz_stato set prossimo_il = ora + make_interval(secs => greatest(0, s.pausa_s - 2.5)) where id = 1;
    end if;
  elsif s.attivo and s.anno is not null and ora >= coalesce(s.prossimo_il, ora) then
    -- Misto e videogiochi non hanno una serie normale: finite le domande chieste, si fermano.
    if coalesce(s.extra, case when s.anno in (0, 1) then 0 end) = 0 or not private.squizz_apri(s) then
      update public.squizz_stato set attivo = false, prossimo_il = null, extra = null where id = 1;
    else
      update public.squizz_stato set extra = s.extra - 1 where id = 1 and s.extra is not null;
    end if;
  end if;
end;
$$;

create or replace function private.squizz_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.squizz_stato where id = 1 for update;
  if azione = 'avvia' then
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint,
      quante = coalesce((valori ->> 'quante')::smallint, quante),
      tempo_s = coalesce((valori ->> 'tempo_s')::smallint, tempo_s),
      pausa_s = coalesce((valori ->> 'pausa_s')::smallint, pausa_s),
      attivo = true, prossimo_il = clock_timestamp(), extra = null
    where id = 1;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione = 'altri_brani' then
    -- Se il gioco piace: altri brani dell'anno, dopo o al posto delle domande normali, che restano dov'erano.
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint, extra = (valori ->> 'quanti')::smallint, attivo = true, prossimo_il = clock_timestamp()
    where id = 1 and brani_pronti;
    if not found then raise exception 'La TV non ha gli estratti'; end if;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione = 'misto' then
    -- Domande a caso da tutti gli anni, tra quelle avanzate. L'anno in corso della serata non cambia.
    update public.squizz_stato set anno = 0, extra = (valori ->> 'quanti')::smallint, attivo = true, prossimo_il = clock_timestamp() where id = 1;
    update public.serata set modulo = 'squizz' where id = 1;
  elsif azione = 'videogiochi' then
    -- Solo per divertimento: niente punti e niente classifica generale.
    update public.squizz_stato set anno = 1, extra = (valori ->> 'quanti')::smallint, attivo = true, prossimo_il = clock_timestamp()
    where id = 1 and brani_pronti;
    if not found then raise exception 'La TV non ha gli estratti'; end if;
    update public.serata set modulo = 'squizz' where id = 1;
  elsif azione = 'tempi' then
    update public.squizz_stato set
      quante = coalesce((valori ->> 'quante')::smallint, quante),
      tempo_s = coalesce((valori ->> 'tempo_s')::smallint, tempo_s),
      pausa_s = coalesce((valori ->> 'pausa_s')::smallint, pausa_s) where id = 1;
  elsif azione = 'ferma' then
    -- La domanda aperta finisce normalmente; la prossima parte solo con "riprendi".
    update public.squizz_stato set attivo = false where id = 1;
  elsif azione = 'riprendi' then
    update public.squizz_stato set attivo = true, prossimo_il = clock_timestamp() where id = 1 and anno is not null;
    update public.serata set modulo = 'squizz' where id = 1 and modulo <> 'squizz';
  elsif azione = 'piu_tempo' then
    update public.squizz_round set scade_il = scade_il + interval '5 seconds' where stato = 'aperto' and scade_il > clock_timestamp();
  elsif azione = 'avanti' then
    -- Domanda aperta: si chiude subito con le risposte arrivate. Altrimenti si salta la pausa.
    update public.squizz_round set scade_il = greatest(inizia_il, least(scade_il, clock_timestamp())) where stato = 'aperto';
    if not found then
      update public.squizz_stato set prossimo_il = clock_timestamp() where id = 1 and attivo;
    end if;
  elsif azione in ('annulla', 'ripristina') then
    -- Un errore può saltare fuori anche dopo: vale per qualunque domanda già uscita, e ci si può ripensare.
    -- Risposte e soluzione restano in private, quindi il ripristino rifà gli stessi conti.
    select * into r from public.squizz_round x
    where x.anno = (valori ->> 'anno')::smallint and x.posizione = (valori ->> 'posizione')::smallint
      and (x.stato = 'annullato') = (azione = 'ripristina') for update;
    if not found then return; end if;
    if azione = 'annulla' then
      update public.squizz_round set stato = 'annullato', giusta = null, soluzione = null, esiti = null where id = r.id;
      perform private.squizz_punti_anno(r.anno);
    else
      perform private.squizz_chiudi(r);
    end if;
    if exists (select 1 from public.squizz_round x where x.id > r.id) then
      update public.serata set
        annuncio = case when r.posizione > 30 and r.anno > 1 then 'Brano extra ' || r.posizione - 30 else 'Domanda ' || r.posizione end
          || case r.anno when 0 then ' del misto' when 1 then ' sui videogiochi' else ' del ' || r.anno end
          || case azione when 'annulla' then ': non vale' else ': vale di nuovo' end,
        annuncio_scade_il = clock_timestamp() + interval '15 seconds' where id = 1;
    elsif azione = 'annulla' then
      update public.squizz_stato set prossimo_il = clock_timestamp() + interval '2 seconds' where id = 1 and attivo;
    end if;
  elsif azione = 'azzera' then
    -- Rigioca un anno da capo (di solito dopo le prove): via domande fatte e punti di quell'anno.
    delete from public.squizz_round x where x.anno = (valori ->> 'anno')::smallint;
    perform private.squizz_punti_anno((valori ->> 'anno')::int);
    update public.squizz_stato set attivo = false, prossimo_il = null, extra = null where id = 1;
  elsif azione = 'brani' then
    update public.squizz_stato set brani_pronti = (valori ->> 'pronti')::boolean where id = 1;
  elsif azione = 'immagini' then
    -- Carica i disegni dei prezzi: {"<id del prezzo>": "data:image/png;base64,..."}.
    update bozze.houston_prezzi h set immagine = i.value from jsonb_each_text(valori) i where h.id = i.key::int;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Per la regia: quanti brani di scorta restano, per anno. Alla voce 1 i videogiochi. Solo numeri, niente titoli.
create function private.squizz_scorte() returns table (anno int, restano int)
language sql stable security definer set search_path = '' as $$
  select x.anno::int, count(*)::int from bozze.squizz_brani x
  where private.e_staff() and x.posizione > 30 and not private.squizz_usata(x.anno, 'brano', x.posizione) group by x.anno
  union all
  select 1, count(*)::int from bozze.squizz_videogiochi x where private.e_staff() and not private.squizz_usata(1, 'videogioco', x.posizione);
$$;
create function public.squizz_scorte() returns table (anno int, restano int)
language sql stable set search_path = '' as $$ select * from private.squizz_scorte(); $$;

-- ================================================================== gadget e lire

create table public.gadget (
  id smallint primary key,
  nome text not null,
  etichetta text not null,
  destinazione text not null check (destinazione in ('rota', 'asta', 'podio')),
  vinto_da uuid references public.profili (id) on delete set null,
  vinto_con text check (vinto_con in ('rota', 'asta', 'podio', 'regia')),
  vinto_il timestamptz
);
create index gadget_vinto_da_idx on public.gadget (vinto_da);
comment on table public.gadget is 'I 18 premi stampati in 3D, uno per riga. I nomi si caricano a parte: non stanno nel repository.';

create table public.lire (
  id bigint generated always as identity primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  lire int not null,
  motivo text not null check (char_length(motivo) <= 120),
  riferimento text,
  creato_il timestamptz not null default now(),
  unique (profilo_id, riferimento)
);

-- ================================================================== Sacra Rota

create table public.rota_penitenze (
  id smallint generated always as identity primary key,
  testo text not null,
  attiva boolean not null default true,
  uscita_il timestamptz
);

create table public.rota_stato (
  id smallint primary key default 1 check (id = 1),
  libera boolean not null default false,
  probabilita smallint[] not null default '{25,45,100}',
  punti smallint not null default 3,
  ruba smallint not null default 2,
  lire int not null default 50000,
  pausa_libera_min smallint not null default 5
);
comment on column public.rota_stato.probabilita is 'Probabilità del gadget al primo, secondo e terzo giro del turno. La lunghezza è il numero di giri.';
insert into public.rota_stato (id) values (1);

create table public.rota_turni (
  id bigint generated always as identity primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  anno smallint,
  libera boolean not null default false,
  aperto boolean not null default true,
  creato_il timestamptz not null default now()
);
create unique index rota_un_turno_aperto on public.rota_turni (aperto) where aperto;
create index rota_turni_profilo_idx on public.rota_turni (profilo_id);

create table public.rota_giri (
  id bigint generated always as identity primary key,
  turno_id bigint not null references public.rota_turni (id) on delete cascade,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  richiesta uuid not null unique,
  numero smallint not null,
  spicchio smallint not null check (spicchio between 1 and 12),
  esito text not null check (esito in ('gadget', 'penitenza', 'piu', 'meno', 'scarica', 'ruba', 'lire', 'niente')),
  forza real not null default 0.5 check (forza between 0 and 1),
  lanciato_il timestamptz not null default clock_timestamp(),
  -- Prima di quest'ora la ruota gira: gli schermi non svelano l'esito.
  fermo_il timestamptz not null default clock_timestamp() + interval '8 seconds',
  testo text,
  gadget_id smallint references public.gadget (id) on delete set null,
  -- Chi fa la penitenza, o a chi si rubano i punti. Con scaricabarile e ruba è vuoto finché chi ha girato non sceglie.
  tocca_a uuid references public.profili (id) on delete set null,
  annullato boolean not null default false
);
create index rota_giri_turno_idx on public.rota_giri (turno_id);
create index rota_giri_profilo_idx on public.rota_giri (profilo_id);
create index rota_giri_tocca_idx on public.rota_giri (tocca_a);
create index rota_giri_gadget_idx on public.rota_giri (gadget_id);

-- Ordine degli spicchi, in senso orario dall'alto. Lo stesso elenco sta in src/moduli/rota/motore.ts.
create function private.rota_spicchi() returns text[]
language sql immutable set search_path = '' as $$
  select array['gadget', 'penitenza', 'piu', 'gadget', 'penitenza', 'ruba', 'gadget', 'scarica', 'lire', 'gadget', 'penitenza', 'meno'];
$$;

create function private.rota_penitenza() returns text
language sql set search_path = '' as $$
  update public.rota_penitenze set uscita_il = clock_timestamp()
  where id = (select id from public.rota_penitenze where attiva order by uscita_il nulls first, random() limit 1)
  returning testo;
$$;

-- Di chi è il turno a fine anno: l'ultimo di quell'anno tra chi non ha ancora vinto un gadget alla Rota.
create function private.rota_prossimo(a int) returns uuid
language sql stable set search_path = '' as $$
  select (e ->> 'p')::uuid
  from public.squizz_round r, jsonb_array_elements(r.esiti) e
  where r.anno = a and r.stato = 'chiuso'
    and not exists (select 1 from public.gadget g where g.vinto_da = (e ->> 'p')::uuid and g.vinto_con = 'rota')
  group by 1 order by sum((e ->> 'punti')::int), count(*) filter (where (e ->> 'ok')::boolean), random() limit 1;
$$;

create function private.rota_lancia(chi uuid, richiesta uuid, forza real) returns void
language plpgsql set search_path = '' as $$
declare
  s public.rota_stato;
  t public.rota_turni;
  g public.rota_giri;
  n int;
  sp int;
  e text;
  premio smallint;
  prob int := 0;
begin
  select * into s from public.rota_stato where id = 1 for update;
  -- La stessa leva mandata due volte dalla rete vale una volta sola.
  if exists (select 1 from public.rota_giri x where x.richiesta = rota_lancia.richiesta) then return; end if;
  select * into g from public.rota_giri where not annullato order by id desc limit 1;
  if found and clock_timestamp() < g.fermo_il + interval '1 second' then raise exception 'La Rota sta ancora girando'; end if;
  if found and g.tocca_a is null and g.esito in ('scarica', 'ruba') then raise exception 'Prima va scelta la vittima del giro di prima'; end if;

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

  select count(*) + 1 into n from public.rota_giri x where x.turno_id = t.id and not x.annullato;
  if t.libera then
    -- Senza gadget in palio: i loro spicchi non danno niente.
    sp := 1 + floor(random() * 12)::int;
  else
    select id into premio from public.gadget where destinazione = 'rota' and vinto_da is null order by random() limit 1;
    if premio is not null then prob := s.probabilita[least(n, cardinality(s.probabilita))]; end if;
    select x.o into sp from unnest(private.rota_spicchi()) with ordinality x(nome, o)
    where (x.nome = 'gadget') = (random() * 100 < prob) order by random() limit 1;
  end if;
  e := (private.rota_spicchi())[sp];
  if e = 'gadget' and t.libera then e := 'niente'; end if;

  insert into public.rota_giri (turno_id, profilo_id, richiesta, numero, spicchio, esito, forza, testo, gadget_id, tocca_a)
  values (t.id, chi, rota_lancia.richiesta, n, sp, e, least(1, greatest(0, coalesce(forza, 0.5))),
          case when e in ('penitenza', 'scarica') then private.rota_penitenza() end,
          case when e = 'gadget' then premio end, case when e = 'penitenza' then chi end) returning * into g;
  if e = 'gadget' then
    update public.gadget set vinto_da = chi, vinto_con = 'rota', vinto_il = clock_timestamp() where id = premio;
  elsif e in ('piu', 'meno') then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento)
    values (chi, case e when 'piu' then s.punti else -s.punti end, 'rota', 'Sacra Rota', 'giro:' || g.id);
  elsif e = 'lire' then
    insert into public.lire (profilo_id, lire, motivo, riferimento) values (chi, s.lire, 'Sacra Rota', 'giro:' || g.id);
  end if;
  if t.libera or premio is null or e = 'gadget' or n >= cardinality(s.probabilita) then
    update public.rota_turni set aperto = false where id = t.id;
  end if;
end;
$$;

create function private.rota_gira(richiesta uuid, forza real) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  if (select modulo from public.serata where id = 1) <> 'rota' then raise exception 'La Rota non è in onda'; end if;
  perform private.rota_lancia((select auth.uid()), richiesta, forza);
end;
$$;

-- Dopo "ruba" o "scaricabarile": chi ha girato (o la regia per lui) sceglie la vittima.
create function private.rota_scegli(giro bigint, vittima uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.rota_giri;
  quanti int := (select ruba from public.rota_stato where id = 1);
begin
  select * into g from public.rota_giri where id = giro for update;
  if not found or (g.profilo_id <> (select auth.uid()) and not private.e_staff()) then raise exception 'Non tocca a te scegliere'; end if;
  if g.annullato or g.esito not in ('scarica', 'ruba') or g.tocca_a is not null then return; end if;
  if vittima = g.profilo_id or not exists (select 1 from public.profili where id = vittima) then raise exception 'Scegli qualcun altro'; end if;
  update public.rota_giri set tocca_a = vittima where id = giro;
  if g.esito = 'ruba' then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento) values
      (g.profilo_id, quanti, 'rota', 'Sacra Rota: furto', 'giro:' || g.id),
      (vittima, -quanti, 'rota', 'Sacra Rota: derubato', 'giro:' || g.id);
  end if;
end;
$$;

create function private.rota_regia(azione text, valori jsonb) returns void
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
    update public.gadget set vinto_da = null, vinto_con = null, vinto_il = null where id = g.gadget_id and vinto_da = g.profilo_id;
    -- Il giro annullato si rifà, se nel frattempo non è iniziato il turno di un altro.
    if not exists (select 1 from public.rota_turni where aperto) then
      update public.rota_turni t set aperto = true where t.id = g.turno_id and not t.libera and t.id = (select max(id) from public.rota_turni);
    end if;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- ================================================================== asta

create table public.asta_stato (
  id smallint primary key default 1 check (id = 1),
  prima_s smallint not null default 20 check (prima_s between 5 and 120),
  rilancio_s smallint not null default 10 check (rilancio_s between 5 and 60),
  base int not null default 10000,
  passo int not null default 1000,
  preset int[] not null default '{5000,10000,50000}',
  lire_base int not null default 100000,
  lire_per_punto int not null default 2000,
  un_lotto_a_testa boolean not null default true
);
insert into public.asta_stato (id) values (1);

create table public.asta_lotti (
  id bigint generated always as identity primary key,
  gadget_id smallint not null references public.gadget (id),
  stato text not null default 'aperto' check (stato in ('aperto', 'sospeso', 'venduto', 'invenduto', 'annullato')),
  offerta int,
  migliore uuid references public.profili (id) on delete set null,
  -- Tutte le puntate, dalla prima all'ultima: [{p, lire, il}]. Così un solo messaggio aggiorna ogni schermo.
  offerte jsonb not null default '[]',
  scade_il timestamptz not null,
  creato_il timestamptz not null default now()
);
create unique index asta_un_lotto_in_corso on public.asta_lotti ((true)) where stato in ('aperto', 'sospeso');
create index asta_lotti_gadget_idx on public.asta_lotti (gadget_id);
create index asta_lotti_migliore_idx on public.asta_lotti (migliore);

-- Quante lire ha ognuno: fondo uguale per tutti, più i punti in classifica, più la Sacra Rota, meno i lotti vinti.
create view public.portafogli with (security_invoker = true) as
select p.id as profilo_id, p.nome,
       (s.lire_base
        + s.lire_per_punto * greatest(0, (select coalesce(sum(x.punti), 0) from public.punti x where x.profilo_id = p.id))
        + (select coalesce(sum(x.lire), 0) from public.lire x where x.profilo_id = p.id)
        - (select coalesce(sum(x.offerta), 0) from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto'))::int as lire,
       exists (select 1 from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto') as ha_vinto
from public.profili p cross join public.asta_stato s;

create function private.asta_offri(lotto bigint, lire int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
  s public.asta_stato;
  io uuid := (select auth.uid());
  w record;
  minimo int;
  ora timestamptz;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into l from public.asta_lotti where id = lotto for update;
  ora := clock_timestamp();
  select * into s from public.asta_stato where id = 1;
  -- La stessa offerta rimandata dalla rete.
  if l.migliore = io and l.offerta = asta_offri.lire then return jsonb_build_object('ok', true); end if;
  -- 0,8 secondi di tolleranza per le offerte ancora in viaggio.
  if l.id is null or l.stato <> 'aperto' or ora > l.scade_il + interval '0.8 seconds' then return jsonb_build_object('no', 'Troppo tardi'); end if;
  if l.migliore = io then return jsonb_build_object('no', 'Sei già in testa'); end if;
  minimo := case when l.offerta is null then s.base else l.offerta + s.passo end;
  if coalesce(asta_offri.lire, 0) < minimo then return jsonb_build_object('no', 'Serve almeno', 'minimo', minimo); end if;
  select p.lire, p.ha_vinto into w from public.portafogli p where p.profilo_id = io;
  if s.un_lotto_a_testa and w.ha_vinto then return jsonb_build_object('no', 'Hai già vinto un lotto'); end if;
  if asta_offri.lire > w.lire then return jsonb_build_object('no', 'Non hai abbastanza lire'); end if;
  update public.asta_lotti set offerta = asta_offri.lire, migliore = io,
    offerte = offerte || jsonb_build_object('p', io, 'lire', asta_offri.lire, 'il', ora),
    scade_il = ora + make_interval(secs => s.rilancio_s) where id = lotto;
  return jsonb_build_object('ok', true);
end;
$$;

create function private.asta_avanza() returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into l from public.asta_lotti where stato = 'aperto' for update skip locked;
  if not found or clock_timestamp() < l.scade_il + interval '0.8 seconds' then return; end if;
  update public.asta_lotti set stato = case when migliore is null then 'invenduto' else 'venduto' end where id = l.id;
  if l.migliore is not null then
    update public.gadget set vinto_da = l.migliore, vinto_con = 'asta', vinto_il = clock_timestamp() where id = l.gadget_id;
  end if;
end;
$$;

create function private.asta_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.asta_stato;
  l public.asta_lotti;
  premio smallint := (valori ->> 'gadget_id')::smallint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.asta_stato where id = 1 for update;
  select * into l from public.asta_lotti where stato in ('aperto', 'sospeso') for update;
  if azione = 'apri' then
    if l.id is not null then raise exception 'C''è già un lotto in corso'; end if;
    -- A caso tra quelli rimasti; chi è andato a vuoto torna in fondo.
    select g.id into premio from public.gadget g
    where g.vinto_da is null and (g.id = premio or (premio is null and g.destinazione = 'asta'))
    order by (select count(*) from public.asta_lotti x where x.gadget_id = g.id and x.stato = 'invenduto'), random() limit 1;
    if premio is null then raise exception 'Non ci sono altri lotti'; end if;
    insert into public.asta_lotti (gadget_id, scade_il) values (premio, clock_timestamp() + make_interval(secs => s.prima_s + 3));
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
    if found then update public.gadget set vinto_da = null, vinto_con = null, vinto_il = null where id = l.gadget_id; end if;
  elsif azione = 'imposta' then
    update public.asta_stato set
      prima_s = coalesce((valori ->> 'prima_s')::smallint, prima_s), rilancio_s = coalesce((valori ->> 'rilancio_s')::smallint, rilancio_s),
      un_lotto_a_testa = coalesce((valori ->> 'un_lotto_a_testa')::boolean, un_lotto_a_testa) where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Se la regia manda in onda altro, il lotto aperto si ferma e aspetta "riprendi".
create function private.asta_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.asta_lotti set stato = 'sospeso' where stato = 'aperto';
  return null;
end;
$$;
create trigger asta_pausa after update of modulo on public.serata
for each row when (old.modulo = 'asta' and new.modulo <> 'asta') execute function private.asta_pausa();

-- ================================================================== missioni

create table public.missioni_stato (
  id smallint primary key default 1 check (id = 1),
  attive boolean not null default false,
  pausa boolean not null default false,
  chiusura_il timestamptz not null default '2026-12-31 23:15:00+01',
  a_testa smallint not null default 2,
  cambi smallint not null default 1,
  punti_riuscita smallint not null default 3,
  punti_sgamata smallint not null default 2,
  penali smallint[] not null default '{1,2}',
  contesta_min smallint not null default 10,
  voto_s smallint not null default 60
);
comment on column public.missioni_stato.penali is 'Punti tolti alla prima, seconda... accusa infondata. La lunghezza è anche il numero di errori concessi.';
insert into public.missioni_stato (id) values (1);

create table public.missioni (
  id bigint generated always as identity primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  origine smallint not null unique,
  difficolta smallint not null,
  titolo text not null,
  testo text not null,
  riuscita text not null,
  stato text not null default 'in_corso' check (stato in ('in_corso', 'da_confermare', 'riuscita', 'bruciata', 'cambiata', 'fallita')),
  -- Com'era prima di essere bruciata, per poter tornare indietro.
  prima text,
  valida boolean not null default true,
  testimone_id uuid references public.profili (id) on delete set null,
  creata_il timestamptz not null default clock_timestamp(),
  chiusa_il timestamptz,
  svelata_il timestamptz
);
create index missioni_profilo_idx on public.missioni (profilo_id);
create index missioni_testimone_idx on public.missioni (testimone_id);

create table public.missioni_accuse (
  id bigint generated always as identity primary key,
  missione_id bigint not null references public.missioni (id) on delete cascade,
  da uuid not null references public.profili (id) on delete cascade,
  a uuid not null references public.profili (id) on delete cascade,
  frase text not null check (char_length(frase) between 1 and 200),
  stato text not null default 'in_attesa' check (stato in ('in_attesa', 'giusta', 'sbagliata')),
  creata_il timestamptz not null default clock_timestamp()
);
create index missioni_accuse_missione_idx on public.missioni_accuse (missione_id);
create index missioni_accuse_da_idx on public.missioni_accuse (da);
create index missioni_accuse_a_idx on public.missioni_accuse (a);

-- Accolta vuol dire che la missione non vale: non era riuscita, oppure l'accusa indicata era giusta.
create table public.missioni_contestazioni (
  id bigint generated always as identity primary key,
  missione_id bigint not null references public.missioni (id) on delete cascade,
  accusa_id bigint references public.missioni_accuse (id) on delete cascade,
  da uuid not null references public.profili (id) on delete cascade,
  frase text not null check (char_length(frase) between 1 and 200),
  stato text not null default 'aperta' check (stato in ('aperta', 'al_voto', 'accolta', 'respinta')),
  voti jsonb not null default '{}',
  voto_scade_il timestamptz,
  creata_il timestamptz not null default clock_timestamp()
);
create index missioni_contestazioni_missione_idx on public.missioni_contestazioni (missione_id);
create index missioni_contestazioni_accusa_idx on public.missioni_contestazioni (accusa_id);
create index missioni_contestazioni_da_idx on public.missioni_contestazioni (da);

-- Ogni decisione della regia, con la fotografia di com'era prima: si annulla rimettendo quella.
create table public.missioni_decisioni (
  id bigint generated always as identity primary key,
  testo text not null,
  prima jsonb not null,
  annullata boolean not null default false,
  creata_il timestamptz not null default clock_timestamp()
);

-- Rifà da capo i punti delle missioni: così ogni ripensamento torna da solo.
create function private.missioni_punti() returns void
language sql set search_path = '' as $$
  with giusti as (
    select m.profilo_id as chi, s.punti_riuscita::int as punti, 'Missione riuscita' as motivo, 'missione:' || m.id as rif
    from public.missioni m, public.missioni_stato s where m.stato = 'riuscita' and m.valida
    union all
    select a.da, s.punti_sgamata, 'Missione sgamata', 'accusa:' || a.id
    from public.missioni_accuse a, public.missioni_stato s where a.stato = 'giusta'
    union all
    select a.da, -s.penali[least(a.n, cardinality(s.penali))], 'Accusa infondata', 'accusa:' || a.id
    from (select x.da, x.id, row_number() over (partition by x.da order by x.id)::int as n from public.missioni_accuse x where x.stato = 'sbagliata') a,
         public.missioni_stato s
  ), via as (
    delete from public.punti p where p.gioco = 'missioni' and not exists (select 1 from giusti g where g.chi = p.profilo_id and g.rif = p.riferimento)
  )
  insert into public.punti as p (profilo_id, punti, gioco, motivo, riferimento)
  select chi, punti, 'missioni', motivo, rif from giusti
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (p.punti, p.motivo) is distinct from (excluded.punti, excluded.motivo);
$$;

-- Dà una missione a chi non ne ha una aperta e ne deve ancora fare. "gratis" la dà comunque.
create function private.missioni_assegna(chi uuid, gratis boolean default false) returns void
language plpgsql set search_path = '' as $$
declare
  s public.missioni_stato;
  fatte int;
  lettore boolean;
begin
  select * into s from public.missioni_stato where id = 1;
  if exists (select 1 from public.missioni where profilo_id = chi and stato in ('in_corso', 'da_confermare')) then return; end if;
  select count(*) into fatte from public.missioni where profilo_id = chi and stato in ('riuscita', 'bruciata', 'fallita');
  if not gratis and (not s.attive or fatte >= s.a_testa or clock_timestamp() > s.chiusura_il) then return; end if;
  -- Chi ha preparato la festa ha già letto alcune missioni: quelle toccano solo a lui, le altre mai.
  select p.slug = coalesce((select valore from public.impostazioni where chiave = 'lettore_missioni'), 'mirko') into lettore from public.profili p where p.id = chi;
  insert into public.missioni (profilo_id, origine, difficolta, titolo, testo, riuscita)
  select chi, b.id, b.difficolta, b.titolo, b.testo, b.riuscita from bozze.missioni b
  where b.attiva and b.vista_da_mirko = lettore and not exists (select 1 from public.missioni m where m.origine = b.id)
  order by abs(b.difficolta - least(2, fatte + 1)), random() limit 1;
end;
$$;

create function private.missioni_brucia(m bigint) returns void
language sql set search_path = '' as $$
  update public.missioni set prima = stato, stato = 'bruciata', chiusa_il = coalesce(chiusa_il, clock_timestamp()),
    svelata_il = coalesce(svelata_il, clock_timestamp()) where id = m and stato <> 'bruciata';
$$;

-- Chiude una contestazione e ne applica l'effetto. In parità la missione vale.
create function private.missioni_decidi(c public.missioni_contestazioni, accolta boolean) returns void
language plpgsql set search_path = '' as $$
begin
  update public.missioni_contestazioni set stato = case when accolta then 'accolta' else 'respinta' end where id = c.id;
  if c.accusa_id is null then
    update public.missioni set valida = not accolta where id = c.missione_id;
  elsif accolta then
    update public.missioni_accuse set stato = 'giusta' where id = c.accusa_id;
    perform private.missioni_brucia(c.missione_id);
  end if;
  perform private.missioni_punti();
end;
$$;

-- Chiude i voti scaduti o completi e dà la missione a chi è appena arrivato.
create function private.missioni_sistema() returns void
language plpgsql set search_path = '' as $$
declare
  c public.missioni_contestazioni;
  contro int;
  tot int;
  votanti int;
begin
  for c in select * from public.missioni_contestazioni where stato = 'al_voto' for update skip locked loop
    select count(*) filter (where v.value::text = 'false'), count(*) into contro, tot from jsonb_each(c.voti) v;
    select count(*) into votanti from public.profili p, public.missioni m
    where m.id = c.missione_id and p.id not in (c.da, m.profilo_id, coalesce(m.testimone_id, c.da));
    if clock_timestamp() >= c.voto_scade_il or tot >= votanti then perform private.missioni_decidi(c, contro * 2 > tot); end if;
  end loop;
  perform private.missioni_assegna(p.id) from public.profili p;
end;
$$;

create function private.missioni_azione(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.missioni_stato;
  io uuid := (select auth.uid());
  altro uuid := (valori ->> 'chi')::uuid;
  m public.missioni;
  a public.missioni_accuse;
  c public.missioni_contestazioni;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into s from public.missioni_stato where id = 1 for update;
  if azione in ('fatta', 'cambia', 'accusa') then
    if not s.attive or s.pausa or clock_timestamp() > s.chiusura_il then raise exception 'Le missioni sono ferme'; end if;
  end if;
  if azione = 'avanza' then
    null;
  elsif azione = 'fatta' then
    if altro = io or not exists (select 1 from public.profili where id = altro) then raise exception 'Scegli un testimone'; end if;
    update public.missioni set stato = 'da_confermare', testimone_id = altro where profilo_id = io and stato in ('in_corso', 'da_confermare');
  elsif azione = 'ripensaci' then
    update public.missioni set stato = 'in_corso', testimone_id = null where profilo_id = io and stato = 'da_confermare';
  elsif azione = 'conferma' then
    update public.missioni set stato = case when (valori ->> 'vero')::boolean then 'riuscita' else 'in_corso' end,
      chiusa_il = case when (valori ->> 'vero')::boolean then clock_timestamp() end,
      svelata_il = case when (valori ->> 'vero')::boolean then clock_timestamp() end
    where id = (valori ->> 'missione')::bigint and testimone_id = io and stato = 'da_confermare';
  elsif azione = 'cambia' then
    if (select count(*) from public.missioni where profilo_id = io and stato = 'cambiata') >= s.cambi then raise exception 'Il cambio l''hai già usato'; end if;
    update public.missioni set stato = 'cambiata', chiusa_il = clock_timestamp() where profilo_id = io and stato = 'in_corso';
  elsif azione = 'accusa' then
    if (select count(*) from public.missioni_accuse where da = io and stato = 'sbagliata') >= cardinality(s.penali) then raise exception 'Hai finito le accuse'; end if;
    select * into m from public.missioni where profilo_id = altro and stato in ('in_corso', 'da_confermare');
    if not found or altro = io then raise exception 'In questo momento non ha una missione'; end if;
    if exists (select 1 from public.missioni_accuse where missione_id = m.id and da = io and stato = 'in_attesa') then raise exception 'Aspetta che risponda'; end if;
    insert into public.missioni_accuse (missione_id, da, a, frase) values (m.id, io, altro, btrim(valori ->> 'frase'));
  elsif azione = 'rispondi' then
    update public.missioni_accuse set stato = case when (valori ->> 'vero')::boolean then 'giusta' else 'sbagliata' end
    where id = (valori ->> 'accusa')::bigint and missioni_accuse.a = io and stato = 'in_attesa' returning * into a;
    if a.stato = 'giusta' then perform private.missioni_brucia(a.missione_id); end if;
  elsif azione = 'contesta' then
    select * into m from public.missioni where id = (valori ->> 'missione')::bigint;
    if m.svelata_il is null or clock_timestamp() > m.svelata_il + make_interval(mins => s.contesta_min) then raise exception 'Non si può più contestare'; end if;
    if exists (select 1 from public.missioni_contestazioni x where x.missione_id = m.id and x.stato in ('aperta', 'al_voto')) then raise exception 'C''è già una contestazione aperta'; end if;
    insert into public.missioni_contestazioni (missione_id, accusa_id, da, frase)
    values (m.id, (select x.id from public.missioni_accuse x where x.missione_id = m.id and x.da = io and x.stato = 'sbagliata' order by x.id desc limit 1),
            io, btrim(valori ->> 'frase'));
  elsif azione = 'vota' then
    select * into c from public.missioni_contestazioni where id = (valori ->> 'contestazione')::bigint and stato = 'al_voto' for update;
    select * into m from public.missioni where id = c.missione_id;
    if c.id is null or io in (c.da, m.profilo_id, coalesce(m.testimone_id, c.da)) then return; end if;
    update public.missioni_contestazioni set voti = voti || jsonb_build_object(io, (valori ->> 'vale')::boolean) where id = c.id;
  else
    raise exception 'Comando sconosciuto';
  end if;
  perform private.missioni_punti();
  perform private.missioni_sistema();
end;
$$;

create function private.missioni_fotografa(m bigint, testo text) returns void
language sql set search_path = '' as $$
  insert into public.missioni_decisioni (testo, prima)
  select testo, jsonb_build_object(
    'missione', (select jsonb_build_object('id', x.id, 'stato', x.stato, 'prima', x.prima, 'valida', x.valida, 'testimone_id', x.testimone_id, 'chiusa_il', x.chiusa_il, 'svelata_il', x.svelata_il) from public.missioni x where x.id = m),
    'accuse', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'stato', x.stato)), '[]') from public.missioni_accuse x where x.missione_id = m),
    'contestazioni', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'stato', x.stato)), '[]') from public.missioni_contestazioni x where x.missione_id = m));
$$;

create function private.missioni_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
  m public.missioni;
  a public.missioni_accuse;
  c public.missioni_contestazioni;
  d public.missioni_decisioni;
  nome text;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.missioni_stato where id = 1 for update;
  if azione = 'imposta' then
    update public.missioni_stato set
      attive = coalesce((valori ->> 'attive')::boolean, attive), pausa = coalesce((valori ->> 'pausa')::boolean, pausa),
      chiusura_il = coalesce((valori ->> 'chiusura_il')::timestamptz, chiusura_il) where id = 1;
  elsif azione in ('giudica', 'al_voto') then
    select * into c from public.missioni_contestazioni where id = (valori ->> 'contestazione')::bigint and stato in ('aperta', 'al_voto') for update;
    if not found then return; end if;
    select * into m from public.missioni where id = c.missione_id;
    if azione = 'giudica' and io in (c.da, m.profilo_id, coalesce(m.testimone_id, c.da)) then raise exception 'Ci sei di mezzo tu: si va al voto'; end if;
    select p.nome into nome from public.profili p where p.id = m.profilo_id;
    perform private.missioni_fotografa(m.id, 'Contestazione sulla missione di ' || nome || case when azione = 'al_voto' then ': al voto' when (valori ->> 'vale')::boolean then ': vale' else ': non vale' end);
    if azione = 'giudica' then
      perform private.missioni_decidi(c, not (valori ->> 'vale')::boolean);
    else
      update public.missioni_contestazioni set stato = 'al_voto', voti = '{}',
        voto_scade_il = clock_timestamp() + make_interval(secs => (select voto_s from public.missioni_stato)) where id = c.id;
    end if;
  elsif azione = 'riapri' then
    -- Chiusa per sbaglio: torna segreta e in corso.
    select * into m from public.missioni where id = (valori ->> 'missione')::bigint and stato in ('riuscita', 'bruciata', 'fallita') for update;
    if not found then return; end if;
    select p.nome into nome from public.profili p where p.id = m.profilo_id;
    perform private.missioni_fotografa(m.id, 'Riaperta la missione di ' || nome);
    update public.missioni_accuse set stato = 'sbagliata' where missione_id = m.id and stato = 'giusta';
    update public.missioni set stato = 'in_corso', prima = null, valida = true, testimone_id = null, chiusa_il = null, svelata_il = null where id = m.id;
    -- Se intanto gliene era toccata un'altra, quella torna da parte.
    update public.missioni set stato = 'cambiata', chiusa_il = clock_timestamp() where profilo_id = m.profilo_id and stato in ('in_corso', 'da_confermare') and id <> m.id;
  elsif azione = 'testimone' then
    update public.missioni set testimone_id = (valori ->> 'chi')::uuid
    where id = (valori ->> 'missione')::bigint and stato = 'da_confermare' and profilo_id <> (valori ->> 'chi')::uuid;
  elsif azione = 'rettifica' then
    select * into a from public.missioni_accuse where id = (valori ->> 'accusa')::bigint for update;
    if not found then return; end if;
    select p.nome into nome from public.profili p where p.id = a.da;
    perform private.missioni_fotografa(a.missione_id, 'Accusa di ' || nome || case when (valori ->> 'giusta')::boolean then ': giusta' else ': infondata' end);
    update public.missioni_accuse set stato = case when (valori ->> 'giusta')::boolean then 'giusta' else 'sbagliata' end where id = a.id;
    if (valori ->> 'giusta')::boolean then
      perform private.missioni_brucia(a.missione_id);
    elsif not exists (select 1 from public.missioni_accuse where missione_id = a.missione_id and stato = 'giusta') then
      -- Era in corso quando l'hanno bruciata, e ormai è svelata: non si può più fare, ma non è colpa sua.
      update public.missioni set stato = case when prima = 'riuscita' then 'riuscita' else 'fallita' end, prima = null
      where id = a.missione_id and stato = 'bruciata';
    end if;
  elsif azione = 'nuova' then
    -- Missione diversa senza consumare il cambio. Quella vecchia si conta come fallita solo se era già chiusa.
    update public.missioni set stato = 'fallita', valida = false, chiusa_il = clock_timestamp()
    where profilo_id = (valori ->> 'chi')::uuid and stato in ('in_corso', 'da_confermare');
    perform private.missioni_assegna((valori ->> 'chi')::uuid, true);
  elsif azione = 'finale' then
    update public.missioni set stato = 'fallita', chiusa_il = clock_timestamp() where stato in ('in_corso', 'da_confermare');
    update public.missioni set svelata_il = clock_timestamp() where svelata_il is null;
    update public.missioni_stato set attive = false where id = 1;
    update public.serata set modulo = 'missioni' where id = 1;
  elsif azione = 'azzera' then
    delete from public.missioni where true;
    delete from public.missioni_decisioni where true;
    update public.missioni_stato set attive = false, pausa = false where id = 1;
  elsif azione = 'annulla' then
    update public.missioni_decisioni set annullata = true where id = (valori ->> 'decisione')::bigint and not annullata returning * into d;
    if not found then return; end if;
    update public.missioni x set stato = p.stato, prima = p.prima, valida = p.valida, testimone_id = p.testimone_id, chiusa_il = p.chiusa_il, svelata_il = p.svelata_il
    from jsonb_to_record(d.prima -> 'missione') p(id bigint, stato text, prima text, valida boolean, testimone_id uuid, chiusa_il timestamptz, svelata_il timestamptz) where x.id = p.id;
    update public.missioni_accuse x set stato = p.stato from jsonb_to_recordset(d.prima -> 'accuse') p(id bigint, stato text) where x.id = p.id;
    update public.missioni_contestazioni x set stato = p.stato, voti = '{}' from jsonb_to_recordset(d.prima -> 'contestazioni') p(id bigint, stato text) where x.id = p.id;
  else
    raise exception 'Comando sconosciuto';
  end if;
  perform private.missioni_punti();
  perform private.missioni_sistema();
end;
$$;

-- Quello che può vedere la regia: chi, a che punto e da quando. Mai il testo, perché chi tiene la regia gioca.
create function private.missioni_elenco() returns table (id bigint, profilo_id uuid, stato text, creata_il timestamptz, testimone_id uuid, accuse_in_attesa jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.profilo_id, m.stato, m.creata_il, m.testimone_id,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'da', a.da)), '[]') from public.missioni_accuse a where a.missione_id = m.id and a.stato = 'in_attesa')
  from public.missioni m where m.svelata_il is null and private.e_staff() order by m.id;
$$;

-- ================================================================== telefoni collegati

create table public.presenze (
  profilo_id uuid primary key references public.profili (id) on delete cascade,
  visto_il timestamptz not null default clock_timestamp(),
  modulo text,
  rete_ms int
);

-- ================================================================== permessi e porte pubbliche

do $$
declare t text;
begin
  foreach t in array array['gadget', 'lire', 'rota_penitenze', 'rota_stato', 'rota_turni', 'rota_giri', 'asta_stato', 'asta_lotti', 'missioni_stato',
                           'missioni', 'missioni_accuse', 'missioni_contestazioni', 'missioni_decisioni', 'presenze'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['gadget', 'lire', 'rota_stato', 'rota_turni', 'rota_giri', 'asta_stato', 'asta_lotti', 'missioni_stato', 'missioni_contestazioni'] loop
    execute format('create policy "membri leggono" on public.%I for select to authenticated using ((select private.e_membro()))', t);
  end loop;
  foreach t in array array['rota_penitenze', 'missioni_decisioni'] loop
    execute format('create policy "la regia legge" on public.%I for select to authenticated using ((select private.e_staff()))', t);
  end loop;
end $$;
revoke all on public.portafogli from anon, authenticated;
grant select on public.portafogli to authenticated;

grant update (destinazione, vinto_da, vinto_con, vinto_il) on public.gadget to authenticated;
create policy "la regia sposta i gadget" on public.gadget for update to authenticated using ((select private.e_staff())) with check ((select private.e_staff()));

create policy "ognuno la sua, il testimone la sua, tutti quelle svelate" on public.missioni for select to authenticated using (
  (select private.e_membro()) and (svelata_il is not null or profilo_id = (select auth.uid())
    or (testimone_id = (select auth.uid()) and stato = 'da_confermare')));
create policy "chi accusa, chi è accusato, tutti dopo" on public.missioni_accuse for select to authenticated using (
  (select private.e_membro()) and ((select auth.uid()) in (da, a)
    or exists (select 1 from public.missioni m where m.id = missione_id and m.svelata_il is not null)));

grant insert (profilo_id, visto_il, modulo, rete_ms), update (profilo_id, visto_il, modulo, rete_ms) on public.presenze to authenticated;
create policy "la regia vede chi è collegato" on public.presenze for select to authenticated using ((select private.e_staff()) or profilo_id = (select auth.uid()));
create policy "ognuno segna sé stesso" on public.presenze for insert to authenticated with check (profilo_id = (select auth.uid()));
create policy "ognuno aggiorna sé stesso" on public.presenze for update to authenticated
  using (profilo_id = (select auth.uid())) with check (profilo_id = (select auth.uid()));

create function public.rota_gira(richiesta uuid, forza real default 0.5) returns void
language sql set search_path = '' as $$ select private.rota_gira(richiesta, forza); $$;
create function public.rota_scegli(giro bigint, vittima uuid) returns void
language sql set search_path = '' as $$ select private.rota_scegli(giro, vittima); $$;
create function public.rota_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.rota_regia(azione, valori); $$;
create function public.asta_offri(lotto bigint, lire int) returns jsonb
language sql set search_path = '' as $$ select private.asta_offri(lotto, lire); $$;
create function public.asta_avanza() returns void
language sql set search_path = '' as $$ select private.asta_avanza(); $$;
create function public.asta_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.asta_regia(azione, valori); $$;
create function public.missioni_azione(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.missioni_azione(azione, valori); $$;
create function public.missioni_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.missioni_regia(azione, valori); $$;
create function public.missioni_elenco() returns table (id bigint, profilo_id uuid, stato text, creata_il timestamptz, testimone_id uuid, accuse_in_attesa jsonb)
language sql stable set search_path = '' as $$ select * from private.missioni_elenco(); $$;

do $$
declare f record;
begin
  -- Postgres apre ogni funzione nuova a tutti: si chiude e si riapre solo ciò che serve agli invitati.
  for f in select p.oid::regprocedure as firma, n.nspname as schema, p.proname as nome from pg_catalog.pg_proc p
           join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname ~ '^(rota|asta|missioni|squizz)_' loop
    execute format('revoke all on function %s from public, anon', f.firma);
    if f.nome in ('squizz_avanza', 'squizz_rispondi', 'squizz_regia', 'squizz_scorte', 'rota_gira', 'rota_scegli', 'rota_regia', 'asta_offri', 'asta_avanza', 'asta_regia', 'missioni_azione', 'missioni_regia', 'missioni_elenco') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

alter publication supabase_realtime add table public.gadget, public.lire, public.rota_stato, public.rota_turni, public.rota_giri, public.asta_stato, public.asta_lotti,
  public.missioni_stato, public.missioni, public.missioni_accuse, public.missioni_contestazioni;
