-- Richieste di Mirko sulla regia: Squizz fuori serie per categorie, e gacha che aspettano la conferma della regia.
-- Non cancella nessun dato: le istruzioni "delete" sono dentro le funzioni, per annulli e correzioni.

-- ================================================================== gacha in coda

alter table public.palline add column consegnata_il timestamptz default clock_timestamp();
comment on column public.palline.consegnata_il is 'Vuota = in coda: vinto, ma la regia non ha ancora dato il via alla consegna. I regali della regia nascono consegnati.';
comment on column public.gacha_stato.automatici is 'Giochi le cui vincite entrano in coda da sole. Ruota e asta ci entrano sempre. Consegna sempre la regia.';

create or replace function private.pallina_dai(chi uuid, gioco text, motivo text, riferimento text,
                                    quando timestamptz default clock_timestamp(), serie smallint default null) returns bigint
language plpgsql set search_path = '' as $$
declare
  n bigint;
begin
  perform 1 from public.gacha_stato where id = 1 for update;
  select p.id into n from public.palline p where p.gioco = pallina_dai.gioco and p.riferimento = pallina_dai.riferimento;
  if found then return n; end if;
  if private.palline_libere(pallina_dai.serie) <= 0 then return null; end if;
  insert into public.palline (profilo_id, gioco, motivo, riferimento, vinta_il, serie, consegnata_il)
  values (chi, pallina_dai.gioco, pallina_dai.motivo, pallina_dai.riferimento, quando, pallina_dai.serie,
          case when pallina_dai.gioco = 'regia' then clock_timestamp() end) returning id into n;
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
  if not found then raise exception 'Questo gacha non è tuo'; end if;
  if p.aperta_il is not null then return; end if;
  if p.consegnata_il is null then raise exception 'La regia non l''ha ancora consegnato'; end if;
  if clock_timestamp() < p.vinta_il then raise exception 'Un attimo di pazienza'; end if;
  select * into u from private.pesca(p.serie);
  if not found then raise exception 'I pezzi sono finiti, chiedi alla regia'; end if;
  update public.palline set gadget_id = u.gadget_id, oro = u.oro, aperta_il = clock_timestamp() where id = p.id;
end;
$$;

create or replace function private.scambio(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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

-- I premi di un anno di Squizz: uno a chi vince l'anno, uno al migliore nei prezzi. A pari punti, il più veloce.
-- Quelli ancora in coda seguono il vincitore, se cambia. automatica: true = solo i giochi accesi, null = solo il ricalcolo.
create or replace function private.palline_anno(a int, automatica boolean) returns void
language plpgsql set search_path = '' as $$
declare
  g text;
  chi uuid;
begin
  if a is null or a not between 1990 and 2000 then return; end if;
  foreach g in array array['squizz', 'houston'] loop
    chi := null;
    select (e ->> 'p')::uuid into chi
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and (g = 'squizz' or r.tipo = 'prezzo')
    group by 1 having sum((e ->> 'punti')::int) > 0
    order by sum((e ->> 'punti')::int) desc, count(*) filter (where (e ->> 'ok')::boolean) desc, sum((e ->> 'ms')::int) limit 1;
    if chi is null then
      delete from public.palline p where p.gioco = g and p.riferimento = 'anno:' || a and p.consegnata_il is null;
    else
      update public.palline p set profilo_id = chi where p.gioco = g and p.riferimento = 'anno:' || a and p.consegnata_il is null and p.profilo_id <> chi;
      if automatica is not null and not (automatica and not (select g = any (automatici) from public.gacha_stato where id = 1)) then
        perform private.pallina_dai(chi, g, case g when 'squizz' then 'Squizz ' || a || ', primo posto' else 'Re dei prezzi del ' || a end, 'anno:' || a);
      end if;
    end if;
  end loop;
end;
$$;

create or replace function private.gacha_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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
  elsif azione = 'anno' then
    perform private.palline_anno((valori ->> 'anno')::int, false);
  elsif azione = 'podio' then
    -- Una a testa ai primi tre della classifica generale, in coda dal terzo al primo: si consegnano uno alla volta.
    if exists (select 1 from public.palline where gioco = 'podio') then raise exception 'Il podio è già stato premiato'; end if;
    perform private.pallina_dai(c.profilo_id, 'podio', 'Podio finale, posto ' || c.o, 'posto:' || c.o)
    from (select k.profilo_id, row_number() over (order by k.totale desc, k.nome) as o from public.classifica k where k.totale > 0) c where c.o <= 3 order by c.o desc;
  elsif azione = 'antinatale' then
    perform private.antinatale_collega(valori ->> 'di', (valori ->> 'a')::uuid);
  elsif azione = 'immagini' then
    -- Chiavi: "4" è il modello 4, "4f" la sua versione foil.
    insert into public.gadget_immagini (gadget_id, oro, immagine) select rtrim(k, 'f')::smallint, k like '%f', v from jsonb_each_text(valori) x(k, v)
    on conflict (gadget_id, oro) do update set immagine = excluded.immagine;
  elsif azione = 'automatico' then
    update public.gacha_stato set automatici = array_remove(automatici, valori ->> 'gioco')
      || case when (valori ->> 'attivo')::boolean then array[valori ->> 'gioco'] else '{}'::text[] end where id = 1;
  elsif azione = 'azzera' then
    -- I pezzi dell'Antinatale restano, e tornano a chi li aveva prima degli scambi.
    delete from public.palline where gioco <> 'antinatale';
    update public.scambi set stato = 'ritirato' where stato = 'proposto';
    update public.palline p set profilo_id = x.profilo_id from public.antinatale_gacha x
    where p.riferimento = 'pezzo:' || x.gadget_id and p.gioco = 'antinatale' and x.profilo_id is not null and p.profilo_id <> x.profilo_id;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

create or replace function private.asta_avanza() returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into l from public.asta_lotti where stato = 'aperto' for update skip locked;
  if not found or clock_timestamp() < l.scade_il + interval '0.8 seconds' then return; end if;
  update public.asta_lotti set stato = case when migliore is null then 'invenduto' else 'venduto' end where id = l.id;
  if l.migliore is not null then
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, aperta_il, consegnata_il)
    values (l.migliore, 'asta', 'Comprato all''asta', 'lotto:' || l.id, l.gadget_id, l.oro, clock_timestamp(), null);
  end if;
end;
$$;

create or replace function private.asta_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
begin
  select * into l from public.asta_lotti where stato = 'aperto' for update;
  if not found then return null; end if;
  if l.migliore is null or clock_timestamp() < l.scade_il then
    update public.asta_lotti set stato = 'sospeso' where id = l.id;
  else
    update public.asta_lotti set stato = 'venduto' where id = l.id;
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, aperta_il, consegnata_il)
    values (l.migliore, 'asta', 'Comprato all''asta', 'lotto:' || l.id, l.gadget_id, l.oro, clock_timestamp(), null);
  end if;
  return null;
end;
$$;

-- ================================================================== Squizz fuori serie

alter table public.squizz_stato add column categorie text[]
  check (cardinality(categorie) > 0 and categorie <@ '{cultura,prezzi,hit,cartoni,videogiochi}');
comment on column public.squizz_stato.categorie is 'Fuori serie: da quali categorie si pesca. Null = serie normale dell''anno. I cartoni non hanno ancora materiale.';

-- Tutto ciò che non è ancora uscito. "scorta" = non serve alla serie del suo anno; "avanzo" = si può usare senza rovinare un anno da giocare.
create view private.squizz_magazzino with (security_invoker = true) as
select x.*, x.anno > 1989 and (x.scorta or x.anno < (select max(r.anno) from public.squizz_round r where r.anno > 1989)) is true as avanzo
from (
  select anno, posizione, 'domanda' as tipo, 'cultura' as categoria, posizione > 25 as scorta from materiale.squizz_domande
  union all select anno, posizione, 'prezzo', 'prezzi', false from materiale.houston_prezzi where posizione is not null and not riserva
  union all select anno, posizione, 'brano', 'hit', posizione > 30 from materiale.squizz_brani
  union all select 1::smallint, posizione, 'videogioco', 'videogiochi', true from materiale.squizz_videogiochi) x
where not private.squizz_usata(x.anno, x.tipo, x.posizione);
revoke all on private.squizz_magazzino from public, anon, authenticated;

create or replace function private.squizz_apri(s public.squizz_stato) returns boolean
language plpgsql set search_path = '' as $$
declare
  p int;
  q int;
  m record;
begin
  if s.categorie is not null then
    -- Fuori serie: prima si sorteggia la categoria, poi la domanda. Di un anno solo escono prima le riserve; dei brani, prima i migliori.
    with liberi as (
      select * from private.squizz_magazzino x where x.categoria = any (s.categorie) and (s.brani_pronti or x.tipo in ('domanda', 'prezzo'))
        and (x.categoria = 'videogiochi' or case when s.anno = 0 then x.avanzo else x.anno = s.anno end)
    ), sorte as (
      select categoria from (select distinct categoria from liberi) t order by random() limit 1
    )
    select l.* into m from liberi l join sorte using (categoria)
    order by s.anno > 0 and not l.scorta, case when l.tipo in ('brano', 'videogioco') then l.posizione end, random() limit 1;
    if not found then return false; end if;
    -- Dentro un anno le posizioni fino alla 60 sono della serie e dei suoi brani di scorta.
    select greatest(case when s.anno = 0 then 0 else 60 end, coalesce(max(r.posizione), 0)) + 1 into p from public.squizz_round r where r.anno = s.anno;
    perform private.squizz_crea(s, p, m.anno, m.posizione, m.tipo);
    return true;
  end if;

  if s.anno = 1 then
    -- Colonne sonore dei videogiochi, dalla più facile.
    select x.posizione into q from materiale.squizz_videogiochi x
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
       and exists (select 1 from materiale.houston_prezzi x where x.anno = s.anno and x.posizione = p and not x.riserva) then
      perform private.squizz_crea(s, p, s.anno, p, 'prezzo');
      return true;
    end if;
    if s.brani_pronti and not private.squizz_usata(s.anno, 'brano', p)
       and exists (select 1 from materiale.squizz_brani x where x.anno = s.anno and x.posizione = p) then
      perform private.squizz_crea(s, p, s.anno, p, 'brano');
      return true;
    end if;
    -- Le posizioni oltre la 30 sono solo brani di scorta: niente domande al loro posto.
    continue when p > 30;
    -- La domanda di quella posizione, altrimenti una riserva: le posizioni oltre la 25 e le domande coperte da un prezzo.
    select x.posizione into q from materiale.squizz_domande x
    where x.anno = s.anno and not private.squizz_usata(s.anno, 'domanda', x.posizione)
      and (x.posizione = p or x.posizione > 25
           or exists (select 1 from materiale.houston_prezzi y where y.anno = s.anno and y.posizione = x.posizione and not y.riserva))
    order by x.posizione <> p, x.posizione limit 1;
    continue when q is null;
    perform private.squizz_crea(s, p, s.anno, q, 'domanda');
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
    -- Misto e videogiochi non hanno una serie normale: finite le domande chieste, si fermano.
    if coalesce(s.extra, case when s.anno in (0, 1) then 0 end) = 0 or not private.squizz_apri(s) then
      update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, categorie = null where id = 1;
      -- Anno finito: i suoi premi vanno in coda. Giocato solo fuori serie, conta da dieci domande in su.
      if s.extra is null or (select count(*) from public.squizz_round x where x.anno = s.anno and x.stato = 'chiuso') >= 10 then
        perform private.palline_anno(s.anno, true);
      end if;
    else
      update public.squizz_stato set extra = s.extra - 1 where id = 1 and s.extra is not null;
    end if;
  end if;
end;
$$;

-- I videogiochi non danno mai punti, nemmeno mescolati al resto.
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
    select g.*, case when r.tipo = 'videogioco' then 0 else case when ok then 6 else 0 end + greatest(0, 5 - coalesce(posto, 5))::int end as punti from graduate g
  )
  select coalesce(jsonb_agg(jsonb_build_object('p', profilo_id, 'ok', ok, 'punti', punti, 'ms', ms, 'scelta', scelta, 'valore', valore)
                            order by punti desc, ms), '[]') into e
  from finali;
  update public.squizz_round
  set stato = 'chiuso', categoria = private.squizz_categoria(r), giusta = sol.giusta, soluzione = sol.soluzione, esiti = e where id = r.id;
  perform private.squizz_punti_anno(r.anno);
end;
$$;

create or replace function private.squizz_punti_anno(a int) returns void
language sql set search_path = '' as $$
  with fatte as (
    select r.categoria, (e ->> 'p')::uuid as chi, (e ->> 'punti')::int as punti, (e ->> 'ok')::boolean as ok, (e ->> 'ms')::int as ms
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

create or replace function private.squizz_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
  quali text[];
  a smallint;
  pronti boolean;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.squizz_stato where id = 1 for update;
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
    a := case when quali = '{videogiochi}' then 1 else coalesce((valori ->> 'anno')::smallint, 0) end;
    select brani_pronti into pronti from public.squizz_stato where id = 1;
    if not pronti and quali <@ '{hit,cartoni,videogiochi}' then raise exception 'La TV non ha gli estratti'; end if;
    if not exists (select 1 from private.squizz_magazzino x where x.categoria = any (quali) and (pronti or x.tipo in ('domanda', 'prezzo'))
                   and (x.categoria = 'videogiochi' or case when a = 0 then x.avanzo else x.anno = a end)) then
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
    -- Se cambia il vincitore dell'anno e il suo gacha è ancora in coda, passa a quello giusto.
    perform private.palline_anno(r.anno, null);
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
    perform private.squizz_punti_anno((valori ->> 'anno')::int);
    update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, categorie = null where id = 1;
    perform private.palline_anno((valori ->> 'anno')::int, null);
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

-- Per la regia: quante domande restano, per anno e categoria. Anno 0 = pescando da tutti gli anni, 1 = i videogiochi. Solo numeri.
drop function public.squizz_scorte();
drop function private.squizz_scorte();
create function private.squizz_scorte() returns table (anno int, categoria text, restano int)
language sql stable security definer set search_path = '' as $$
  with resto as materialized (select x.* from private.squizz_magazzino x where private.e_staff())
  select x.anno::int, x.categoria, count(*)::int from resto x group by 1, 2
  union all
  select 0, x.categoria, count(*)::int from resto x where x.avanzo group by 2;
$$;
create function public.squizz_scorte() returns table (anno int, categoria text, restano int)
language sql stable set search_path = '' as $$ select * from private.squizz_scorte(); $$;
revoke all on function private.squizz_scorte(), public.squizz_scorte() from public, anon;
grant execute on function private.squizz_scorte(), public.squizz_scorte() to authenticated;
