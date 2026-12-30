-- Secondo giro: punti, lire e gacha con le regole nuove, cerimonia finale, regali tra album, risposte che arrivano tardi, accesso senza password.

-- ---------------------------------------------------------------- lire: si vincono giocando, non seguono più i punti
create or replace view public.portafogli with (security_invoker = true) as
select p.id as profilo_id, p.nome,
  greatest(0, s.lire_base + (select coalesce(sum(x.lire), 0) from public.lire x where x.profilo_id = p.id)
    - (select coalesce(sum(x.offerta), 0) from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto'))::int as lire,
  exists (select 1 from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto') as ha_vinto
from public.profili p cross join public.asta_stato s;
alter table public.asta_stato drop column lire_per_punto;

-- ---------------------------------------------------------------- Squizz
-- Tre categorie: ogay (i prezzi), musica (canzoni, sigle, colonne sonore e domande su musica e cartoni), cultura (tutto il resto). I videogiochi non ne hanno.
create or replace function private.squizz_categoria(r public.squizz_round) returns text language sql stable set search_path = '' as $$
  select case when r.tipo = 'prezzo' then 'ogay' when r.tipo in ('brano', 'cartone', 'colonna') then 'musica' when r.tipo = 'citazione' then 'cultura' when r.tipo = 'domanda' then
    (select case when d.filone in ('musica', 'cartoni') then 'musica' else 'cultura' end
     from materiale.squizz_domande d where d.anno = coalesce(r.anno_vero, r.anno) and d.posizione = r.usata limit 1) end;
$$;

-- Le lire di un anno, rifatte da capo ogni volta che cambia un risultato. Il 1989 è di prova, ma le lire dei singoli le dà lo stesso.
-- I 20.000 al primo arrivano ad anno finito: finché lo Squizz di quell'anno va avanti non si toccano.
create function private.squizz_lire_anno(a int) returns void language sql set search_path = '' as $$
  with fatte as (
    select r.posizione, (e ->> 'p')::uuid as chi, (e ->> 'punti')::int as punti, (e ->> 'ok')::boolean as ok, (e ->> 'ms')::int as ms,
      r.tipo = 'prezzo' and e ->> 'valore' = r.soluzione as esatto
    from public.squizz_round r, jsonb_array_elements(r.esiti) e where r.anno = a and r.stato = 'chiuso' and r.tipo <> 'videogioco'
  ), anno as (
    select a between 1990 and 2000 as vale, exists (select 1 from public.squizz_stato s where s.anno = a and s.prossimo_il is not null) as in_corso
  ), nuove as (
    select chi, 1000 as lire, 'Squizz, il più veloce' as motivo, 'squizz:veloce:' || a || ':' || posizione as rif
    from (select distinct on (posizione) posizione, chi from fatte where ok order by posizione, ms, chi) v
    union all
    select chi, 15000, 'Ogay, prezzo esatto', 'squizz:esatto:' || a || ':' || posizione from fatte where esatto
    union all
    select chi, 20000, 'Squizz ' || a || ', primo posto', 'squizz:primo:' || a
    from (select chi, sum(punti) as fatti, rank() over (order by sum(punti) desc, count(*) filter (where ok) desc) as posto from fatte group by chi) p, anno
    where posto = 1 and fatti > 0 and vale and not in_corso
  ), via as (
    delete from public.lire x where (x.riferimento like 'squizz:veloce:' || a || ':%' or x.riferimento like 'squizz:esatto:' || a || ':%'
        or x.riferimento = 'squizz:primo:' || a and not (select in_corso from anno))
      and not exists (select 1 from nuove n where n.chi = x.profilo_id and n.rif = x.riferimento)
  )
  insert into public.lire as x (profilo_id, lire, motivo, riferimento) select chi, lire, motivo, rif from nuove
  on conflict (profilo_id, riferimento) do update set lire = excluded.lire, motivo = excluded.motivo where (x.lire, x.motivo) is distinct from (excluded.lire, excluded.motivo);
$$;

create or replace function private.squizz_punti_anno(a int) returns void language sql set search_path = '' as $$
  with fatte as (
    select r.posizione, r.categoria, (e ->> 'p')::uuid as chi, (e ->> 'punti')::int as punti, (e ->> 'ok')::boolean as ok, (e ->> 'ms')::int as ms,
      r.tipo = 'prezzo' and e ->> 'valore' = r.soluzione as esatto
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and r.tipo <> 'videogioco' and a not in (1, 1989)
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
           'Squizz ' || case a when 0 then 'fuori serie' else a::text end || ', posto ' || posto as motivo, 'anno:' || a as rif from posti
    union all
    select chi, 2, 'Squizz ' || a || ', migliore in ' || categoria, 'categoria:' || a || ':' || categoria from migliori
    union all
    select chi, 1, 'Ogay, prezzo esatto', 'esatto:' || a || ':' || posizione from fatte where esatto
  ), via as (
    delete from public.punti x where x.gioco = 'squizz' and (x.riferimento = 'anno:' || a or x.riferimento like 'categoria:' || a || ':%' or x.riferimento like 'esatto:' || a || ':%')
      and not exists (select 1 from nuovi n where n.chi = x.profilo_id and n.rif = x.riferimento)
  )
  insert into public.punti as x (profilo_id, punti, gioco, motivo, riferimento)
  select chi, valgono, 'squizz', motivo, rif from nuovi
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (x.punti, x.motivo) is distinct from (excluded.punti, excluded.motivo);
  select private.squizz_lire_anno(a);
$$;

create or replace function private.squizz_avanza() returns void language plpgsql security definer set search_path = '' as $$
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
      update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, categorie = null where id = 1;
      -- Finito: adesso il primo prende le sue lire.
      perform private.squizz_punti_anno(s.anno);
    else
      update public.squizz_stato set extra = s.extra - 1 where id = 1 and s.extra is not null;
    end if;
  end if;
end;
$$;

create or replace function private.squizz_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
  quali text[];
  a smallint;
  pronti boolean;
  prima smallint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select anno into prima from public.squizz_stato where id = 1 for update;
  if azione = 'avvia' then
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint,
      quante = coalesce((valori ->> 'quante')::smallint, quante),
      tempo_s = coalesce((valori ->> 'tempo_s')::smallint, tempo_s),
      pausa_s = coalesce((valori ->> 'pausa_s')::smallint, pausa_s),
      attivo = true, prossimo_il = clock_timestamp(), extra = null, categorie = null
    where id = 1;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione = 'altri_brani' then
    -- Se il gioco piace: altri brani dell'anno, dopo o al posto delle domande normali, che restano dov'erano.
    update public.squizz_stato set
      anno = (valori ->> 'anno')::smallint, extra = (valori ->> 'quanti')::smallint, categorie = null, attivo = true, prossimo_il = clock_timestamp()
    where id = 1 and brani_pronti;
    if not found then raise exception 'La TV non ha gli estratti'; end if;
    update public.serata set modulo = 'squizz', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione in ('scelte', 'misto') then
    -- Fuori serie, solo le categorie scelte: cultura, prezzi, hit, cartoni, videogiochi. Con un anno valgono per la sua classifica;
    -- anno 0 = tutti gli anni, tra le domande avanzate, e l'anno in corso della serata non cambia.
    quali := case when azione = 'misto' then '{cultura,prezzi,hit}' else array(select jsonb_array_elements_text(valori -> 'categorie')) end;
    a := coalesce((valori ->> 'anno')::smallint, 0);
    select brani_pronti into pronti from public.squizz_stato where id = 1;
    if not pronti and quali <@ '{hit,cartoni,videogiochi,colonne}' then raise exception 'La TV non ha gli estratti'; end if;
    if not exists (select 1 from private.squizz_magazzino x where x.categoria = any (quali) and (pronti or x.tipo in ('domanda', 'prezzo', 'citazione'))
                   and (case when a = 0 then x.avanzo else x.anno = a end)) then
      raise exception 'Qui non resta più niente';
    end if;
    update public.squizz_stato set anno = a, extra = (valori ->> 'quanti')::smallint, categorie = case when a <> 1 then quali end,
      attivo = true, prossimo_il = clock_timestamp() where id = 1;
    update public.serata set modulo = 'squizz', anno = case when a > 1 then a else anno end where id = 1;
  elsif azione = 'videogiochi' then
    -- Solo per divertimento: niente punti e niente classifica generale.
    update public.squizz_stato set anno = 1, extra = (valori ->> 'quanti')::smallint, categorie = null, attivo = true, prossimo_il = clock_timestamp()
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
        annuncio = case when r.posizione > 60 and r.anno > 1 then 'Domanda extra ' || r.posizione - 60 when r.posizione > 30 and r.anno > 1 then 'Brano extra ' || r.posizione - 30 else 'Domanda ' || r.posizione end
          || case r.anno when 0 then ' fuori serie' when 1 then ' sui videogiochi' else ' del ' || r.anno end
          || case azione when 'annulla' then ': non vale' else ': vale di nuovo' end,
        annuncio_scade_il = clock_timestamp() + interval '15 seconds' where id = 1;
    elsif azione = 'annulla' then
      update public.squizz_stato set prossimo_il = clock_timestamp() + interval '2 seconds' where id = 1 and attivo;
    end if;
  elsif azione = 'azzera' then
    -- Rigioca un anno da capo (di solito dopo le prove): via domande fatte e punti di quell'anno.
    delete from public.squizz_round x where x.anno = (valori ->> 'anno')::smallint;
    update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, categorie = null where id = 1;
    perform private.squizz_punti_anno((valori ->> 'anno')::int);
  elsif azione = 'brani' then
    update public.squizz_stato set brani_pronti = (valori ->> 'pronti')::boolean where id = 1;
  elsif azione = 'immagini' then
    -- Carica i disegni dei prezzi: {"<id del prezzo>": "data:image/png;base64,..."}.
    update bozze.houston_prezzi h set immagine = i.value from jsonb_each_text(valori) i where h.id = i.key::int;
  else
    raise exception 'Comando sconosciuto';
  end if;
  -- Un anno lasciato a metà vale per com'è: si fanno i suoi conti.
  if prima is distinct from (select anno from public.squizz_stato where id = 1) then perform private.squizz_punti_anno(prima); end if;
end;
$$;

-- `toccata`: quando il dito ha toccato la risposta, sull'orologio del server. Conta quella e non l'arrivo, ma al massimo 8 secondi prima:
-- con la rete che va e viene la risposta entra lo stesso, anche a domanda appena chiusa, e i conti si rifanno.
drop function public.squizz_rispondi(bigint, smallint, bigint);
drop function private.squizz_rispondi(bigint, smallint, bigint);
create function private.squizz_rispondi(round bigint, scelta smallint, valore bigint, toccata timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
  ora timestamptz := clock_timestamp();
  quando timestamptz;
  io uuid := (select auth.uid());
  gia private.squizz_risposte;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  -- "for update": una risposta non può infilarsi mentre il round si chiude.
  select * into r from public.squizz_round x where x.id = round for update;
  if not found then raise exception 'Domanda inesistente'; end if;
  select * into gia from private.squizz_risposte a where a.round_id = round and a.profilo_id = io;
  if not found then
    quando := greatest(r.inizia_il, least(ora, greatest(coalesce(toccata, ora), ora - interval '8 seconds')));
    if r.stato not in ('aperto', 'chiuso') or quando > r.scade_il + interval '1.2 seconds' then return jsonb_build_object('tardi', true); end if;
    if (r.tipo = 'prezzo' and (valore is null or valore < 0 or valore > 1000000000000))
       or (r.tipo <> 'prezzo' and (scelta is null or scelta not between 1 and 4)) then
      raise exception 'Risposta non valida';
    end if;
    insert into private.squizz_risposte (round_id, profilo_id, scelta, valore, ms)
    values (round, io, case when r.tipo <> 'prezzo' then scelta end, case when r.tipo = 'prezzo' then valore end,
            greatest(0, extract(epoch from quando - r.inizia_il) * 1000)::int)
    returning * into gia;
    update public.squizz_round x set risposto = x.risposto || io where x.id = round returning * into r;
    if r.stato = 'chiuso' then
      perform private.squizz_chiudi(r);
    -- Collegato = il telefono si è fatto sentire da poco (lo fa ogni 20 secondi). La scadenza va indietro della tolleranza, così si può chiudere subito.
    elsif exists (select 1 from public.presenze p where p.visto_il > ora - interval '90 seconds')
       and not exists (select 1 from public.presenze p where p.visto_il > ora - interval '90 seconds' and not p.profilo_id = any (r.risposto)) then
      update public.squizz_round x set scade_il = least(x.scade_il, greatest(ora, x.inizia_il) - interval '1.2 seconds') where x.id = round;
    end if;
  end if;
  -- Chi rimanda la risposta perché la rete è caduta riceve quella già registrata.
  return jsonb_build_object('scelta', gia.scelta, 'valore', gia.valore);
end;
$$;
create function public.squizz_rispondi(round bigint, scelta smallint default null, valore bigint default null, toccata timestamptz default null) returns jsonb
  language sql set search_path = '' as $$ select private.squizz_rispondi(round, scelta, valore, toccata); $$;

-- ---------------------------------------------------------------- Fotten: 10.000 lire a ogni 2-0, 10 punti a chi vince il torneo
-- Chi ha vinto, a incontri finiti: punti, vittorie, differenza round, e in due lo scontro diretto. Come `classifica` in src/moduli/fotten/motore.ts. Vuoto se è pari.
create function private.fotten_vincitore() returns uuid language sql stable set search_path = '' as $$
  with fatti as (
    select i.*, coalesce(case when i.vincitore = i.a then i.round_b else i.round_a end, 0) > 0 as stretta from public.fotten_incontri i where i.stato = 'fatto'
  ), righe as (
    select p.chi, sum(case when f.vincitore is null then s.punti_pari when f.vincitore <> p.chi then 0 when f.stretta then s.punti_vittoria_stretta else s.punti_vittoria end) as punti,
      count(*) filter (where f.vincitore = p.chi) as vinte, sum((coalesce(f.round_a, 0) - coalesce(f.round_b, 0)) * case when p.chi = f.a then 1 else -1 end) as round
    from fatti f cross join public.fotten_stato s cross join lateral (values (f.a), (f.b)) p(chi) group by p.chi
  ), primi as (
    select chi from (select r.*, rank() over (order by punti desc, vinte desc, round desc) as posto from righe r) x where posto = 1
  ), diretti as (
    select p.chi, (select count(*) from fatti f where f.vincitore = p.chi and f.a in (select chi from primi) and f.b in (select chi from primi)) as vinti from primi p
  )
  select case when exists (select 1 from public.fotten_incontri where stato = 'da_fare') then null
    when (select count(*) from primi) = 1 then (select chi from primi)
    when (select count(*) from primi) = 2 then (select d.chi from diretti d where d.vinti > (select min(vinti) from diretti)) end;
$$;

create or replace function private.fotten_punti() returns void language plpgsql set search_path = '' as $$
declare
  chi uuid;
  primo uuid := private.fotten_vincitore();
begin
  with giusti as (
    select p.chi, case when i.vincitore is null then s.punti_pari
        when coalesce(case when i.vincitore = i.a then i.round_b else i.round_a end, 0) > 0 then s.punti_vittoria_stretta
        else s.punti_vittoria end::int as punti,
      case when i.vincitore is null then 'Fotten, pareggio' else 'Fotten, vittoria' end as motivo, 'incontro:' || i.id as rif
    from public.fotten_incontri i cross join public.fotten_stato s cross join lateral (values (i.a), (i.b)) p(chi)
    where i.stato = 'fatto' and (i.vincitore is null or i.vincitore = p.chi)
  ), via as (
    delete from public.punti p where p.gioco = 'fotten' and p.riferimento like 'incontro:%'
      and not exists (select 1 from giusti g where g.chi = p.profilo_id and g.rif = p.riferimento and g.punti <> 0)
  )
  insert into public.punti as p (profilo_id, punti, gioco, motivo, riferimento)
  select g.chi, g.punti, 'fotten', g.motivo, g.rif from giusti g where g.punti <> 0
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (p.punti, p.motivo) is distinct from (excluded.punti, excluded.motivo);

  delete from public.punti p where p.gioco = 'fotten' and p.riferimento = 'torneo' and p.profilo_id is distinct from primo;
  if primo is not null then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento) values (primo, 10, 'fotten', 'Vince il torneo di Fotten', 'torneo') on conflict (profilo_id, gioco, riferimento) do nothing;
  end if;

  with nette as (
    select i.vincitore as chi, 'fotten:' || i.id as rif from public.fotten_incontri i
    where i.stato = 'fatto' and i.vincitore is not null and coalesce(case when i.vincitore = i.a then i.round_b else i.round_a end, 0) = 0
  ), via as (
    delete from public.lire l where l.riferimento like 'fotten:%' and not exists (select 1 from nette n where n.chi = l.profilo_id and n.rif = l.riferimento)
  )
  insert into public.lire (profilo_id, lire, motivo, riferimento) select n.chi, 10000, 'Fotten, vittoria 2-0', n.rif from nette n on conflict (profilo_id, riferimento) do nothing;

  -- Senza più vittorie se ne va, ma solo se è ancora chiuso.
  delete from public.palline g where g.gioco = 'fotten' and g.riferimento like 'prima:%' and g.aperta_il is null
    and not exists (select 1 from public.fotten_incontri i where i.stato = 'fatto' and g.riferimento = 'prima:' || i.vincitore);
  for chi in select i.vincitore from public.fotten_incontri i where i.stato = 'fatto' and i.vincitore is not null group by 1 order by min(i.giocato_il) loop
    perform private.pallina_dai(chi, 'fotten', 'Prima vittoria a Fotten', 'prima:' || chi);
  end loop;
end;
$$;

create or replace function private.fotten_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.fotten_stato;
  i public.fotten_incontri;
  chi uuid[];
  v uuid;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.fotten_stato where id = 1 for update;
  if valori ? 'id' then
    select * into i from public.fotten_incontri where id = (valori ->> 'id')::uuid for update;
    if not found then raise exception 'Questo incontro non c''è più'; end if;
    if i.id = s.incontro_id and s.fase = 'gioco' and s.torna_il is null and azione in ('primo', 'salta', 'cambia') then
      raise exception 'Si sta giocando: prima torna al tabellone';
    end if;
  end if;

  if azione = 'calendario' then
    -- Rifarlo tiene i risultati e l'incontro in corso, e sistema chi è arrivato tardi o se n'è andato.
    chi := array(select distinct p.id from jsonb_array_elements_text(valori -> 'chi') x(id) join public.profili p on p.id = x.id::uuid);
    if cardinality(chi) < 2 then raise exception 'Servono almeno due persone'; end if;
    update public.fotten_stato set a_testa = coalesce((valori ->> 'a_testa')::smallint, a_testa) where id = 1 returning * into s;
    delete from public.fotten_incontri x where x.stato in ('da_fare', 'saltato') and not (s.fase = 'gioco' and x.id is not distinct from s.incontro_id);
    perform private.fotten_calendario(chi, s.a_testa);
    if s.fase = 'tabellone' then perform private.fotten_tabellone(); end if;
  elsif azione = 'aggiungi' then
    -- Finale, rivincita: in fondo agli altri, poi si può mandare per primo.
    insert into public.fotten_incontri (ordine, a, b)
    values ((select coalesce(max(ordine), 0) + 1 from public.fotten_incontri), (valori ->> 'a')::uuid, (valori ->> 'b')::uuid);
    if s.fase = 'tabellone' then perform private.fotten_tabellone(); end if;
  elsif azione = 'primo' then
    update public.fotten_incontri set stato = 'da_fare', ordine = (select min(ordine) - 1 from public.fotten_incontri) where id = i.id and stato <> 'fatto';
    if s.fase = 'tabellone' then perform private.fotten_tabellone(); end if;
  elsif azione = 'salta' then
    update public.fotten_incontri set stato = 'saltato', pronto_a = null, pronto_b = null where id = i.id and stato = 'da_fare';
    if s.fase = 'tabellone' then perform private.fotten_tabellone(); end if;
  elsif azione = 'cambia' then
    update public.fotten_incontri set a = (valori ->> 'a')::uuid, b = (valori ->> 'b')::uuid, pronto_a = null, pronto_b = null where id = i.id and stato = 'da_fare';
  elsif azione = 'rigioca' then
    -- Il risultato si butta e l'incontro è di nuovo il primo da fare.
    update public.fotten_incontri set stato = 'da_fare', tentativo = tentativo + 1, pronto_a = null, pronto_b = null, round_a = null, round_b = null,
      vincitore = null, a_mano = false, giocato_il = null, ordine = (select min(ordine) - 1 from public.fotten_incontri) where id = i.id;
    if s.fase = 'tabellone' or s.incontro_id = i.id then perform private.fotten_tabellone(); end if;
    perform private.fotten_punti();
  elsif azione = 'risultato' then
    v := (valori ->> 'vincitore')::uuid;
    if v is not null and v not in (i.a, i.b) then raise exception 'Il vincitore deve essere uno dei due'; end if;
    update public.fotten_incontri set stato = 'fatto', vincitore = v, a_mano = true, giocato_il = coalesce(giocato_il, clock_timestamp()),
      round_a = case when v = a then 2 when v = b and not coalesce((valori ->> 'stretta')::boolean, false) then 0 else 1 end,
      round_b = case when v = b then 2 when v = a and not coalesce((valori ->> 'stretta')::boolean, false) then 0 else 1 end where id = i.id;
    if s.fase = 'tabellone' or s.incontro_id = i.id then perform private.fotten_tabellone(); end if;
    perform private.fotten_punti();
  elsif azione = 'via' then
    if s.incontro_id is null or not exists (select 1 from public.fotten_incontri x where x.id = s.incontro_id and x.stato = 'da_fare') then
      perform private.fotten_tabellone();
    end if;
    update public.fotten_stato set fase = 'gioco', libera = false, torna_il = null where id = 1 and incontro_id is not null;
    if not found then raise exception 'Non ci sono incontri da fare'; end if;
    update public.serata set modulo = 'fotten' where id = 1 and modulo <> 'fotten';
  elsif azione = 'libera' then
    update public.fotten_stato set fase = 'gioco', libera = true, torna_il = null where id = 1;
    update public.serata set modulo = 'fotten' where id = 1 and modulo <> 'fotten';
  elsif azione = 'tabellone' then
    perform private.fotten_tabellone();
  elsif azione = 'gacha' then
    if exists (select 1 from public.palline where gioco = 'fotten' and riferimento = 'torneo') then raise exception 'Il gacha del torneo è già stato dato'; end if;
    if private.pallina_dai((valori ->> 'chi')::uuid, 'fotten', 'Vince il torneo di Fotten', 'torneo') is null then raise exception 'I gacha sono finiti'; end if;
  elsif azione = 'imposta' then
    update public.fotten_stato set volume = coalesce((valori ->> 'volume')::smallint, volume), pausa_s = coalesce((valori ->> 'pausa_s')::smallint, pausa_s),
      punti_vittoria = coalesce((valori ->> 'punti_vittoria')::smallint, punti_vittoria), punti_pari = coalesce((valori ->> 'punti_pari')::smallint, punti_pari), punti_vittoria_stretta = coalesce((valori ->> 'punti_vittoria_stretta')::smallint, punti_vittoria_stretta) where id = 1;
    perform private.fotten_punti();
  elsif azione = 'ricarica' then
    update public.fotten_stato set ricarica = ricarica + 1, stanza = null where id = 1;
  elsif azione = 'indirizzo' then
    -- Dove sta il gioco. Vuoto = si gioca altrove e i risultati li scrive la regia.
    if coalesce(trim(valori ->> 'url'), '') = '' then delete from public.impostazioni where chiave = 'fotten_indirizzo';
    elsif trim(valori ->> 'url') !~ '^(https://|http://(localhost|127\.0\.0\.1)[:/])[^ ]+$' then raise exception 'Deve cominciare con https://';
    else
      insert into public.impostazioni (chiave, valore) values ('fotten_indirizzo', regexp_replace(trim(valori ->> 'url'), '([?#].*|/*)$', '') || '/')
      on conflict (chiave) do update set valore = excluded.valore;
    end if;
    update public.fotten_stato set ricarica = ricarica + 1, stanza = null where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
  -- Un incontro aggiunto, tolto o cambiato riapre o chiude il torneo.
  if azione in ('calendario', 'aggiungi', 'primo', 'salta', 'cambia') then perform private.fotten_punti(); end if;
end;
$$;

-- ---------------------------------------------------------------- tombola: solo lire e gacha, niente punti
alter table public.tombola_stato alter column lire set default '{5000,10000,20000,40000,80000}';
update public.tombola_stato set lire = '{5000,10000,20000,40000,80000}' where id = 1;
create or replace function private.tombola_conti() returns void language plpgsql set search_path = '' as $$
declare
  s public.tombola_stato;
  x record;
begin
  select * into s from public.tombola_stato where id = 1;
  with chiamate as (
    select c.id, c.evento_id, c.chiamata_il, row_number() over (order by c.id) as n from public.tombola_chiamate c where c.annullata_il is null
  ), segnate as (
    select k.profilo_id, (e.o - 1) / 5 as fila, c.n from private.tombola_cartelle k
    cross join unnest(k.eventi) with ordinality e(evento, o) join chiamate c on c.evento_id = e.evento
  ), arrivi as (
    select f.profilo_id, f.k - 1 as livello, min(f.n) as n
    from (select g.*, row_number() over (partition by g.profilo_id, g.fila order by g.n) as k from segnate g) f where f.k > 1 group by 1, 2
    union all
    select t.profilo_id, 5, t.n from (select g.*, row_number() over (partition by g.profilo_id order by g.n) as k from segnate g) t where t.k = 15
  ), validi as (
    select a.profilo_id, a.livello, greatest(a.n, (select min(c.n) from chiamate c where c.chiamata_il > k.consegnata_il)) as n
    from arrivi a join private.tombola_cartelle k on k.profilo_id = a.profilo_id
    where exists (select 1 from chiamate c where c.chiamata_il > k.consegnata_il)
  ), posti as (
    select v.*, s.attivi[v.livello] and rank() over (partition by v.livello order by v.n) = 1 as primo from validi v
  ), vincenti as (
    select w.livello, w.profilo_id, w.primo, c.id as chiamata_id from posti w join chiamate c on c.n = w.n
    where s.attivi[w.livello] or w.livello = 2 and s.gacha
  ), via as (
    delete from public.tombola_premi q where not exists (select 1 from vincenti v where v.livello = q.livello and v.profilo_id = q.profilo_id)
  )
  insert into public.tombola_premi as q (livello, profilo_id, chiamata_id, primo) select v.livello, v.profilo_id, v.chiamata_id, v.primo from vincenti v
  on conflict (livello, profilo_id) do update set chiamata_id = excluded.chiamata_id, primo = excluded.primo
    where (q.chiamata_id, q.primo) is distinct from (excluded.chiamata_id, excluded.primo);


  delete from public.lire d where d.riferimento like 'tombola:%'
    and not exists (select 1 from public.tombola_premi q where q.profilo_id = d.profilo_id and d.riferimento = 'tombola:' || q.livello and private.tombola_lire(s, q.livello, q.primo) > 0);
  insert into public.lire as d (profilo_id, lire, motivo, riferimento)
  select q.profilo_id, private.tombola_lire(s, q.livello, q.primo), private.tombola_nome(q.livello) || ' alla tombola segreta' || case when q.primo then '' else ', consolazione' end, 'tombola:' || q.livello
  from public.tombola_premi q where private.tombola_lire(s, q.livello, q.primo) > 0
  on conflict (profilo_id, riferimento) do update set lire = excluded.lire, motivo = excluded.motivo where (d.lire, d.motivo) is distinct from (excluded.lire, excluded.motivo);

  -- Un gacha a cartella, al suo primo terno. Se il terno salta si toglie solo quello che la regia non ha ancora consegnato.
  delete from public.palline g where g.gioco = 'tombola' and g.consegnata_il is null
    and (not s.gacha or not exists (select 1 from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id where q.livello = 2 and g.riferimento = 'cartella:' || k.id));
  if s.gacha then
    for x in select k.id, k.profilo_id from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id
             where q.livello = 2 order by q.vinto_il, k.id loop
      perform private.pallina_dai(x.profilo_id, 'tombola', 'Terno alla tombola segreta', 'cartella:' || x.id);
    end loop;
  end if;
  update public.tombola_premi q set gacha = y.si from (
    select r.id, r.livello = 2 and exists (select 1 from public.palline g join private.tombola_cartelle k on g.riferimento = 'cartella:' || k.id where g.gioco = 'tombola' and k.profilo_id = r.profilo_id) as si
    from public.tombola_premi r) y
  where y.id = q.id and q.gacha <> y.si;
end;
$$;
create or replace function private.tombola_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  n int := (valori ->> 'evento')::int;
  chi uuid;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.tombola_stato where id = 1 for update;
  if azione = 'consegna' then
    perform private.tombola_consegna();
  elsif azione = 'chiama' then
    perform private.tombola_chiama(n, null);
  elsif azione = 'conferma' then
    -- Se l'hanno segnalato in tanti vale il primo.
    select s.profilo_id into chi from public.tombola_segnalazioni s where s.evento_id = n and s.stato = 'attesa' order by s.id limit 1;
    if not found then raise exception 'La segnalazione non c''è più'; end if;
    perform private.tombola_chiama(n, chi);
  elsif azione = 'rifiuta' then
    update public.tombola_segnalazioni set stato = 'rifiutata' where evento_id = n and stato = 'attesa';
  elsif azione = 'annulla' then
    update public.tombola_chiamate set annullata_il = clock_timestamp() where id = (valori ->> 'chiamata')::bigint and annullata_il is null;
    if found then perform private.tombola_conti(); end if;
  elsif azione = 'imposta' then
    if exists (select 1 from public.tombola_partita) and (valori ? 'coperte' or valori ? 'eventi') then raise exception 'Le cartelle sono già in giro'; end if;
    update public.tombola_stato s set
      attivi = coalesce((select array_agg(v::boolean order by o) from jsonb_array_elements_text(valori -> 'attivi') with ordinality x(v, o)), s.attivi),

      lire = coalesce((select array_agg(v::int order by o) from jsonb_array_elements_text(valori -> 'lire') with ordinality x(v, o)), s.lire),
      gacha = coalesce((valori ->> 'gacha')::boolean, s.gacha),
      coperte = coalesce(valori ->> 'coperte', s.coperte),
      eventi = coalesce((valori ->> 'eventi')::smallint, s.eventi)
    where s.id = 1;
    perform private.tombola_conti();
  elsif azione = 'chiudi' then
    perform private.tombola_chiudi();
  elsif azione = 'riapri' then
    update public.tombola_partita set chiusa_il = null, riaperta = true where id = 1;
    perform private.tombola_conti();
  elsif azione = 'azzera' then
    -- Con gli eventi se ne vanno chiamate, segnalazioni e premi; tombola_conti() toglie lire e gacha non consegnati.
    delete from private.tombola_eventi where true;
    delete from public.tombola_premi where true;
    delete from private.tombola_cartelle where true;
    delete from public.tombola_partita where true;
    perform private.tombola_conti();
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
drop function private.tombola_punti(public.tombola_stato, int, boolean);
alter table public.tombola_stato drop column punti;
delete from public.punti where gioco = 'tombola';

-- ---------------------------------------------------------------- gacha
-- `subito`: i giochi che consegnano da soli. Gli altri aspettano il via della regia. `anno` = cambio anno, `finale` = cerimonia finale.
alter table public.gacha_stato drop column automatici;
alter table public.gacha_stato add column subito text[] not null default '{rota}';
-- Quando la TV ha fatto vedere cosa è uscito: il telefono aspetta questo.
alter table public.palline add column vista_il timestamptz;
-- Un regalo è uno scambio senza niente in cambio.
alter table public.scambi alter column a_pallina drop not null;
-- Chi ha vinto a ogni cambio anno: dopo tre volte tocca al successivo, anche se il gacha l'ha già dato via.
create table private.anni_premiati (
  anno smallint primary key check (anno between 1990 and 2000),
  profilo_id uuid not null references public.profili (id) on delete cascade
);
-- I pezzi del podio, tirati a sorte alla prima estrazione della serata e messi da parte. Quali sono non lo legge nessuno: niente schermate, viste o messaggi che lo dicano.
create table private.riserva (
  posto text primary key,
  gadget_id smallint not null references public.gadget (id) on delete cascade,
  oro boolean not null
);
alter table private.anni_premiati enable row level security;
alter table private.riserva enable row level security;
revoke all on private.anni_premiati, private.riserva from public, anon, authenticated;
grant all on private.anni_premiati, private.riserva to service_role;

create or replace view private.urna as
select g.id as gadget_id, v.oro from public.gadget g
cross join lateral (values (false, g.copie), (true, g.copie_oro)) v(oro, copie)
cross join lateral generate_series(1, v.copie
  - (select count(*) from public.palline p where p.gadget_id = g.id and p.oro = v.oro and p.gioco <> 'antinatale')::int
  - (select count(*) from public.asta_lotti l where l.gadget_id = g.id and l.oro = v.oro and l.stato in ('aperto', 'sospeso'))::int
  - (select count(*) from private.riserva r where r.gadget_id = g.id and r.oro = v.oro)::int);

-- Le palline chiuse che pescheranno dall'urna: quelle del podio hanno già il loro pezzo.
create or replace function private.palline_libere(quale smallint default null) returns int language sql stable set search_path = '' as $$
  with chiuse as (
    select p.serie from public.palline p where p.aperta_il is null and not exists (select 1 from private.riserva r where p.gioco = 'podio' and r.posto = p.riferimento)
  )
  select least(
    (select count(*) from private.urna) - (select count(*) from chiuse),
    case when quale is not null then
      (select count(*) from private.urna u join public.gadget g on g.id = u.gadget_id where g.serie = quale) - (select count(*) from chiuse c where c.serie = quale) end)::int;
$$;

drop function private.pesca(smallint);
create function private.pesca(quale smallint, foil boolean default null) returns table (gadget_id smallint, oro boolean) language sql set search_path = '' as $$
  select u.gadget_id, u.oro from private.urna u join public.gadget g on g.id = u.gadget_id
  where (foil is null or u.oro = foil) and case when quale is not null then g.serie = quale
    else (select count(*) from private.urna x join public.gadget y on y.id = x.gadget_id where y.serie = g.serie)
         > (select count(*) from public.palline p where p.aperta_il is null and p.serie = g.serie) end
  order by random() limit 1;
$$;

-- Podio: tre al primo e due al secondo, uno foil; al terzo uno foil. Si mette da parte una volta sola, con il blocco su gacha_stato già preso.
create function private.riserva_fai() returns void language plpgsql set search_path = '' as $$
declare
  x text;
begin
  if exists (select 1 from private.riserva) or exists (select 1 from public.palline where gioco = 'podio') then return; end if;
  foreach x in array array['posto:1:foil', 'posto:2:foil', 'posto:3:foil', 'posto:1:a', 'posto:1:b', 'posto:2:a'] loop
    continue when private.palline_libere() <= 0;
    insert into private.riserva (posto, gadget_id, oro) select x, k.gadget_id, k.oro from private.pesca(null, x like '%:foil') k;
  end loop;
end;
$$;

create or replace function private.pallina_dai(chi uuid, gioco text, motivo text, riferimento text, quando timestamptz default clock_timestamp(), serie smallint default null)
returns bigint language plpgsql set search_path = '' as $$
declare
  n bigint;
  sue text[];
begin
  select s.subito into sue from public.gacha_stato s where s.id = 1 for update;
  select p.id into n from public.palline p where p.gioco = pallina_dai.gioco and p.riferimento = pallina_dai.riferimento;
  if found then return n; end if;
  perform private.riserva_fai();
  if private.palline_libere(pallina_dai.serie) <= 0 and not exists (select 1 from private.riserva r where pallina_dai.gioco = 'podio' and r.posto = pallina_dai.riferimento) then return null; end if;
  insert into public.palline (profilo_id, gioco, motivo, riferimento, vinta_il, serie, consegnata_il)
  values (chi, pallina_dai.gioco, pallina_dai.motivo, pallina_dai.riferimento, quando, pallina_dai.serie,
          case when pallina_dai.gioco = 'regia' or case when pallina_dai.gioco in ('podio', 're') then 'finale' else pallina_dai.gioco end = any (sue)
            then greatest(quando, clock_timestamp()) end) returning id into n;
  return n;
end;
$$;

create or replace function private.pallina_apri(pallina bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.palline;
  g smallint;
  o boolean;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  select * into p from public.palline where id = pallina and profilo_id = (select auth.uid()) for update;
  if not found then raise exception 'Questo gacha non è tuo'; end if;
  if p.aperta_il is not null then return; end if;
  if p.consegnata_il is null then raise exception 'La regia non l''ha ancora consegnato'; end if;
  if clock_timestamp() < p.vinta_il then raise exception 'Un attimo di pazienza'; end if;
  if p.gioco = 'podio' then delete from private.riserva r where r.posto = p.riferimento returning r.gadget_id, r.oro into g, o; end if;
  if g is null then
    perform private.riserva_fai();
    select k.gadget_id, k.oro into g, o from private.pesca(p.serie) k;
  end if;
  if g is null then raise exception 'I pezzi sono finiti, chiedi alla regia'; end if;
  update public.palline set gadget_id = g, oro = o, aperta_il = clock_timestamp() where id = p.id;
end;
$$;

create function private.pallina_vista(pallina bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  update public.palline set vista_il = clock_timestamp() where id = pallina and aperta_il is not null and vista_il is null;
end;
$$;
create function public.pallina_vista(pallina bigint) returns void language sql set search_path = '' as $$ select private.pallina_vista(pallina); $$;

create or replace function private.palline_missioni() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  chi uuid := case tg_op when 'DELETE' then old.profilo_id else new.profilo_id end;
begin
  if exists (select 1 from public.missioni where profilo_id = chi and stato = 'riuscita' and valida) then
    if tg_op = 'UPDATE' then
      perform private.pallina_dai(chi, 'missioni', 'Prima missione riuscita', 'prima:' || chi);
    end if;
  else
    delete from public.palline where gioco = 'missioni' and riferimento = 'prima:' || chi and aperta_il is null;
  end if;
  return null;
end;
$$;

drop function private.palline_anno(int, boolean);
delete from public.palline where gioco in ('squizz', 'houston') and consegnata_il is null;

-- Un gacha al primo in classifica quando si lascia un anno giocato: una volta per anno, al massimo tre a testa, a pari punti si tira a sorte. In cerimonia il limite non vale.
create function private.premio_anno(a int, cerimonia boolean) returns boolean language plpgsql set search_path = '' as $$
declare
  primo uuid;
begin
  perform 1 from public.gacha_stato where id = 1 for update;
  if a is null or a not between 1990 and 2000 or exists (select 1 from public.palline p where p.gioco = 'anno' and p.riferimento = 'anno:' || a)
     or not exists (select 1 from public.squizz_round r where r.anno = a and r.stato = 'chiuso' and r.tipo <> 'videogioco' and jsonb_array_length(r.esiti) > 0) then
    return false;
  end if;
  select c.profilo_id into primo from public.classifica c
  where c.totale > 0 and (cerimonia or 3 > (select count(*) from private.anni_premiati x join public.palline p on p.gioco = 'anno' and p.riferimento = 'anno:' || x.anno where x.profilo_id = c.profilo_id))
  order by c.totale desc, random() limit 1;
  if primo is null or private.pallina_dai(primo, 'anno', 'Primo in classifica alla fine del ' || a, 'anno:' || a) is null then return false; end if;
  insert into private.anni_premiati (anno, profilo_id) values (a, primo) on conflict (anno) do update set profilo_id = excluded.profilo_id;
  return true;
end;
$$;

-- Da qualunque parte cambi l'anno in corso. Il 2000 aspetta la cerimonia finale; accendere e spegnere la prova non è un cambio anno.
create function private.anno_lasciato() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- La TV dice chi ha vinto prima di presentare l'anno nuovo: la presentazione parte 10 secondi dopo.
  if private.premio_anno(old.anno, false) and new.modulo = 'anni' then
    update public.anni_stato set inizia_il = clock_timestamp() + interval '10 seconds' where id = 1 and anno = new.anno;
  end if;
  return null;
end;
$$;
create trigger anno_lasciato after update of anno on public.serata for each row
  when (old.anno is distinct from new.anno and old.anno between 1990 and 1999 and old.prova = new.prova) execute function private.anno_lasciato();

-- La chiama la regia, una volta sola. In coda dal meno al più importante: l'anno ancora aperto, le tre categorie, il re dello Squizz, il podio dal terzo al primo.
create function private.cerimonia() returns void language plpgsql set search_path = '' as $$
declare
  c record;
  x text;
  oggi smallint := (select anno from public.serata where id = 1);
  ultimo smallint;
begin
  if exists (select 1 from public.palline where gioco in ('podio', 're')) then raise exception 'La cerimonia è già stata fatta'; end if;
  if exists (select 1 from public.squizz_round where stato = 'aperto') then raise exception 'Prima finisci la domanda in corso'; end if;
  if not exists (select 1 from public.classifica where totale > 0) then raise exception 'Nessuno ha ancora fatto punti'; end if;
  update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, categorie = null where id = 1 returning anno into ultimo;
  perform private.squizz_punti_anno(ultimo);
  perform private.premio_anno(oggi, true);
  perform private.premio_anno(2000, true);
  perform private.riserva_fai();
  -- Tutti gli anni insieme, fuori serie compresi. Il 1989 è di prova e i videogiochi non contano.
  for c in
    with fatte as (
      select r.categoria, (e ->> 'p')::uuid as chi, (e ->> 'punti')::int as punti, (e ->> 'ok')::boolean as ok, (e ->> 'ms')::int as ms
      from public.squizz_round r, jsonb_array_elements(r.esiti) e where r.stato = 'chiuso' and r.tipo <> 'videogioco' and r.anno not in (1, 1989)
    ), gare as (
      select f.*, v.gara from fatte f cross join lateral (values (f.categoria), ('squizz')) v(gara) where v.gara is not null
    )
    select distinct on (n.o) n.gara, n.nome, g.chi from (select gara, chi, sum(punti) as punti, count(*) filter (where ok) as giuste, sum(ms) as ms from gare group by 1, 2) g
    join (values (1, 'cultura', 'Re della cultura'), (2, 'musica', 'Re della musica'), (3, 'ogay', 'Re di Ogay'), (4, 'squizz', 'Re dello Squizz')) n(o, gara, nome) using (gara)
    where g.punti > 0 order by n.o, g.punti desc, g.giuste desc, g.ms
  loop
    perform private.pallina_dai(c.chi, 're', c.nome || ' di tutta la serata', c.gara);
  end loop;
  for c in select * from (select k.profilo_id, row_number() over (order by k.totale desc, random()) as o from public.classifica k where k.totale > 0) z where z.o <= 3 order by z.o desc loop
    foreach x in array case c.o when 1 then array['a', 'b', 'foil'] when 2 then array['a', 'foil'] else array['foil'] end loop
      perform private.pallina_dai(c.profilo_id, 'podio', 'Podio finale, posto ' || c.o, 'posto:' || c.o || ':' || x);
    end loop;
  end loop;
end;
$$;

create or replace function private.gacha_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  chi uuid;
  n bigint := (valori ->> 'pallina')::bigint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  if azione = 'dai' then
    for chi in select x::uuid from jsonb_array_elements_text(valori -> 'chi') x loop
      if private.pallina_dai(chi, 'regia', coalesce(nullif(valori ->> 'motivo', ''), 'Regalo della regia'), (valori ->> 'richiesta') || ':' || chi) is null then
        raise exception 'I pezzi rimasti non bastano';
      end if;
    end loop;
  elsif azione = 'consegna' then
    -- Il momento del gacha: da qui il telefono di chi l'ha vinto può aprirlo.
    update public.palline set consegnata_il = clock_timestamp()
    where consegnata_il is null and vinta_il <= clock_timestamp() and id in (select x::bigint from jsonb_array_elements_text(valori -> 'ids') x);
  elsif azione = 'togli' then
    -- Il pezzo torna nell'urna.
    delete from public.palline where id = n and gioco <> 'antinatale';
  elsif azione = 'sposta' then
    update public.palline set profilo_id = (valori ->> 'a')::uuid where id = n;
    update public.scambi set stato = 'ritirato' where stato = 'proposto' and n in (da_pallina, a_pallina);
  elsif azione = 'finale' then
    perform private.cerimonia();
  elsif azione = 'antinatale' then
    perform private.antinatale_collega(valori ->> 'di', (valori ->> 'a')::uuid);
  elsif azione = 'immagini' then
    -- Chiavi: "4" è il modello 4, "4f" la sua versione foil.
    insert into public.gadget_immagini (gadget_id, oro, immagine) select rtrim(k, 'f')::smallint, k like '%f', v from jsonb_each_text(valori) x(k, v)
    on conflict (gadget_id, oro) do update set immagine = excluded.immagine;
  elsif azione = 'subito' then
    update public.gacha_stato set subito = array_remove(subito, valori ->> 'gioco')
      || case when (valori ->> 'attivo')::boolean then array[valori ->> 'gioco'] else '{}'::text[] end where id = 1;
  elsif azione = 'azzera' then
    -- I pezzi dell'Antinatale restano, e tornano a chi li aveva prima degli scambi.
    delete from public.palline where gioco <> 'antinatale';
    delete from private.riserva where true;
    delete from private.anni_premiati where true;
    update public.scambi set stato = 'ritirato' where stato = 'proposto';
    update public.palline p set profilo_id = x.profilo_id from public.antinatale_gacha x
    where p.riferimento = 'pezzo:' || x.gadget_id and p.gioco = 'antinatale' and x.profilo_id is not null and p.profilo_id <> x.profilo_id;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

create or replace function private.scambio(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
  mia public.palline;
  sua public.palline;
  s public.scambi;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  if azione = 'proponi' then
    select * into mia from public.palline where id = (valori ->> 'mia')::bigint and profilo_id = io and aperta_il is not null and consegnata_il is not null;
    select * into sua from public.palline where id = (valori ->> 'sua')::bigint and profilo_id <> io and aperta_il is not null and consegnata_il is not null;
    if mia.id is null or sua.id is null then raise exception 'Uno dei due pezzi ha già cambiato padrone'; end if;
    insert into public.scambi (da, a, da_pallina, a_pallina) values (io, sua.profilo_id, mia.id, sua.id)
    on conflict (da_pallina, a_pallina) where stato = 'proposto' do nothing;
    return;
  elsif azione = 'regala' then
    if not exists (select 1 from public.profili where id = (valori ->> 'a')::uuid and id <> io) then raise exception 'Scegli a chi regalarlo'; end if;
    update public.palline set profilo_id = (valori ->> 'a')::uuid
    where id = (valori ->> 'mia')::bigint and profilo_id = io and aperta_il is not null and consegnata_il is not null returning * into mia;
    if not found then raise exception 'Questo pezzo non è più tuo'; end if;
    insert into public.scambi (da, a, da_pallina, stato) values (io, mia.profilo_id, mia.id, 'fatto');
    update public.scambi set stato = 'ritirato' where stato = 'proposto' and mia.id in (da_pallina, a_pallina);
    return;
  end if;
  select * into s from public.scambi where id = (valori ->> 'scambio')::bigint and io in (da, a) for update;
  if not found then raise exception 'Scambio sconosciuto'; end if;
  if s.stato <> 'proposto' then return; end if;
  if azione = 'ritira' and io = s.da then
    update public.scambi set stato = 'ritirato' where id = s.id;
  elsif azione = 'rifiuta' and io = s.a then
    update public.scambi set stato = 'rifiutato' where id = s.id;
  elsif azione = 'accetta' and io = s.a then
    update public.palline set profilo_id = case id when s.da_pallina then s.a else s.da end where id in (s.da_pallina, s.a_pallina);
    update public.scambi set stato = 'fatto' where id = s.id;
    -- Le altre proposte sugli stessi pezzi non valgono più.
    update public.scambi set stato = 'ritirato'
    where stato = 'proposto' and (da_pallina in (s.da_pallina, s.a_pallina) or a_pallina in (s.da_pallina, s.a_pallina));
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

create or replace function private.asta_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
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
    perform private.riserva_fai();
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

create or replace function private.asta_avanza() returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into l from public.asta_lotti where stato = 'aperto' for update skip locked;
  if not found or clock_timestamp() < l.scade_il + interval '0.8 seconds' then return; end if;
  update public.asta_lotti set stato = case when migliore is null then 'invenduto' else 'venduto' end where id = l.id;
  if l.migliore is not null then
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, aperta_il, consegnata_il)
    values (l.migliore, 'asta', 'Comprato all''asta', 'lotto:' || l.id, l.gadget_id, l.oro, clock_timestamp(),
      case when (select 'asta' = any (subito) from public.gacha_stato where id = 1) then clock_timestamp() end);
  end if;
end;
$$;

-- ---------------------------------------------------------------- Ruota: due gacha a testa, o senza limite se lo decide la regia
alter table public.rota_stato alter column max_premi set default 2;
alter table public.rota_stato add column senza_limite boolean not null default false;
update public.rota_stato set max_premi = 2 where id = 1;
-- Chi ha già vinto quanto può.
create function private.rota_pieno(chi uuid) returns boolean language sql stable set search_path = '' as $$
  select not s.senza_limite and private.rota_premi(chi) >= s.max_premi from public.rota_stato s where s.id = 1;
$$;
create or replace function private.rota_prossimo(a integer) returns uuid language sql stable set search_path = '' as $$
  select x.chi from (
    select (e ->> 'p')::uuid as chi, sum((e ->> 'punti')::int) as fatti, count(*) filter (where (e ->> 'ok')::boolean) as giuste
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' group by 1) x
  order by private.rota_pieno(x.chi),
    (select count(distinct t.id) from public.rota_turni t left join public.rota_giri g on g.turno_id = t.id and not g.annullato
     where t.profilo_id = x.chi and not t.libera and (t.lasciato or g.id is not null)), x.fatti, x.giuste, random() limit 1;
$$;
create or replace function private.rota_lancia(chi uuid, richiesta uuid, forza real) returns void language plpgsql set search_path = '' as $$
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
    insert into public.rota_turni (profilo_id, libera) values (chi, true) returning * into t;
  end if;

  perform 1 from public.gacha_stato where id = 1 for update;
  perform private.riserva_fai();
  perform private.rota_aggiorna();
  select count(*) + 1 into n from public.rota_giri x where x.turno_id = t.id and not x.annullato;
  -- Probabilità uguale per ogni spicchio, a ogni giro e per tutti.
  select * into sp from public.rota_spicchi where attivo order by random() limit 1;
  e := case when sp.tipo = 'gadget' and private.rota_pieno(chi) then 'niente' else sp.tipo end;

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
create or replace function private.rota_regia(azione text, valori jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  chi uuid := (valori ->> 'profilo_id')::uuid;
  g public.rota_giri;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.rota_stato where id = 1 for update;
  if azione = 'turno' then
    chi := coalesce(chi, private.rota_prossimo((valori ->> 'anno')::int));
    if chi is null then raise exception 'Scegli chi gira'; end if;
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
  elsif azione = 'senza_limite' then
    update public.rota_stato set senza_limite = (valori ->> 'attiva')::boolean where id = 1;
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

-- ---------------------------------------------------------------- avatar 3D finito, per telefoni e TV: si crea una volta sola, dalla TV o dalla regia
create table public.avatar_modelli (
  profilo_id uuid primary key references public.profili (id) on delete cascade,
  modello text not null check (char_length(modello) <= 1500000),
  aggiornato_il timestamptz not null default clock_timestamp()
);
alter table public.avatar_modelli enable row level security;
revoke all on public.avatar_modelli from public, anon, authenticated;
grant select on public.avatar_modelli to authenticated;
grant all on public.avatar_modelli to service_role;
create policy "membri leggono" on public.avatar_modelli for select to authenticated using ((select private.e_membro()));
create function private.avatar_salva(chi uuid, modello text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  insert into public.avatar_modelli as m (profilo_id, modello) values (chi, avatar_salva.modello)
  on conflict (profilo_id) do update set modello = excluded.modello, aggiornato_il = clock_timestamp();
end;
$$;
create function public.avatar_salva(chi uuid, modello text) returns void language sql set search_path = '' as $$ select private.avatar_salva(chi, modello); $$;
create or replace function private.faccia_salva(chi uuid, foto text, avatar text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.e_staff() or (private.e_membro() and chi = (select auth.uid()))) then raise exception 'Questa faccia non è tua'; end if;
  if foto is not null then
    -- Il modello 3D era della foto di prima.
    delete from public.avatar_modelli where profilo_id = chi;
    insert into public.facce as f (profilo_id, faccia, avatar) values (chi, foto, faccia_salva.avatar)
    on conflict (profilo_id) do update set faccia = excluded.faccia, avatar = excluded.avatar, aggiornata_il = clock_timestamp();
  else
    update public.facce f set avatar = faccia_salva.avatar, aggiornata_il = clock_timestamp() where f.profilo_id = chi;
    if not found then raise exception 'Prima serve la foto'; end if;
  end if;
  update public.profili set faccia_il = clock_timestamp() where id = chi;
end;
$$;

-- ---------------------------------------------------------------- accesso senza password: link personale, una volta sola
create table private.ingressi (
  impronta text primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  scade_il timestamptz not null default clock_timestamp() + interval '1 hour',
  usato_il timestamptz
);
alter table private.ingressi enable row level security;
revoke all on private.ingressi from public, anon, authenticated;
grant all on private.ingressi to service_role;
-- Il codice si vede solo adesso: nel database resta la sua impronta. Uno nuovo annulla quelli di prima.
create function private.ingresso_crea(chi uuid) returns text language plpgsql security definer set search_path = '' as $$
declare
  codice text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  -- La regia per chiunque, gli altri solo per sé: serve a chi installa l'app su iPhone, che parte senza sapere chi è.
  if not private.e_staff() and (chi is distinct from (select auth.uid()) or not private.e_membro()) then raise exception 'Solo per la regia'; end if;
  delete from private.ingressi where profilo_id = chi;
  insert into private.ingressi (impronta, profilo_id) values (encode(sha256(convert_to(codice, 'UTF8')), 'hex'), chi);
  return codice;
end;
$$;
create function public.ingresso_crea(chi uuid) returns text language sql set search_path = '' as $$ select private.ingresso_crea(chi); $$;
-- La chiama solo la funzione "accesso". Due telefoni con lo stesso link: entra il primo.
create function private.ingresso_usa(codice text) returns uuid language sql security definer set search_path = '' as $$
  update private.ingressi set usato_il = clock_timestamp()
  where impronta = encode(sha256(convert_to(codice, 'UTF8')), 'hex') and usato_il is null and scade_il > clock_timestamp() returning profilo_id;
$$;
create function public.ingresso_usa(codice text) returns uuid language sql set search_path = '' as $$ select private.ingresso_usa(codice); $$;

-- ---------------------------------------------------------------- modalità prova
create or replace function private.tabelle_serata() returns text[] language sql immutable set search_path = '' as $$
  select array['public.punti', 'public.lire', 'public.palline', 'public.scambi', 'private.riserva', 'private.anni_premiati', 'public.squizz_round', 'private.squizz_soluzioni', 'private.squizz_risposte',
    'public.squizz_immagini', 'public.rota_turni', 'public.rota_giri', 'public.asta_lotti', 'public.missioni', 'public.missioni_accuse',
    'public.missioni_contestazioni', 'public.missioni_decisioni', 'public.icone_scontri', 'private.icone_voti',
    'public.fotten_incontri', 'public.fotten_partite', 'public.fotten_partecipanti',
    'public.tombola_partita', 'private.tombola_eventi', 'private.tombola_cartelle', 'public.tombola_chiamate', 'public.tombola_segnalazioni', 'public.tombola_premi'];
$$;
create or replace function private.serata_svuota() returns void language plpgsql set search_path = '' as $$
declare
  t text[] := private.tabelle_serata();
begin
  for i in reverse cardinality(t) .. 1 loop
    execute format('delete from %s where true', t[i]);
  end loop;
  update public.rota_spicchi set attivo = true where not attivo;
  update public.squizz_stato set anno = null, attivo = false, prossimo_il = null, extra = null, promemoria_il = null where id = 1;
  update public.missioni_stato set attive = false, pausa = false where id = 1;
  update public.rota_stato set libera = false, senza_limite = false where id = 1;
  perform private.fotten_tabellone();
  perform private.antinatale_collega(x.di, x.profilo_id) from (select distinct di, profilo_id from public.antinatale_gacha where profilo_id is not null) x;
end;
$$;

-- Rifà punti e lire di tutta la serata dai risultati già scritti: dopo un cambio di regole, e quando la festa torna dopo una prova.
create function private.conti_rifai() returns void language plpgsql set search_path = '' as $$
begin
  update public.squizz_round r set categoria = coalesce(private.squizz_categoria(r), case when r.categoria in ('ogay', 'musica', 'cultura') then r.categoria else 'cultura' end)
  where r.stato = 'chiuso' and r.tipo <> 'videogioco'
    and r.categoria is distinct from coalesce(private.squizz_categoria(r), case when r.categoria in ('ogay', 'musica', 'cultura') then r.categoria else 'cultura' end);
  perform private.squizz_punti_anno(x.anno) from (select distinct anno from public.squizz_round) x;
  perform private.fotten_punti();
  perform private.tombola_conti();
end;
$$;
create or replace function private.prova_regia(azione text) returns void language plpgsql security definer set search_path = '' as $$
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
      'attive', (select attive from public.missioni_stato), 'pausa', (select pausa from public.missioni_stato), 'libera', (select libera from public.rota_stato), 'senza_limite', (select senza_limite from public.rota_stato),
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
    update public.rota_stato set libera = (i.r ->> 'libera')::boolean, senza_limite = coalesce((i.r ->> 'senza_limite')::boolean, false) where id = 1;
    update public.rota_spicchi set attivo = false where i.r -> 'spenti' @> to_jsonb(id);
    -- Chi si è iscritto durante la prova trova comunque i suoi pezzi dell'Antinatale. Quelli già salvati restano di chi li ha.
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, vinta_il, aperta_il)
    select x.profilo_id, 'antinatale', 'Vinto all''Antinatale', 'pezzo:' || x.gadget_id, x.gadget_id, false, '2026-12-19 23:00+01', '2026-12-19 23:00+01'
    from public.antinatale_gacha x where x.profilo_id is not null on conflict (gioco, riferimento) do nothing;
    update public.serata set prova = false, anno = (i.r ->> 'anno')::smallint, mezzanotte = (i.r ->> 'mezzanotte')::timestamptz where id = 1;
    perform private.conti_rifai();
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- ---------------------------------------------------------------- permessi
revoke all on function private.squizz_lire_anno(int), private.fotten_vincitore(), private.pesca(smallint, boolean), private.riserva_fai(), private.premio_anno(int, boolean),
  private.anno_lasciato(), private.cerimonia(), private.rota_pieno(uuid), private.conti_rifai() from public, anon, authenticated;
revoke all on function private.squizz_rispondi(bigint, smallint, bigint, timestamptz), public.squizz_rispondi(bigint, smallint, bigint, timestamptz),
  private.pallina_vista(bigint), public.pallina_vista(bigint), private.avatar_salva(uuid, text), public.avatar_salva(uuid, text),
  private.ingresso_crea(uuid), public.ingresso_crea(uuid) from public, anon;
grant execute on function private.squizz_rispondi(bigint, smallint, bigint, timestamptz), public.squizz_rispondi(bigint, smallint, bigint, timestamptz),
  private.pallina_vista(bigint), public.pallina_vista(bigint), private.avatar_salva(uuid, text), public.avatar_salva(uuid, text),
  private.ingresso_crea(uuid), public.ingresso_crea(uuid) to authenticated;
revoke all on function private.ingresso_usa(text), public.ingresso_usa(text) from public, anon, authenticated;
grant execute on function private.ingresso_usa(text), public.ingresso_usa(text) to service_role;

-- Ciò che è già registrato passa alle regole nuove.
select private.conti_rifai();
