-- Squizz, un anno per volta. Contiene solo la logica: domande, prezzi e brani stanno nello schema bozze, non esposto.
--
-- Chi manda avanti il gioco: chiunque sia collegato. squizz_avanza() è idempotente e guarda solo l'orologio del server,
-- quindi basta un client qualsiasi (di solito la TV) e non c'è nessun processo da tenere acceso.
-- Una domanda viaggia in un solo messaggio (la riga di squizz_round) e anche il risultato: i telefoni non ricaricano nulla.

create table public.squizz_round (
  id bigint generated always as identity primary key,
  anno smallint not null,
  posizione smallint not null,
  -- Quale riga del materiale è stata usata: una riserva può coprire la posizione di un brano mancante.
  usata smallint not null,
  tipo text not null check (tipo in ('domanda', 'prezzo', 'brano')),
  testo text not null,
  opzioni text[],
  file text,
  stato text not null default 'aperto' check (stato in ('aperto', 'chiuso', 'annullato')),
  inizia_il timestamptz not null,
  scade_il timestamptz not null,
  -- Chi ha già risposto, in ordine di arrivo. Cosa ha risposto si sa solo alla chiusura.
  risposto uuid[] not null default '{}',
  -- Riempiti solo alla chiusura: prima, nessuno può leggerli.
  giusta smallint,
  soluzione text,
  esiti jsonb,
  unique (anno, posizione)
);
comment on column public.squizz_round.esiti is 'Alla chiusura: [{p: profilo_id, ok, punti, ms, scelta, valore}], dal migliore al peggiore.';

create table private.squizz_soluzioni (
  round_id bigint primary key references public.squizz_round (id) on delete cascade,
  giusta smallint,
  valore bigint,
  tolleranza_perc smallint,
  soluzione text not null
);
alter table private.squizz_soluzioni enable row level security;

create table private.squizz_risposte (
  round_id bigint not null references public.squizz_round (id) on delete cascade,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  scelta smallint,
  valore bigint,
  ms integer not null,
  primary key (round_id, profilo_id)
);
create index squizz_risposte_profilo_idx on private.squizz_risposte (profilo_id);
alter table private.squizz_risposte enable row level security;

create table public.squizz_stato (
  id smallint primary key default 1 check (id = 1),
  anno smallint check (anno between 1989 and 2000),
  attivo boolean not null default false,
  quante smallint not null default 25 check (quante between 1 and 25),
  tempo_s smallint not null default 15 check (tempo_s between 5 and 60),
  pausa_s smallint not null default 7 check (pausa_s between 3 and 60),
  prossimo_il timestamptz,
  -- Vero quando la TV ha la cartella degli estratti: senza, si usano le domande di riserva.
  brani_pronti boolean not null default false
);
insert into public.squizz_stato (id) values (1);

alter table public.squizz_round enable row level security;
alter table public.squizz_stato enable row level security;
revoke all on public.squizz_round, public.squizz_stato from anon, authenticated;
grant select on public.squizz_round, public.squizz_stato to authenticated;
grant select, insert, update, delete on public.squizz_round, public.squizz_stato to service_role;
create policy "membri leggono i round" on public.squizz_round for select to authenticated using ((select private.e_membro()));
create policy "membri leggono lo stato dello squizz" on public.squizz_stato for select to authenticated using ((select private.e_membro()));

-- ------------------------------------------------------------------ interni

-- Prima posizione libera dell'anno entro "quante". Restituisce falso se non ce ne sono più.
create function private.squizz_apri(s public.squizz_stato) returns boolean
language plpgsql set search_path = '' as $$
declare
  p int;
  d bozze.squizz_domande;
  h bozze.houston_prezzi;
  b bozze.squizz_brani;
  testi text[];
  ordine int[];
  nuovo bigint;
  parte timestamptz := clock_timestamp() + interval '2.5 seconds';
  secondi int := s.tempo_s;
begin
  for p in
    select g from generate_series(1, s.quante) g
    where not exists (select 1 from public.squizz_round r where r.anno = s.anno and r.posizione = g)
    order by g
  loop
    d := null; h := null; b := null;
    select * into h from bozze.houston_prezzi x where x.anno = s.anno and x.posizione = p and not x.riserva limit 1;
    if h.id is not null then
      -- Il prezzo si scrive a mano: cinque secondi in più.
      secondi := s.tempo_s + 5;
      insert into public.squizz_round (anno, posizione, usata, tipo, testo, inizia_il, scade_il)
      values (s.anno, p, p, 'prezzo', h.oggetto, parte, parte + make_interval(secs => secondi)) returning id into nuovo;
      insert into private.squizz_soluzioni (round_id, valore, tolleranza_perc, soluzione)
      values (nuovo, h.prezzo_lire, h.tolleranza_perc, h.prezzo_lire::text);
      return true;
    end if;

    select array_agg(g order by random()) into ordine from generate_series(1, 4) g;
    if s.brani_pronti then
      select * into b from bozze.squizz_brani x where x.anno = s.anno and x.posizione = p;
    end if;
    if b.id is not null then
      -- La giusta si scrive come le sbagliate ("Artista - Titolo" oppure "Sigla di ..."), e senza parentesi: il formato
      -- non deve tradirla.
      testi := case when b.alternative[1] ilike 'sigla %' then 'Sigla di ' || split_part(b.titolo, ' - ', 1)
                    else b.artista || ' - ' || b.titolo end || b.alternative;
      select array_agg(btrim(regexp_replace(t, '\s*\([^)]*\)', '', 'g')) order by n) into testi from unnest(testi) with ordinality u(t, n);
      insert into public.squizz_round (anno, posizione, usata, tipo, testo, opzioni, file, inizia_il, scade_il)
      values (s.anno, p, p, 'brano', 'Che canzone è?', array(select testi[o] from unnest(ordine) with ordinality u(o, n) order by n),
              b.file, parte, parte + make_interval(secs => secondi)) returning id into nuovo;
    else
      select * into d from bozze.squizz_domande x where x.anno = s.anno and x.posizione = p;
      -- Riserve: le posizioni oltre la 25 e le domande coperte da un prezzo nella stessa posizione.
      if d.id is null then
        select * into d from bozze.squizz_domande x
        where x.anno = s.anno and (x.posizione > 25 or exists (select 1 from bozze.houston_prezzi y where y.anno = s.anno and y.posizione = x.posizione and not y.riserva))
          and not exists (select 1 from public.squizz_round r where r.anno = s.anno and r.tipo = 'domanda' and r.usata = x.posizione)
        order by x.posizione limit 1;
      end if;
      continue when d.id is null;
      testi := array[d.giusta, d.plausibile, d.ignorante, d.goliardica];
      insert into public.squizz_round (anno, posizione, usata, tipo, testo, opzioni, inizia_il, scade_il)
      values (s.anno, p, d.posizione, 'domanda', d.domanda, array(select testi[o] from unnest(ordine) with ordinality u(o, n) order by n),
              parte, parte + make_interval(secs => secondi)) returning id into nuovo;
    end if;
    insert into private.squizz_soluzioni (round_id, giusta, soluzione)
    values (nuovo, array_position(ordine, 1), testi[1]);
    return true;
  end loop;
  return false;
end;
$$;

-- Punti: 6 a chi indovina, più 4, 3, 2 e 1 ai quattro più veloci. Nei prezzi il bonus va ai quattro più vicini,
-- anche fuori tolleranza. Il 1989 è l'anno zero: si gioca, ma non dà punti.
create function private.squizz_chiudi(r public.squizz_round) returns void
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

  if r.anno > 1989 then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento)
    select (x ->> 'p')::uuid, (x ->> 'punti')::int, 'squizz', 'Squizz ' || r.anno, 'round:' || r.id
    from jsonb_array_elements(e) x where (x ->> 'punti')::int > 0
    on conflict (profilo_id, gioco, riferimento) do nothing;
  end if;
end;
$$;

-- ------------------------------------------------------------------ operazioni

create function private.squizz_avanza() returns void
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
    if not private.squizz_apri(s) then
      update public.squizz_stato set attivo = false, prossimo_il = null where id = 1;
    end if;
  end if;
end;
$$;

create function private.squizz_rispondi(round bigint, scelta smallint, valore bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
  ora timestamptz := clock_timestamp();
  io uuid := (select auth.uid());
  gia private.squizz_risposte;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  -- "for update": una risposta non può infilarsi mentre il round si chiude.
  select * into r from public.squizz_round x where x.id = round for update;
  if not found then raise exception 'Domanda inesistente'; end if;
  select * into gia from private.squizz_risposte a where a.round_id = round and a.profilo_id = io;
  if not found then
    if r.stato <> 'aperto' or ora > r.scade_il + interval '1.2 seconds' then return jsonb_build_object('tardi', true); end if;
    if (r.tipo = 'prezzo' and (valore is null or valore < 0 or valore > 1000000000000))
       or (r.tipo <> 'prezzo' and (scelta is null or scelta not between 1 and 4)) then
      raise exception 'Risposta non valida';
    end if;
    insert into private.squizz_risposte (round_id, profilo_id, scelta, valore, ms)
    values (round, io, case when r.tipo <> 'prezzo' then scelta end, case when r.tipo = 'prezzo' then valore end,
            greatest(0, extract(epoch from ora - r.inizia_il) * 1000)::int)
    returning * into gia;
    update public.squizz_round x set risposto = x.risposto || io where x.id = round;
  end if;
  -- Chi rimanda la risposta perché la rete è caduta riceve quella già registrata.
  return jsonb_build_object('scelta', gia.scelta, 'valore', gia.valore);
end;
$$;

create function private.squizz_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.squizz_stato where id = 1 for update;
  if azione = 'avvia' then
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint, quante = (valori ->> 'quante')::smallint,
      tempo_s = (valori ->> 'tempo_s')::smallint, pausa_s = (valori ->> 'pausa_s')::smallint,
      attivo = true, prossimo_il = clock_timestamp()
    where id = 1;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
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
      delete from public.punti where gioco = 'squizz' and riferimento = 'round:' || r.id;
      update public.squizz_round set stato = 'annullato', giusta = null, soluzione = null, esiti = null where id = r.id;
    else
      perform private.squizz_chiudi(r);
    end if;
    if exists (select 1 from public.squizz_round x where x.id > r.id) then
      update public.serata set annuncio = 'Domanda ' || r.posizione || ' del ' || r.anno || case azione when 'annulla' then ' annullata' else ' di nuovo valida' end,
        annuncio_scade_il = clock_timestamp() + interval '15 seconds' where id = 1;
    elsif azione = 'annulla' then
      update public.squizz_stato set prossimo_il = clock_timestamp() + interval '2 seconds' where id = 1 and attivo;
    end if;
  elsif azione = 'azzera' then
    -- Rigioca un anno da capo (di solito dopo le prove): via domande fatte e punti di quell'anno.
    delete from public.punti p using public.squizz_round x
    where x.anno = (valori ->> 'anno')::smallint and p.gioco = 'squizz' and p.riferimento = 'round:' || x.id;
    delete from public.squizz_round x where x.anno = (valori ->> 'anno')::smallint;
    update public.squizz_stato set attivo = false, prossimo_il = null where id = 1;
  elsif azione = 'brani' then
    update public.squizz_stato set brani_pronti = (valori ->> 'pronti')::boolean where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Se la regia manda in onda altro, lo Squizz si mette in pausa da solo e aspetta "riprendi".
create function private.squizz_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.squizz_stato set attivo = false where id = 1 and attivo;
  return null;
end;
$$;
revoke all on function private.squizz_pausa() from public;
create trigger squizz_pausa after update of modulo on public.serata
for each row when (old.modulo = 'squizz' and new.modulo <> 'squizz') execute function private.squizz_pausa();

-- Porte pubbliche: senza privilegi propri, i controlli stanno nelle funzioni private.
create function public.squizz_avanza() returns void
language sql set search_path = '' as $$ select private.squizz_avanza(); $$;
create function public.squizz_rispondi(round bigint, scelta smallint default null, valore bigint default null) returns jsonb
language sql set search_path = '' as $$ select private.squizz_rispondi(round, scelta, valore); $$;
create function public.squizz_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.squizz_regia(azione, valori); $$;

revoke all on function private.squizz_apri(public.squizz_stato), private.squizz_chiudi(public.squizz_round),
  private.squizz_avanza(), private.squizz_rispondi(bigint, smallint, bigint), private.squizz_regia(text, jsonb) from public;
revoke all on function public.squizz_avanza(), public.squizz_rispondi(bigint, smallint, bigint), public.squizz_regia(text, jsonb) from public, anon;
grant execute on function private.squizz_avanza(), private.squizz_rispondi(bigint, smallint, bigint), private.squizz_regia(text, jsonb) to authenticated;
grant execute on function public.squizz_avanza(), public.squizz_rispondi(bigint, smallint, bigint), public.squizz_regia(text, jsonb) to authenticated;

alter publication supabase_realtime add table public.squizz_round, public.squizz_stato;
