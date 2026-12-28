-- Torneo di Fotten, il picchiaduro di Zan. L'app tiene persone, calendario, classifica e punti; il gioco fa gli incontri.
-- Il gioco gira in un riquadro dentro la pagina della TV e parla solo con lei. Se non risponde, i risultati li scrive la regia.

-- ================================================================== sigle: il nome corto per le barre del gioco

create function private.sigla_libera(nome text, chi uuid) returns text
language plpgsql set search_path = '' as $$
declare
  base text := left(upper(regexp_replace(normalize(nome, NFD), '[^A-Za-z0-9]', '', 'g')), 8);
  prova text;
  n int := 1;
begin
  if char_length(base) < 2 then base := rpad(coalesce(nullif(base, ''), 'G'), 2, '1'); end if;
  prova := base;
  while exists (select 1 from public.profili p where p.sigla = prova and p.id <> chi) loop
    n := n + 1;
    prova := left(base, 8 - char_length(n::text)) || n;
  end loop;
  return prova;
end;
$$;

alter table public.profili add column sigla text unique check (sigla ~ '^[A-Z0-9]{2,8}$');
do $$
declare p record;
begin
  for p in select id, nome from public.profili order by creato_il, id loop
    update public.profili set sigla = private.sigla_libera(p.nome, p.id) where id = p.id;
  end loop;
end $$;
alter table public.profili alter column sigla set not null;

create function private.sigla_nuova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Due iscrizioni insieme non devono scegliere la stessa.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sigla'));
  if new.sigla is null then new.sigla := private.sigla_libera(new.nome, new.id); end if;
  return new;
end;
$$;
create trigger sigla_nuova before insert on public.profili for each row execute function private.sigla_nuova();

-- Ognuno la sua, la regia quella di chiunque.
create function private.sigla_salva(chi uuid, nuova text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s text := upper(trim(nuova));
begin
  if not private.e_membro() or (chi <> (select auth.uid()) and not private.e_staff()) then raise exception 'Puoi cambiare solo la tua'; end if;
  if s !~ '^[A-Z0-9]{2,8}$' then raise exception 'Da 2 a 8 lettere o numeri, senza spazi'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sigla'));
  if exists (select 1 from public.profili p where p.sigla = s and p.id <> chi) then raise exception 'Questa è già presa'; end if;
  update public.profili p set sigla = s where p.id = chi;
end;
$$;
create function public.sigla_salva(chi uuid, nuova text) returns void
language sql set search_path = '' as $$ select private.sigla_salva(chi, nuova); $$;

-- ================================================================== tabelle

create table public.fotten_incontri (
  id uuid primary key default gen_random_uuid(),
  ordine int not null,
  a uuid not null references public.profili (id) on delete cascade,
  b uuid not null references public.profili (id) on delete cascade,
  stato text not null default 'da_fare' check (stato in ('da_fare', 'fatto', 'saltato')),
  -- Cresce quando si rigioca: il gioco capisce che deve ripartire da capo.
  tentativo smallint not null default 1,
  -- Chi ha risposto alla chiamata, e con cosa gioca.
  pronto_a text check (pronto_a in ('telefono', 'controller')),
  pronto_b text check (pronto_b in ('telefono', 'controller')),
  round_a smallint check (round_a between 0 and 9),
  round_b smallint check (round_b between 0 and 9),
  -- Vuoto in un incontro fatto = pareggio.
  vincitore uuid references public.profili (id) on delete set null,
  -- Scritto o corretto dalla regia.
  a_mano boolean not null default false,
  giocato_il timestamptz,
  check (a <> b)
);
create index fotten_incontri_a_idx on public.fotten_incontri (a);
create index fotten_incontri_b_idx on public.fotten_incontri (b);
create index fotten_incontri_vincitore_idx on public.fotten_incontri (vincitore);

create table public.fotten_stato (
  id smallint primary key default 1 check (id = 1),
  -- tabellone = lo schermo è dell'app, con la musica di sottofondo; gioco = lo schermo e l'audio sono di Fotten.
  fase text not null default 'tabellone' check (fase in ('tabellone', 'gioco')),
  -- Partita libera: fuori dal torneo, senza punti.
  libera boolean not null default false,
  incontro_id uuid references public.fotten_incontri (id) on delete set null,
  -- Quando tornare al tabellone dopo un risultato.
  torna_il timestamptz,
  -- Stanza dei telefoni, scritta dalla TV. Vuota finché il gioco non è pronto.
  stanza text check (stanza ~ '^[A-Z]{4}$'),
  volume smallint not null default 80 check (volume between 0 and 100),
  a_testa smallint not null default 5 check (a_testa between 1 and 12),
  punti_vittoria smallint not null default 3 check (punti_vittoria between 0 and 20),
  punti_pari smallint not null default 1 check (punti_pari between 0 and 20),
  pausa_s smallint not null default 10 check (pausa_s between 3 and 60),
  -- Cresce quando la regia vuole ricaricare il gioco in TV.
  ricarica int not null default 0
);
insert into public.fotten_stato (id) values (1);
create index fotten_stato_incontro_idx on public.fotten_stato (incontro_id);

-- Come sta il gioco, detto dalla TV ogni pochi secondi. Solo per la regia: i telefoni non devono ricevere ogni battito.
create table public.fotten_tv (
  id smallint primary key default 1 check (id = 1),
  schermo text check (char_length(schermo) <= 40),
  occupata boolean not null default false,
  suono boolean not null default true,
  visto_il timestamptz
);
insert into public.fotten_tv (id) values (1);

-- Ogni partita finita che il gioco manda, anche quelle libere.
create table public.fotten_partite (
  id uuid primary key,
  incontro_id uuid references public.fotten_incontri (id) on delete set null,
  modo text not null check (modo in ('versus', 'caciara')),
  squadre boolean not null default false,
  arena text check (char_length(arena) <= 40),
  durata_s int check (durata_s between 0 and 7200),
  finita_il timestamptz not null default clock_timestamp()
);
create index fotten_partite_incontro_idx on public.fotten_partite (incontro_id);
create table public.fotten_partecipanti (
  id bigint generated always as identity primary key,
  partita_id uuid not null references public.fotten_partite (id) on delete cascade,
  profilo_id uuid references public.profili (id) on delete set null,
  tipo text not null check (tipo in ('giocatore', 'ospite', 'bot')),
  lato smallint not null check (lato between 0 and 3),
  esito text not null check (esito in ('vinto', 'perso', 'pari')),
  round smallint not null default 0 check (round between 0 and 99),
  lottatore text not null check (char_length(lottatore) <= 40),
  lottatore_nome text not null check (char_length(lottatore_nome) <= 60)
);
create index fotten_partecipanti_partita_idx on public.fotten_partecipanti (partita_id);
create index fotten_partecipanti_profilo_idx on public.fotten_partecipanti (profilo_id);

-- Il controller di ognuno: lo conoscono solo il suo telefono e la TV, così il gioco sa chi è senza chiederlo.
create table private.fotten_pad (
  profilo_id uuid primary key references public.profili (id) on delete cascade,
  pad text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16)
);

-- ================================================================== motore

-- Gli incontri che mancano perché ognuno arrivi a `a_testa`. Mai due volte la stessa coppia finché si può, e nessuno due volte di fila finché si può.
create function private.fotten_calendario(chi uuid[], a_testa int) returns void
language plpgsql set search_path = '' as $$
declare
  n int := cardinality(chi);
  fatti int[] := array_fill(0, array[n]);
  visti int[] := array_fill(0, array[n, n]);
  serve int[]; volte int[]; ultimo int[];
  coppie int[]; migliori int[]; doppi int; meno int := null;
  i int; j int; k int; base int; r record;
  scelta int; voto float; alto float;
begin
  for r in select array_position(chi, x.a) as i, array_position(chi, x.b) as j from public.fotten_incontri x where x.stato <> 'saltato' loop
    if r.i is not null then fatti[r.i] := fatti[r.i] + 1; end if;
    if r.j is not null then fatti[r.j] := fatti[r.j] + 1; end if;
    if r.i is not null and r.j is not null then visti[r.i][r.j] := visti[r.i][r.j] + 1; visti[r.j][r.i] := visti[r.i][r.j]; end if;
  end loop;

  -- Più tentativi a caso, si tiene quello con meno coppie ripetute.
  for tentativo in 1..60 loop
    serve := array(select greatest(0, a_testa - f) from unnest(fatti) with ordinality u(f, o) order by o);
    volte := visti; coppie := '{}'; doppi := 0;
    loop
      -- Chi ne ha di più da fare incontra chi ha visto meno, e tra quelli chi ne ha di più da fare.
      select o into i from unnest(serve) with ordinality u(s, o) where s > 0 order by s desc, random() limit 1;
      exit when not found;
      -- Con un totale dispari l'ultimo rimasto prende uno che ha già finito: farà un incontro in più.
      select o into j from unnest(serve) with ordinality u(s, o) where o <> i
      order by (s > 0) desc, volte[i][o], s desc, random() limit 1;
      doppi := doppi + volte[i][j];
      serve[i] := serve[i] - 1; serve[j] := greatest(0, serve[j] - 1);
      volte[i][j] := volte[i][j] + 1; volte[j][i] := volte[i][j];
      coppie := coppie || (case when random() < 0.5 then array[i, j] else array[j, i] end);
    end loop;
    if meno is null or doppi < meno then meno := doppi; migliori := coppie; end if;
    exit when meno = 0;
  end loop;
  coppie := migliori;

  -- Ordine: ogni volta tocca alla coppia che riposa da più tempo.
  ultimo := array_fill(-3, array[n]);
  for r in select x.a, x.b from public.fotten_incontri x where x.stato = 'da_fare' or x.giocato_il is not null
           order by (x.stato = 'da_fare') desc, x.giocato_il desc limit 1 loop
    if r.a = any (chi) then ultimo[array_position(chi, r.a)] := 0; end if;
    if r.b = any (chi) then ultimo[array_position(chi, r.b)] := 0; end if;
  end loop;
  select coalesce(max(x.ordine), 0) into base from public.fotten_incontri x;
  for k in 1..cardinality(coppie) / 2 loop
    alto := null;
    for i in 1..cardinality(coppie) / 2 loop
      continue when coppie[2 * i] = 0;
      voto := least(k - ultimo[coppie[2 * i - 1]], k - ultimo[coppie[2 * i]]) * 100
        + (k - ultimo[coppie[2 * i - 1]]) + (k - ultimo[coppie[2 * i]]) + random();
      if alto is null or voto > alto then alto := voto; scelta := i; end if;
    end loop;
    insert into public.fotten_incontri (ordine, a, b) values (base + k, chi[coppie[2 * scelta - 1]], chi[coppie[2 * scelta]]);
    ultimo[coppie[2 * scelta - 1]] := k; ultimo[coppie[2 * scelta]] := k; coppie[2 * scelta] := 0;
  end loop;
end;
$$;

create function private.fotten_punti() returns void
language sql set search_path = '' as $$
  with giusti as (
    select p.chi, case when i.vincitore is null then s.punti_pari else s.punti_vittoria end::int as punti,
      case when i.vincitore is null then 'Fotten, pareggio' else 'Fotten, vittoria' end as motivo, 'incontro:' || i.id as rif
    from public.fotten_incontri i cross join public.fotten_stato s cross join lateral (values (i.a), (i.b)) p(chi)
    where i.stato = 'fatto' and (i.vincitore is null or i.vincitore = p.chi)
  ), via as (
    delete from public.punti p where p.gioco = 'fotten' and p.riferimento like 'incontro:%'
      and not exists (select 1 from giusti g where g.chi = p.profilo_id and g.rif = p.riferimento and g.punti <> 0)
  )
  insert into public.punti as p (profilo_id, punti, gioco, motivo, riferimento)
  select chi, punti, 'fotten', motivo, rif from giusti where punti <> 0
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (p.punti, p.motivo) is distinct from (excluded.punti, excluded.motivo);
$$;

-- Torna al tabellone e chiama i prossimi.
create function private.fotten_tabellone() returns void
language sql set search_path = '' as $$
  update public.fotten_stato s set fase = 'tabellone', libera = false, torna_il = null,
    incontro_id = (select i.id from public.fotten_incontri i where i.stato = 'da_fare' order by i.ordine, i.id limit 1) where s.id = 1;
$$;

create function private.fotten_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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
      round_a = case when v = a then 2 when v = b then 0 else 1 end, round_b = case when v = b then 2 when v = a then 0 else 1 end where id = i.id;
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
    if exists (select 1 from public.palline where gioco = 'fotten') then raise exception 'Il gacha del torneo è già stato dato'; end if;
    if private.pallina_dai((valori ->> 'chi')::uuid, 'fotten', 'Vince il torneo di Fotten', 'torneo') is null then raise exception 'I gacha sono finiti'; end if;
  elsif azione = 'imposta' then
    update public.fotten_stato set volume = coalesce((valori ->> 'volume')::smallint, volume), pausa_s = coalesce((valori ->> 'pausa_s')::smallint, pausa_s),
      punti_vittoria = coalesce((valori ->> 'punti_vittoria')::smallint, punti_vittoria), punti_pari = coalesce((valori ->> 'punti_pari')::smallint, punti_pari) where id = 1;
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
end;
$$;
create function public.fotten_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.fotten_regia(azione, valori); $$;

-- Chi è chiamato dice con cosa gioca. Quando hanno risposto in due si parte da soli.
create function private.fotten_pronto(incontro uuid, come text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.fotten_stato;
  i public.fotten_incontri;
  io uuid := (select auth.uid());
begin
  select * into s from public.fotten_stato where id = 1 for update;
  select * into i from public.fotten_incontri where id = incontro for update;
  if i.id is null or io is null or io not in (i.a, i.b) then raise exception 'Questo incontro non è tuo'; end if;
  if i.stato <> 'da_fare' or i.id is distinct from s.incontro_id or not exists (select 1 from public.serata where id = 1 and modulo = 'fotten') then
    raise exception 'Non è più il tuo turno';
  end if;
  if io = i.a then i.pronto_a := come; else i.pronto_b := come; end if;
  update public.fotten_incontri set pronto_a = i.pronto_a, pronto_b = i.pronto_b where id = i.id;
  if s.fase = 'tabellone' and i.pronto_a is not null and i.pronto_b is not null then
    update public.fotten_stato set fase = 'gioco', libera = false, torna_il = null where id = 1;
  end if;
end;
$$;
create function public.fotten_pronto(incontro uuid, come text) returns void
language sql set search_path = '' as $$ select private.fotten_pronto(incontro, come); $$;

-- Una partita finita, mandata dalla TV così come l'ha detta il gioco. Mandarla due volte vale una.
create function private.fotten_risultato(dati jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.fotten_stato;
  i public.fotten_incontri;
  da jsonb;
  db jsonb;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.fotten_stato where id = 1 for update;
  select * into i from public.fotten_incontri where id = (dati ->> 'incontro')::uuid for update;
  insert into public.fotten_partite (id, incontro_id, modo, squadre, arena, durata_s, finita_il)
  values ((dati ->> 'partita')::uuid, i.id, dati ->> 'modo', coalesce((dati ->> 'squadre')::boolean, false), dati ->> 'arena', (dati ->> 'durata_s')::numeric::int,
          least(coalesce((dati ->> 'finita_il')::timestamptz, clock_timestamp()), clock_timestamp()))
  on conflict (id) do nothing;
  if not found then return; end if;
  -- Chi non è più iscritto resta come ospite.
  insert into public.fotten_partecipanti (partita_id, profilo_id, tipo, lato, esito, round, lottatore, lottatore_nome)
  select (dati ->> 'partita')::uuid, p.id, case when x ->> 'tipo' = 'giocatore' and p.id is null then 'ospite' else x ->> 'tipo' end,
    (x ->> 'lato')::smallint, x ->> 'esito', coalesce((x ->> 'round')::smallint, 0), x ->> 'lottatore', coalesce(x ->> 'lottatore_nome', x ->> 'lottatore')
  from jsonb_array_elements(dati -> 'partecipanti') x left join public.profili p on p.id = (x ->> 'id')::uuid;

  -- Vale per il torneo solo se è l'incontro giusto, al tentativo giusto, e la regia non l'ha già deciso.
  if i.id is null or i.stato <> 'da_fare' or i.tentativo is distinct from (dati ->> 'tentativo')::smallint then return; end if;
  select x into da from jsonb_array_elements(dati -> 'partecipanti') x where (x ->> 'id')::uuid = i.a;
  select x into db from jsonb_array_elements(dati -> 'partecipanti') x where (x ->> 'id')::uuid = i.b;
  if da is null or db is null then return; end if;
  update public.fotten_incontri set stato = 'fatto', giocato_il = clock_timestamp(), a_mano = false,
    vincitore = case when da ->> 'esito' = 'vinto' then i.a when db ->> 'esito' = 'vinto' then i.b end,
    round_a = (da ->> 'round')::smallint, round_b = (db ->> 'round')::smallint where id = i.id;
  -- Il tempo di guardare com'è finita, poi si torna al tabellone.
  if s.incontro_id = i.id then
    if s.fase = 'gioco' then update public.fotten_stato set torna_il = clock_timestamp() + make_interval(secs => s.pausa_s) where id = 1;
    else perform private.fotten_tabellone(); end if;
  end if;
  perform private.fotten_punti();
end;
$$;
create function public.fotten_risultato(dati jsonb) returns void
language sql set search_path = '' as $$ select private.fotten_risultato(dati); $$;

-- La chiama la TV: finita la pausa si torna al tabellone.
create function private.fotten_avanza() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.fotten_stato where id = 1 and fase = 'gioco' and torna_il <= clock_timestamp() for update;
  if found then perform private.fotten_tabellone(); end if;
end;
$$;
create function public.fotten_avanza() returns void
language sql set search_path = '' as $$ select private.fotten_avanza(); $$;

-- Cosa dice il gioco alla TV: la stanza serve ai telefoni, il resto alla regia.
create function private.fotten_tv_dice(stanza text, schermo text, occupata boolean, suono boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  update public.fotten_stato s set stanza = fotten_tv_dice.stanza where s.id = 1 and s.stanza is distinct from fotten_tv_dice.stanza;
  update public.fotten_tv t set schermo = left(fotten_tv_dice.schermo, 40), occupata = coalesce(fotten_tv_dice.occupata, false),
    suono = coalesce(fotten_tv_dice.suono, true), visto_il = clock_timestamp() where t.id = 1;
end;
$$;
create function public.fotten_tv_dice(stanza text, schermo text, occupata boolean, suono boolean) returns void
language sql set search_path = '' as $$ select private.fotten_tv_dice(stanza, schermo, occupata, suono); $$;

-- Dove sta il gioco e il proprio controller. Alla regia anche quelli di tutti, da passare al gioco.
create function private.fotten_accesso() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  insert into private.fotten_pad (profilo_id) select p.id from public.profili p on conflict do nothing;
  return jsonb_build_object(
    'indirizzo', (select valore from public.impostazioni where chiave = 'fotten_indirizzo'),
    'pad', (select pad from private.fotten_pad where profilo_id = (select auth.uid())),
    'giocatori', case when private.e_staff() then (select jsonb_agg(jsonb_build_object('id', p.id, 'sigla', p.sigla, 'pad', d.pad) order by p.sigla)
      from public.profili p join private.fotten_pad d on d.profilo_id = p.id) end);
end;
$$;
create function public.fotten_accesso() returns jsonb
language sql set search_path = '' as $$ select private.fotten_accesso(); $$;

-- Se la regia manda in onda altro, l'incontro in corso resta da fare.
create function private.fotten_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.fotten_tabellone();
  update public.fotten_stato set stanza = null where id = 1;
  update public.fotten_incontri set pronto_a = null, pronto_b = null where stato = 'da_fare' and (pronto_a is not null or pronto_b is not null);
  return null;
end;
$$;
create trigger fotten_pausa after update of modulo on public.serata
for each row when (old.modulo = 'fotten' and new.modulo <> 'fotten') execute function private.fotten_pausa();

-- ================================================================== modalità test

create or replace function private.tabelle_serata() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.punti', 'public.lire', 'public.palline', 'public.scambi', 'public.squizz_round', 'private.squizz_soluzioni', 'private.squizz_risposte',
    'public.squizz_immagini', 'public.rota_turni', 'public.rota_giri', 'public.asta_lotti', 'public.missioni', 'public.missioni_accuse',
    'public.missioni_contestazioni', 'public.missioni_decisioni', 'public.icone_scontri', 'private.icone_voti',
    'public.fotten_incontri', 'public.fotten_partite', 'public.fotten_partecipanti'];
$$;
-- Lo stato del torneo torna al tabellone; quando i risultati della festa tornano, il primo incontro da fare si ritrova da solo.
create function private.fotten_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.fotten_tabellone();
  return null;
end;
$$;
create trigger fotten_prova after update of prova on public.serata
for each row when (old.prova <> new.prova) execute function private.fotten_prova();

create or replace function private.serata_svuota() returns void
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
  perform private.fotten_tabellone();
  perform private.antinatale_collega(x.di, x.profilo_id) from (select distinct di, profilo_id from public.antinatale_gacha where profilo_id is not null) x;
end;
$$;

-- ================================================================== permessi

alter table public.fotten_incontri enable row level security;
alter table public.fotten_stato enable row level security;
alter table public.fotten_tv enable row level security;
alter table public.fotten_partite enable row level security;
alter table public.fotten_partecipanti enable row level security;
alter table private.fotten_pad enable row level security;
revoke all on public.fotten_incontri, public.fotten_stato, public.fotten_tv, public.fotten_partite, public.fotten_partecipanti, private.fotten_pad from public, anon, authenticated;
grant select on public.fotten_incontri, public.fotten_stato, public.fotten_tv, public.fotten_partite, public.fotten_partecipanti to authenticated;
grant all on public.fotten_incontri, public.fotten_stato, public.fotten_tv, public.fotten_partite, public.fotten_partecipanti, private.fotten_pad to service_role;
create policy "membri leggono gli incontri" on public.fotten_incontri for select to authenticated using ((select private.e_membro()));
create policy "membri leggono lo stato" on public.fotten_stato for select to authenticated using ((select private.e_membro()));
create policy "la regia legge la TV" on public.fotten_tv for select to authenticated using ((select private.e_staff()));
create policy "membri leggono le partite" on public.fotten_partite for select to authenticated using ((select private.e_membro()));
create policy "membri leggono i partecipanti" on public.fotten_partecipanti for select to authenticated using ((select private.e_membro()));

revoke all on function private.sigla_libera(text, uuid), private.sigla_nuova(), private.fotten_calendario(uuid[], int), private.fotten_punti(), private.fotten_tabellone(),
  private.fotten_pausa(), private.fotten_prova(), private.tabelle_serata(), private.serata_svuota() from public, anon, authenticated;
revoke all on function private.sigla_salva(uuid, text), private.fotten_regia(text, jsonb), private.fotten_pronto(uuid, text), private.fotten_risultato(jsonb), private.fotten_avanza(),
  private.fotten_tv_dice(text, text, boolean, boolean), private.fotten_accesso(),
  public.sigla_salva(uuid, text), public.fotten_regia(text, jsonb), public.fotten_pronto(uuid, text), public.fotten_risultato(jsonb), public.fotten_avanza(),
  public.fotten_tv_dice(text, text, boolean, boolean), public.fotten_accesso() from public, anon;
grant execute on function private.sigla_salva(uuid, text), private.fotten_regia(text, jsonb), private.fotten_pronto(uuid, text), private.fotten_risultato(jsonb), private.fotten_avanza(),
  private.fotten_tv_dice(text, text, boolean, boolean), private.fotten_accesso(),
  public.sigla_salva(uuid, text), public.fotten_regia(text, jsonb), public.fotten_pronto(uuid, text), public.fotten_risultato(jsonb), public.fotten_avanza(),
  public.fotten_tv_dice(text, text, boolean, boolean), public.fotten_accesso() to authenticated;

-- fotten_tv resta fuori: cambia ogni pochi secondi e serve solo alla regia, che la rilegge da sé.
alter publication supabase_realtime add table public.fotten_stato, public.fotten_incontri;
