-- Squizz: altri brani a richiesta, dalle posizioni di scorta 31-40. Solo logica, nessun contenuto e nessun titolo.
-- Le cancellazioni qui dentro sono i comandi della regia di prima ("annulla", "rigioca da capo"): adesso non si cancella nulla.
alter table public.squizz_stato add column brani_extra smallint check (brani_extra between 0 and 10);
comment on column public.squizz_stato.brani_extra is 'Quanti brani di scorta restano da suonare; null = si gioca la serie normale dell''anno.';

create or replace function private.squizz_apri(s public.squizz_stato) returns boolean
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
    select g from generate_series(case when s.brani_extra is null then 1 else 31 end, case when s.brani_extra is null then s.quante else 40 end) g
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
      -- Le posizioni 31-40 sono solo brani di scorta: niente domande al loro posto.
      continue when p > 30;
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
    if s.brani_extra = 0 or not private.squizz_apri(s) then
      update public.squizz_stato set attivo = false, prossimo_il = null, brani_extra = null where id = 1;
    else
      update public.squizz_stato set brani_extra = s.brani_extra - 1 where id = 1 and s.brani_extra is not null;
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
      anno = (valori ->> 'anno')::smallint, quante = (valori ->> 'quante')::smallint,
      tempo_s = (valori ->> 'tempo_s')::smallint, pausa_s = (valori ->> 'pausa_s')::smallint,
      attivo = true, prossimo_il = clock_timestamp(), brani_extra = null
    where id = 1;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione = 'altri_brani' then
    -- Se il gioco piace: altri brani dell'anno, dopo o al posto delle domande normali, che restano dov'erano.
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint, brani_extra = (valori ->> 'quanti')::smallint, attivo = true, prossimo_il = clock_timestamp()
    where id = 1 and brani_pronti;
    if not found then raise exception 'La TV non ha gli estratti'; end if;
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
      update public.serata set annuncio = case when r.posizione > 30 then 'Brano extra ' || r.posizione - 30 else 'Domanda ' || r.posizione end || ' del ' || r.anno || case azione when 'annulla' then ': non vale' else ': vale di nuovo' end,
        annuncio_scade_il = clock_timestamp() + interval '15 seconds' where id = 1;
    elsif azione = 'annulla' then
      update public.squizz_stato set prossimo_il = clock_timestamp() + interval '2 seconds' where id = 1 and attivo;
    end if;
  elsif azione = 'azzera' then
    -- Rigioca un anno da capo (di solito dopo le prove): via domande fatte e punti di quell'anno.
    delete from public.punti p using public.squizz_round x
    where x.anno = (valori ->> 'anno')::smallint and p.gioco = 'squizz' and p.riferimento = 'round:' || x.id;
    delete from public.squizz_round x where x.anno = (valori ->> 'anno')::smallint;
    update public.squizz_stato set attivo = false, prossimo_il = null, brani_extra = null where id = 1;
  elsif azione = 'brani' then
    update public.squizz_stato set brani_pronti = (valori ->> 'pronti')::boolean where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
