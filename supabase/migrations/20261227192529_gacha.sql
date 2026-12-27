-- Gadget come nei distributori a palline: chi vince riceve una pallina chiusa, la apre dal telefono e il pezzo esce a caso
-- tra tutte le copie rimaste. Nessun controllo su chi vince cosa: i doppioni si scambiano.
-- Toglie da public.gadget le colonne del vecchio sistema (un pezzo unico per modello, tutte vuote): nessun premio era ancora assegnato.

drop policy "la regia sposta i gadget" on public.gadget;
revoke update on public.gadget from authenticated;
alter table public.gadget drop column destinazione, drop column vinto_da, drop column vinto_con, drop column vinto_il;
alter table public.gadget
  add column copie smallint not null default 4 check (copie between 0 and 50),
  add column copie_oro smallint not null default 0 check (copie_oro between 0 and 50);
comment on table public.gadget is 'I 18 modelli stampati in 3D, con le copie normali e quelle color oro. I nomi si caricano a parte: non stanno nel repository.';
alter table public.rota_giri drop column gadget_id;
alter table public.asta_lotti add column oro boolean not null default false;
alter table public.asta_stato alter column un_lotto_a_testa set default false;
update public.asta_stato set un_lotto_a_testa = false where id = 1;

create table public.gacha_stato (
  id smallint primary key default 1 check (id = 1),
  -- Giochi che danno palline da soli. Sacra Rota e asta le danno sempre, il resto passa dalla regia.
  automatici text[] not null default '{squizz,houston,missioni}'
);
insert into public.gacha_stato (id) values (1);

create table public.palline (
  id bigint generated always as identity primary key,
  -- Chi ce l'ha adesso: cambia con gli scambi.
  profilo_id uuid not null references public.profili (id) on delete cascade,
  gioco text not null,
  motivo text not null check (char_length(motivo) <= 120),
  riferimento text,
  -- Vuoti finché è chiusa: il pezzo si pesca solo all'apertura.
  gadget_id smallint references public.gadget (id),
  oro boolean,
  vinta_il timestamptz not null default clock_timestamp(),
  aperta_il timestamptz,
  unique (gioco, riferimento),
  check ((gadget_id is null) = (aperta_il is null) and (oro is null) = (aperta_il is null))
);
create index palline_profilo_idx on public.palline (profilo_id);
create index palline_gadget_idx on public.palline (gadget_id);

create table public.scambi (
  id bigint generated always as identity primary key,
  da uuid not null references public.profili (id) on delete cascade,
  a uuid not null references public.profili (id) on delete cascade,
  da_pallina bigint not null references public.palline (id) on delete cascade,
  a_pallina bigint not null references public.palline (id) on delete cascade,
  stato text not null default 'proposto' check (stato in ('proposto', 'fatto', 'rifiutato', 'ritirato')),
  creato_il timestamptz not null default clock_timestamp(),
  check (da <> a)
);
create unique index scambi_uno_per_coppia on public.scambi (da_pallina, a_pallina) where stato = 'proposto';
create index scambi_da_idx on public.scambi (da);
create index scambi_a_idx on public.scambi (a);
create index scambi_a_pallina_idx on public.scambi (a_pallina);

-- L'urna: una riga per ogni pezzo ancora da pescare. Fuori quelli già usciti e quello in vendita all'asta.
create view private.urna as
select g.id as gadget_id, v.oro
from public.gadget g
cross join lateral (values (false, g.copie), (true, g.copie_oro)) v(oro, copie)
cross join lateral generate_series(1, v.copie
  - (select count(*) from public.palline p where p.gadget_id = g.id and p.oro = v.oro)::int
  - (select count(*) from public.asta_lotti l where l.gadget_id = g.id and l.oro = v.oro and l.stato in ('aperto', 'sospeso'))::int);

-- Pezzi non ancora promessi a nessuno: ogni pallina chiusa ne prenota uno.
create function private.palline_libere() returns int
language sql stable set search_path = '' as $$
  select ((select count(*) from private.urna) - (select count(*) from public.palline where aperta_il is null))::int;
$$;

-- Dà una pallina chiusa. La può chiamare qualsiasi gioco: lo stesso riferimento vale una volta sola. Null se i pezzi sono finiti.
create function private.pallina_dai(chi uuid, gioco text, motivo text, riferimento text, quando timestamptz default clock_timestamp()) returns bigint
language plpgsql set search_path = '' as $$
declare
  n bigint;
begin
  perform 1 from public.gacha_stato where id = 1 for update;
  select p.id into n from public.palline p where p.gioco = pallina_dai.gioco and p.riferimento = pallina_dai.riferimento;
  if found then return n; end if;
  if private.palline_libere() <= 0 then return null; end if;
  insert into public.palline (profilo_id, gioco, motivo, riferimento, vinta_il)
  values (chi, pallina_dai.gioco, pallina_dai.motivo, pallina_dai.riferimento, quando) returning id into n;
  return n;
end;
$$;

create function private.pallina_apri(pallina bigint) returns void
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
  select * into u from private.urna order by random() limit 1;
  if not found then raise exception 'I pezzi sono finiti, chiedi alla regia'; end if;
  update public.palline set gadget_id = u.gadget_id, oro = u.oro, aperta_il = clock_timestamp() where id = p.id;
end;
$$;

-- Le palline di un anno di Squizz: una a chi vince l'anno, una al migliore nei prezzi. A pari punti, il più veloce.
create function private.palline_anno(a int, automatica boolean) returns void
language plpgsql set search_path = '' as $$
declare
  g text;
  chi uuid;
begin
  if a is null or a not between 1990 and 2000 then return; end if;
  foreach g in array array['squizz', 'houston'] loop
    continue when automatica and not (select g = any (automatici) from public.gacha_stato where id = 1);
    select (e ->> 'p')::uuid into chi
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and (g = 'squizz' or r.tipo = 'prezzo')
    group by 1 having sum((e ->> 'punti')::int) > 0
    order by sum((e ->> 'punti')::int) desc, count(*) filter (where (e ->> 'ok')::boolean) desc, sum((e ->> 'ms')::int) limit 1;
    if found then
      perform private.pallina_dai(chi, g, case g when 'squizz' then 'Squizz ' || a || ', primo posto' else 'Re dei prezzi del ' || a end, 'anno:' || a);
    end if;
  end loop;
end;
$$;

-- Una pallina a testa alla prima missione riuscita. Se poi la missione viene annullata, la pallina ancora chiusa sparisce.
create function private.palline_missioni() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  chi uuid := case tg_op when 'DELETE' then old.profilo_id else new.profilo_id end;
begin
  if exists (select 1 from public.missioni where profilo_id = chi and stato = 'riuscita' and valida) then
    if tg_op = 'UPDATE' and (select 'missioni' = any (automatici) from public.gacha_stato where id = 1) then
      perform private.pallina_dai(chi, 'missioni', 'Prima missione riuscita', 'prima:' || chi);
    end if;
  else
    delete from public.palline where gioco = 'missioni' and riferimento = 'prima:' || chi and aperta_il is null;
  end if;
  return null;
end;
$$;
create trigger palline_missioni after update of stato, valida or delete on public.missioni
for each row execute function private.palline_missioni();

create function private.scambio(azione text, valori jsonb) returns void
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
    select * into mia from public.palline where id = (valori ->> 'mia')::bigint and profilo_id = io and aperta_il is not null;
    select * into sua from public.palline where id = (valori ->> 'sua')::bigint and profilo_id <> io and aperta_il is not null;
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

create function private.gacha_regia(azione text, valori jsonb) returns void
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
  elsif azione = 'togli' then
    -- Il pezzo torna nell'urna.
    delete from public.palline where id = n;
  elsif azione = 'sposta' then
    update public.palline set profilo_id = (valori ->> 'a')::uuid where id = n;
    update public.scambi set stato = 'ritirato' where stato = 'proposto' and n in (da_pallina, a_pallina);
  elsif azione = 'anno' then
    perform private.palline_anno((valori ->> 'anno')::int, false);
  elsif azione = 'podio' then
    -- Una a testa ai primi tre della classifica generale.
    if exists (select 1 from public.palline where gioco = 'podio') then raise exception 'Il podio è già stato premiato'; end if;
    perform private.pallina_dai(c.profilo_id, 'podio', 'Podio finale', 'posto:' || c.o)
    from (select k.profilo_id, row_number() over (order by k.totale desc, k.nome) as o from public.classifica k where k.totale > 0) c where c.o <= 3;
  elsif azione = 'copie' then
    -- Senza "gadget" vale per tutti i modelli.
    update public.gadget set copie = coalesce((valori ->> 'copie')::smallint, copie), copie_oro = coalesce((valori ->> 'copie_oro')::smallint, copie_oro)
    where id = coalesce((valori ->> 'gadget')::smallint, id);
  elsif azione = 'automatico' then
    update public.gacha_stato set automatici = array_remove(automatici, valori ->> 'gioco')
      || case when (valori ->> 'attivo')::boolean then array[valori ->> 'gioco'] else '{}'::text[] end where id = 1;
  elsif azione = 'azzera' then
    delete from public.palline where true;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- ================================================================== giochi che danno palline

-- Di chi è il turno a fine anno: tra chi ha girato meno volte, l'ultimo di quell'anno.
create or replace function private.rota_prossimo(a int) returns uuid
language sql stable set search_path = '' as $$
  select x.chi from (
    select (e ->> 'p')::uuid as chi, sum((e ->> 'punti')::int) as fatti, count(*) filter (where (e ->> 'ok')::boolean) as giuste
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' group by 1) x
  order by (select count(distinct g.turno_id) from public.rota_giri g join public.rota_turni t on t.id = g.turno_id
            where t.profilo_id = x.chi and not t.libera and not g.annullato), x.fatti, x.giuste, random() limit 1;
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
      -- Finite le domande normali dell'anno, partono le palline.
      if s.extra is null then perform private.palline_anno(s.anno, true); end if;
    else
      update public.squizz_stato set extra = s.extra - 1 where id = 1 and s.extra is not null;
    end if;
  end if;
end;
$$;

create or replace function private.rota_lancia(chi uuid, richiesta uuid, forza real) returns void
language plpgsql set search_path = '' as $$
declare
  s public.rota_stato;
  t public.rota_turni;
  g public.rota_giri;
  n int;
  sp int;
  e text;
  premio boolean := false;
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
    premio := private.palline_libere() > 0;
    if premio then prob := s.probabilita[least(n, cardinality(s.probabilita))]; end if;
    select x.o into sp from unnest(private.rota_spicchi()) with ordinality x(nome, o)
    where (x.nome = 'gadget') = (random() * 100 < prob) order by random() limit 1;
  end if;
  e := (private.rota_spicchi())[sp];
  if e = 'gadget' and t.libera then e := 'niente'; end if;

  insert into public.rota_giri (turno_id, profilo_id, richiesta, numero, spicchio, esito, forza, testo, tocca_a)
  values (t.id, chi, rota_lancia.richiesta, n, sp, e, least(1, greatest(0, coalesce(forza, 0.5))),
          case when e in ('penitenza', 'scarica') then private.rota_penitenza() end,
          case when e = 'penitenza' then chi end) returning * into g;
  if e = 'gadget' then
    -- Compare sul telefono solo quando la ruota si ferma.
    perform private.pallina_dai(chi, 'rota', 'Sacra Rota', 'giro:' || g.id, g.fermo_il);
  elsif e in ('piu', 'meno') then
    insert into public.punti (profilo_id, punti, gioco, motivo, riferimento)
    values (chi, case e when 'piu' then s.punti else -s.punti end, 'rota', 'Sacra Rota', 'giro:' || g.id);
  elsif e = 'lire' then
    insert into public.lire (profilo_id, lire, motivo, riferimento) values (chi, s.lire, 'Sacra Rota', 'giro:' || g.id);
  end if;
  if t.libera or not premio or e = 'gadget' or n >= cardinality(s.probabilita) then
    update public.rota_turni set aperto = false where id = t.id;
  end if;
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
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, aperta_il)
    values (l.migliore, 'asta', 'Comprato all''asta', 'lotto:' || l.id, l.gadget_id, l.oro, clock_timestamp());
  end if;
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
    select u.gadget_id, u.oro into premio from private.urna u order by random() limit 1;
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
-- ================================================================== permessi e porte pubbliche

create function public.pallina_apri(pallina bigint) returns void
language sql set search_path = '' as $$ select private.pallina_apri(pallina); $$;
create function public.scambio(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.scambio(azione, valori); $$;
create function public.gacha_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.gacha_regia(azione, valori); $$;

do $$
declare t text; f record;
begin
  foreach t in array array['gacha_stato', 'palline', 'scambi'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "membri leggono" on public.%I for select to authenticated using ((select private.e_membro()))', t);
  end loop;
  for f in select p.oid::regprocedure as firma, p.proname as nome from pg_catalog.pg_proc p
           join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname ~ '^(pallin|scambio|gacha_)' loop
    execute format('revoke all on function %s from public, anon', f.firma);
    if f.nome in ('pallina_apri', 'scambio', 'gacha_regia') then execute format('grant execute on function %s to authenticated', f.firma); end if;
  end loop;
end $$;
revoke all on private.urna from public, anon, authenticated;

alter publication supabase_realtime add table public.gacha_stato, public.palline, public.scambi;
