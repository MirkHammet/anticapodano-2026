-- Tombola segreta: ognuno ha una cartella di eventi che possono succedere alla festa. Chi ne vede uno lo segnala, la regia conferma,
-- e si segna da solo su tutte le cartelle che ce l'hanno. Va avanti insieme agli altri giochi, anche se non è in onda.
-- Il segreto lo tiene il server: cartelle ed eventi stanno in private, e tombola_vedi() dà a ognuno solo la sua, senza i testi coperti.
-- Il materiale vero sta in bozze.tombola_voci, quello di prova in bozze_test. Questa migrazione non cancella niente.

-- ================================================================== materiale

create table bozze.tombola_voci (
  posizione smallint primary key check (posizione > 0),
  -- Più lungo di così non sta in una casella del telefono.
  testo text not null unique check (char_length(testo) between 1 and 40),
  -- Vero se chi è alla festa può farlo succedere apposta: la casella resta coperta.
  provocabile boolean not null
);
comment on table bozze.tombola_voci is 'Eventi della tombola segreta. SPOILER: Mirko gioca.';
create table bozze_test.tombola_voci (like bozze.tombola_voci including all);
do $$
declare
  s text;
begin
  foreach s in array array['bozze', 'bozze_test'] loop
    execute format('alter table %I.tombola_voci enable row level security', s);
    execute format('revoke all on %I.tombola_voci from public, anon, authenticated', s);
    execute format('grant select, insert, update, delete on %I.tombola_voci to service_role', s);
  end loop;
end $$;
create view materiale.tombola_voci with (security_invoker = true) as select * from bozze.tombola_voci where not private.in_prova()
  union all select * from bozze_test.tombola_voci where private.in_prova();
revoke all on materiale.tombola_voci from public, anon, authenticated;
insert into bozze_test.tombola_voci (posizione, testo, provocabile)
select g, 'Evento di prova ' || g || case when g % 5 = 3 then ' col testo più lungo' when g % 7 = 5 then ', testo medio' else '' end, g % 9 in (1, 3, 5, 7)
from generate_series(1, 60) g;

-- ================================================================== tabelle

-- Le regole, che restano anche quando si azzera o si cambia modalità. Livelli: 1 ambo, 2 terno, 3 quaterna, 4 cinquina, 5 tombola.
create table public.tombola_stato (
  id smallint primary key default 1 check (id = 1),
  attivi boolean[] not null default '{t,t,t,t,t}' check (cardinality(attivi) = 5),
  punti smallint[] not null default '{1,2,3,4,6}' check (cardinality(punti) = 5 and 0 <= all (punti) and 100 >= all (punti)),
  lire int[] not null default '{5000,10000,15000,20000,30000}' check (cardinality(lire) = 5 and 0 <= all (lire) and 1000000 >= all (lire)),
  gacha boolean not null default true,
  coperte text not null default 'provocabili' check (coperte in ('provocabili', 'tutte', 'nessuna')),
  -- Quanti eventi entrano in gioco, scelti a caso tra quelli caricati: con meno eventi si arriva più spesso alla tombola.
  eventi smallint not null default 40 check (eventi between 15 and 200),
  tavolino boolean not null default true
);
comment on column public.tombola_stato.tavolino is 'Se la tombola non esce, poco prima della mezzanotte la vince chi ha più caselle segnate.';
insert into public.tombola_stato (id) values (1);

-- C'è solo dopo la consegna.
create table public.tombola_partita (
  id smallint primary key default 1 check (id = 1),
  consegnata_il timestamptz not null default clock_timestamp(),
  chiusa_il timestamptz,
  -- Riaperta a mano dalla regia: non si richiude da sola.
  riaperta boolean not null default false
);
create table private.tombola_eventi (
  id smallint primary key,
  testo text not null,
  provocabile boolean not null,
  coperto boolean not null
);
create table private.tombola_cartelle (
  id bigint generated always as identity primary key,
  profilo_id uuid not null unique references public.profili (id) on delete cascade,
  -- Quindici eventi: tre file da cinque, una dopo l'altra.
  eventi smallint[] not null check (cardinality(eventi) = 15),
  consegnata_il timestamptz not null default clock_timestamp()
);
create table public.tombola_chiamate (
  id bigint generated always as identity primary key,
  evento_id smallint not null references private.tombola_eventi (id) on delete cascade,
  testo text not null,
  -- Chi l'ha segnalato; vuoto se l'ha chiamato la regia.
  da uuid references public.profili (id) on delete set null,
  -- Su quante cartelle è finito.
  quante smallint not null,
  chiamata_il timestamptz not null default clock_timestamp(),
  annullata_il timestamptz
);
create unique index tombola_chiamate_una on public.tombola_chiamate (evento_id) where annullata_il is null;
create index tombola_chiamate_da_idx on public.tombola_chiamate (da);
create table public.tombola_segnalazioni (
  id bigint generated always as identity primary key,
  evento_id smallint not null references private.tombola_eventi (id) on delete cascade,
  testo text not null,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  stato text not null default 'attesa' check (stato in ('attesa', 'confermata', 'rifiutata', 'ritirata')),
  -- Chi l'ha mandata ha letto il rifiuto.
  letta boolean not null default false,
  creata_il timestamptz not null default clock_timestamp()
);
create unique index tombola_segnalazioni_una on public.tombola_segnalazioni (evento_id, profilo_id) where stato = 'attesa';
create index tombola_segnalazioni_profilo_idx on public.tombola_segnalazioni (profilo_id);
-- Si rifanno da capo a ogni chiamata o annullo.
create table public.tombola_premi (
  id bigint generated always as identity primary key,
  livello smallint not null check (livello between 1 and 5),
  profilo_id uuid not null references public.profili (id) on delete cascade,
  -- Vuota se la tombola è stata data a tavolino.
  chiamata_id bigint references public.tombola_chiamate (id) on delete cascade,
  gacha boolean not null default false,
  vinto_il timestamptz not null default clock_timestamp(),
  unique (livello, profilo_id)
);
create index tombola_premi_profilo_idx on public.tombola_premi (profilo_id);
create index tombola_premi_chiamata_idx on public.tombola_premi (chiamata_id);

-- ================================================================== conti

create function private.tombola_nome(livello int) returns text
language sql immutable set search_path = '' as $$ select ('{Ambo,Terno,Quaterna,Cinquina,Tombola}'::text[])[livello]; $$;

-- Quante caselle segnate ha ognuno, in tutto e nella sua fila migliore.
create function private.tombola_segni() returns table (profilo_id uuid, segnate int, fila int)
language sql stable set search_path = '' as $$
  select k.profilo_id, coalesce(sum(f.n), 0)::int, coalesce(max(f.n), 0)::int
  from private.tombola_cartelle k
  left join lateral (select count(*) as n from unnest(k.eventi) with ordinality x(evento, o)
    join public.tombola_chiamate c on c.evento_id = x.evento and c.annullata_il is null group by (x.o - 1) / 5) f on true
  group by k.profilo_id;
$$;

-- Premi, punti, lire e gacha, da capo: ogni premio va a chi ci arriva per primo, a pari chiamata a tutti.
-- Chi ha ricevuto la cartella tardi vale dalla prima chiamata dopo la consegna: non porta via premi già dati.
create function private.tombola_conti() returns void
language plpgsql set search_path = '' as $$
declare
  s public.tombola_stato;
  p public.tombola_partita;
  x record;
begin
  select * into s from public.tombola_stato where id = 1;
  select * into p from public.tombola_partita where id = 1;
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
    select a.profilo_id, a.livello, greatest(a.n, (select min(c.n) from chiamate c where c.chiamata_il > k.consegnata_il)) as n,
           exists (select 1 from chiamate c where c.chiamata_il > k.consegnata_il) as vale
    from arrivi a join private.tombola_cartelle k on k.profilo_id = a.profilo_id
  ), primi as (
    select v.*, rank() over (partition by v.livello order by v.n) as posto from validi v where v.vale and s.attivi[v.livello]
  ), vincenti as (
    select w.livello, w.profilo_id, c.id as chiamata_id from primi w join chiamate c on c.n = w.n where w.posto = 1
    union all
    select 5, m.profilo_id, null from (select t.*, rank() over (order by t.segnate desc) as posto from private.tombola_segni() t join private.tombola_cartelle k on k.profilo_id = t.profilo_id
      where t.segnate > 0 and exists (select 1 from chiamate c where c.chiamata_il > k.consegnata_il)) m
    where m.posto = 1 and p.chiusa_il is not null and s.attivi[5] and not exists (select 1 from primi w where w.livello = 5)
  ), via as (
    delete from public.tombola_premi q where not exists (select 1 from vincenti v where v.livello = q.livello and v.profilo_id = q.profilo_id)
  )
  insert into public.tombola_premi as q (livello, profilo_id, chiamata_id) select v.livello, v.profilo_id, v.chiamata_id from vincenti v
  on conflict (livello, profilo_id) do update set chiamata_id = excluded.chiamata_id where q.chiamata_id is distinct from excluded.chiamata_id;

  delete from public.punti d where d.gioco = 'tombola'
    and not exists (select 1 from public.tombola_premi q where q.profilo_id = d.profilo_id and d.riferimento = 'premio:' || q.livello and s.punti[q.livello] > 0);
  insert into public.punti as d (profilo_id, punti, gioco, motivo, riferimento)
  select q.profilo_id, s.punti[q.livello], 'tombola', private.tombola_nome(q.livello) || ' alla tombola segreta', 'premio:' || q.livello
  from public.tombola_premi q where s.punti[q.livello] > 0
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti where d.punti <> excluded.punti;

  delete from public.lire d where d.riferimento like 'tombola:%'
    and not exists (select 1 from public.tombola_premi q where q.profilo_id = d.profilo_id and d.riferimento = 'tombola:' || q.livello and s.lire[q.livello] > 0);
  insert into public.lire as d (profilo_id, lire, motivo, riferimento)
  select q.profilo_id, s.lire[q.livello], private.tombola_nome(q.livello) || ' alla tombola segreta', 'tombola:' || q.livello
  from public.tombola_premi q where s.lire[q.livello] > 0
  on conflict (profilo_id, riferimento) do update set lire = excluded.lire where d.lire <> excluded.lire;

  -- Un gacha a cartella, col primo premio. Se il premio salta si toglie solo quello che la regia non ha ancora consegnato.
  delete from public.palline g where g.gioco = 'tombola' and g.consegnata_il is null
    and (not s.gacha or not exists (select 1 from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id where g.riferimento = 'cartella:' || k.id));
  if s.gacha then
    for x in select k.id, k.profilo_id, min(q.livello) as livello from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id
             group by k.id, k.profilo_id order by min(q.vinto_il), k.id loop
      perform private.pallina_dai(x.profilo_id, 'tombola', private.tombola_nome(x.livello) || ' alla tombola segreta', 'cartella:' || x.id);
    end loop;
  end if;
  update public.tombola_premi q set gacha = y.si from (
    select r.id, r.livello = min(r.livello) over (partition by r.profilo_id)
      and exists (select 1 from public.palline g join private.tombola_cartelle k on g.riferimento = 'cartella:' || k.id where g.gioco = 'tombola' and k.profilo_id = r.profilo_id) as si
    from public.tombola_premi r) y
  where y.id = q.id and q.gacha <> y.si;
end;
$$;

-- ================================================================== cartelle

-- Una cartella a caso, con la stessa parte di caselle provocabili per tutti. Chi arriva tardi non deve trovarsi un premio già fatto.
create function private.tombola_dai(chi uuid) returns void
language plpgsql set search_path = '' as $$
declare
  scelti smallint[];
  -- Segni in una fila che basterebbero per il premio più basso ancora in palio.
  troppi int := coalesce((select min(l) + 1 from public.tombola_stato s, generate_series(1, 4) l
    where s.attivi[l] and not exists (select 1 from public.tombola_premi q where q.livello = l)), 6);
begin
  if exists (select 1 from private.tombola_cartelle where profilo_id = chi) then return; end if;
  for tentativo in 1 .. 60 loop
    select array_agg(y.id order by random()) into scelti from (
      select e.id from (select v.id, (row_number() over (partition by v.provocabile order by random()) - 0.5) / count(*) over (partition by v.provocabile) as q
                        from private.tombola_eventi v) e order by e.q, random() limit 15) y;
    exit when not exists (select 1 from unnest(scelti) with ordinality x(evento, o)
      join public.tombola_chiamate c on c.evento_id = x.evento and c.annullata_il is null group by (x.o - 1) / 5 having count(*) >= troppi);
  end loop;
  insert into private.tombola_cartelle (profilo_id, eventi) values (chi, scelti);
end;
$$;

create function private.tombola_consegna() returns void
language plpgsql set search_path = '' as $$
declare
  s public.tombola_stato;
begin
  select * into s from public.tombola_stato where id = 1;
  if exists (select 1 from public.tombola_partita) then raise exception 'Le cartelle sono già state consegnate'; end if;
  if (select count(*) from materiale.tombola_voci) < 15 then raise exception 'Servono almeno 15 eventi'; end if;
  if not exists (select 1 from public.presenze where visto_il > clock_timestamp() - interval '90 seconds') then raise exception 'Non c''è nessun telefono collegato'; end if;
  -- I numeri degli eventi si danno a caso: quello di una casella non deve dire niente.
  insert into private.tombola_eventi (id, testo, provocabile, coperto)
  select row_number() over (order by random()), y.testo, y.provocabile, case s.coperte when 'tutte' then true when 'nessuna' then false else y.provocabile end
  from (select e.* from (select v.*, (row_number() over (partition by v.provocabile order by random()) - 0.5) / count(*) over (partition by v.provocabile) as q
                         from materiale.tombola_voci v) e order by e.q, random() limit s.eventi) y;
  perform private.tombola_dai(p.profilo_id) from public.presenze p where p.visto_il > clock_timestamp() - interval '90 seconds';
  insert into public.tombola_partita (id) values (1);
end;
$$;

create function private.tombola_chiama(evento int, chi uuid) returns void
language plpgsql set search_path = '' as $$
declare
  e private.tombola_eventi;
begin
  if not exists (select 1 from public.tombola_partita where chiusa_il is null) then raise exception 'La tombola non è in corso'; end if;
  select * into e from private.tombola_eventi where id = evento;
  if not found then raise exception 'Questo evento non c''è'; end if;
  if exists (select 1 from public.tombola_chiamate where evento_id = evento and annullata_il is null) then raise exception 'È già stato chiamato'; end if;
  insert into public.tombola_chiamate (evento_id, testo, da, quante)
  values (e.id, e.testo, chi, (select count(*) from private.tombola_cartelle where e.id = any (eventi)));
  update public.tombola_segnalazioni set stato = 'confermata' where evento_id = evento and stato = 'attesa';
  perform private.tombola_conti();
end;
$$;

create function private.tombola_chiudi() returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.tombola_chiamate where annullata_il is null) then raise exception 'Non è ancora successo niente'; end if;
  update public.tombola_partita set chiusa_il = clock_timestamp() where id = 1 and chiusa_il is null;
  update public.tombola_segnalazioni set stato = 'ritirata' where stato = 'attesa';
  perform private.tombola_conti();
end;
$$;

-- ================================================================== comandi

create function private.tombola_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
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
      punti = coalesce((select array_agg(v::smallint order by o) from jsonb_array_elements_text(valori -> 'punti') with ordinality x(v, o)), s.punti),
      lire = coalesce((select array_agg(v::int order by o) from jsonb_array_elements_text(valori -> 'lire') with ordinality x(v, o)), s.lire),
      gacha = coalesce((valori ->> 'gacha')::boolean, s.gacha),
      tavolino = coalesce((valori ->> 'tavolino')::boolean, s.tavolino),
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
    -- Con gli eventi se ne vanno chiamate, segnalazioni e premi; tombola_conti() toglie punti, lire e gacha non consegnati.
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

create function private.tombola_azione(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
  n int := (valori ->> 'evento')::int;
  manca interval;
  p public.tombola_partita;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.tombola_stato where id = 1 for update;
  if azione = 'avanza' then
    select * into p from public.tombola_partita where chiusa_il is null;
    if not found then return; end if;
    -- Chi arriva dopo la consegna riceve la sua, con le chiamate già segnate.
    perform private.tombola_dai(io);
    -- Se la tombola non è uscita si dà a tavolino. La finestra finisce prima della mezzanotte di prova a 30 secondi.
    select s.mezzanotte - clock_timestamp() into manca from public.serata s where s.id = 1;
    if not p.riaperta and manca between interval '2 minutes' and interval '12 minutes' and (select tavolino and attivi[5] from public.tombola_stato where id = 1)
       and exists (select 1 from public.tombola_chiamate where annullata_il is null) and not exists (select 1 from public.tombola_premi where livello = 5) then
      perform private.tombola_chiudi();
    end if;
  elsif azione = 'segnala' then
    if not exists (select 1 from public.tombola_partita where chiusa_il is null) then raise exception 'La tombola non è in corso'; end if;
    if exists (select 1 from public.tombola_chiamate where evento_id = n and annullata_il is null) then raise exception 'È già stato chiamato'; end if;
    if (select count(*) from public.tombola_segnalazioni where profilo_id = io and stato = 'attesa') >= 5 then raise exception 'Aspetta che la regia risponda alle altre'; end if;
    if not exists (select 1 from private.tombola_eventi where id = n) then raise exception 'Questo evento non c''è'; end if;
    insert into public.tombola_segnalazioni (evento_id, testo, profilo_id) select e.id, e.testo, io from private.tombola_eventi e where e.id = n
    on conflict (evento_id, profilo_id) where stato = 'attesa' do nothing;
  elsif azione = 'ritira' then
    update public.tombola_segnalazioni set stato = 'ritirata' where id = (valori ->> 'segnalazione')::bigint and profilo_id = io and stato = 'attesa';
  elsif azione = 'letta' then
    update public.tombola_segnalazioni set letta = true where id = (valori ->> 'segnalazione')::bigint and profilo_id = io and stato = 'rifiutata';
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- ================================================================== letture

-- Tutto ciò che serve a uno schermo, in una lettura sola. Di una casella coperta e non ancora chiamata dice solo che c'è.
create function private.tombola_vedi() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.e_membro() then jsonb_build_object(
    'stato', (select to_jsonb(s) - 'id' from public.tombola_stato s where s.id = 1),
    'partita', (select jsonb_build_object('consegnata_il', p.consegnata_il, 'chiusa_il', p.chiusa_il, 'riaperta', p.riaperta, 'eventi', (select count(*) from private.tombola_eventi)) from public.tombola_partita p where p.id = 1),
    'chiamate', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'evento', c.evento_id, 'testo', c.testo, 'da', c.da, 'quante', c.quante, 'il', c.chiamata_il) order by c.id), '[]')
      from public.tombola_chiamate c where c.annullata_il is null),
    'premi', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'livello', q.livello, 'chi', q.profilo_id, 'chiamata', q.chiamata_id, 'gacha', q.gacha, 'il', q.vinto_il) order by q.livello, q.id), '[]') from public.tombola_premi q),
    'segnalazioni', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'evento', g.evento_id, 'testo', g.testo, 'chi', g.profilo_id, 'stato', g.stato, 'il', g.creata_il) order by g.id), '[]')
      from public.tombola_segnalazioni g where g.stato = 'attesa' and (g.profilo_id = (select auth.uid()) or private.e_staff()) or g.stato = 'rifiutata' and not g.letta and g.profilo_id = (select auth.uid())),
    'segni', (select coalesce(jsonb_agg(jsonb_build_object('chi', t.profilo_id, 'segnate', t.segnate, 'fila', t.fila)), '[]') from private.tombola_segni() t),
    'cartella', (select jsonb_build_object('il', k.consegnata_il, 'caselle', (select jsonb_agg(case when e.coperto and c.id is null then jsonb_build_object('coperta', true)
        else jsonb_build_object('coperta', e.coperto, 'testo', e.testo, 'chiamata', c.id) end order by x.o)
      from unnest(k.eventi) with ordinality x(evento, o) join private.tombola_eventi e on e.id = x.evento
      left join public.tombola_chiamate c on c.evento_id = e.id and c.annullata_il is null)) from private.tombola_cartelle k where k.profilo_id = (select auth.uid())),
    'materiale', case when private.e_staff() then (select jsonb_build_object('eventi', count(*), 'provocabili', count(*) filter (where v.provocabile)) from materiale.tombola_voci v) end
  ) end;
$$;

-- L'elenco comune degli eventi in gioco: uguale per tutti, non dice chi ha cosa né quali sono coperti.
create function private.tombola_elenco() returns table (id smallint, testo text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.testo from private.tombola_eventi e where private.e_membro() order by lower(e.testo);
$$;

create function public.tombola_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.tombola_regia(azione, valori); $$;
create function public.tombola_azione(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.tombola_azione(azione, valori); $$;
create function public.tombola_vedi() returns jsonb
language sql stable set search_path = '' as $$ select private.tombola_vedi(); $$;
create function public.tombola_elenco() returns table (id smallint, testo text)
language sql stable set search_path = '' as $$ select * from private.tombola_elenco(); $$;

-- ================================================================== ritocchi a ciò che c'è già

-- Si cambia solo il pezzo che serve; se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    ('tabelle_serata', $v$'public.fotten_partecipanti'$v$, $n$'public.fotten_partecipanti',
    'public.tombola_partita', 'private.tombola_eventi', 'private.tombola_cartelle', 'public.tombola_chiamate', 'public.tombola_segnalazioni', 'public.tombola_premi'$n$),
    ('bozze_carica', $v$case tabella when$v$, $n$case tabella when 'tombola_voci' then 'posizione' when$n$),
    ('bozze_carica', $v$tabella not in ($v$, $n$tabella not in ('tombola_voci', $n$),
    ('prova_materiale', $v$('Missioni', (select$v$, $n$('Tombola', (select count(*) from bozze.tombola_voci), (select count(*) from bozze_test.tombola_voci)),
    ('Missioni', (select$n$)) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;

-- ================================================================== permessi

do $$
declare
  t text;
begin
  foreach t in array array['tombola_stato', 'tombola_partita', 'tombola_chiamate', 'tombola_segnalazioni', 'tombola_premi'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'tombola_segnalazioni' then
      execute format('create policy "membri leggono" on public.%I for select to authenticated using ((select private.e_membro()))', t);
    end if;
  end loop;
end $$;
create policy "ognuno legge le sue, la regia tutte" on public.tombola_segnalazioni for select to authenticated
  using (profilo_id = (select auth.uid()) or (select private.e_staff()));
alter table private.tombola_eventi enable row level security;
alter table private.tombola_cartelle enable row level security;
revoke all on private.tombola_eventi, private.tombola_cartelle from public, anon, authenticated;
grant all on private.tombola_eventi, private.tombola_cartelle to service_role;

revoke all on function private.tombola_nome(int), private.tombola_segni(), private.tombola_conti(), private.tombola_dai(uuid), private.tombola_consegna(),
  private.tombola_chiama(int, uuid), private.tombola_chiudi() from public, anon, authenticated;
revoke all on function private.tombola_regia(text, jsonb), private.tombola_azione(text, jsonb), private.tombola_vedi(), private.tombola_elenco(),
  public.tombola_regia(text, jsonb), public.tombola_azione(text, jsonb), public.tombola_vedi(), public.tombola_elenco() from public, anon;
grant execute on function private.tombola_regia(text, jsonb), private.tombola_azione(text, jsonb), private.tombola_vedi(), private.tombola_elenco(),
  public.tombola_regia(text, jsonb), public.tombola_azione(text, jsonb), public.tombola_vedi(), public.tombola_elenco() to authenticated;

alter publication supabase_realtime add table public.tombola_stato, public.tombola_partita, public.tombola_chiamate, public.tombola_segnalazioni, public.tombola_premi;
