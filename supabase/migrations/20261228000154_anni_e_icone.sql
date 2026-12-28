-- Presentazione degli anni in TV e scontro tra icone. Aggiunge soltanto: nessun dato viene cancellato.

-- ================================================================== presentazione degli anni

create table public.anni_stato (
  id smallint primary key default 1 check (id = 1),
  anno smallint check (anno between 1989 and 2000),
  -- Pagina in TV: 0 = apertura dell'anno.
  pagina smallint not null default 0,
  inizia_il timestamptz not null default now(),
  pausa boolean not null default false,
  durata_s smallint not null default 18 check (durata_s between 5 and 120)
);
insert into public.anni_stato (id) values (1);
alter table public.anni_stato enable row level security;
revoke all on public.anni_stato from public, anon, authenticated;
grant select on public.anni_stato to authenticated;
create policy "membri leggono la presentazione" on public.anni_stato for select to authenticated using ((select private.e_membro()));

-- Le pagine di un anno. Non sono un segreto: Mirko le controlla, e in prova sono quelle vere.
create function private.anni_pagine(quale int) returns table (ordine smallint, tipo text, data text, titolo text, testo text, immagine text)
language sql stable security definer set search_path = '' as $$
  select s.ordine, s.tipo, s.data, s.titolo, s.testo, s.immagine from bozze.anni_schede s
  where s.anno = quale and private.e_membro() order by s.ordine;
$$;
create function public.anni_pagine(quale int) returns table (ordine smallint, tipo text, data text, titolo text, testo text, immagine text)
language sql stable set search_path = '' as $$ select * from private.anni_pagine(quale); $$;

create function private.anni_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.anni_stato where id = 1 for update;
  if azione = 'avvia' then
    if not exists (select 1 from bozze.anni_schede where anno = (valori ->> 'anno')::smallint) then raise exception 'Questo anno non ha ancora pagine'; end if;
    update public.anni_stato set anno = (valori ->> 'anno')::smallint, pausa = false, inizia_il = clock_timestamp(),
      pagina = (select min(ordine) from bozze.anni_schede where anno = (valori ->> 'anno')::smallint) where id = 1;
    update public.serata set modulo = 'anni', anno = (valori ->> 'anno')::smallint where id = 1;
  elsif azione = 'vai' then
    -- "da" è la pagina che si stava guardando: TV e tablet insieme non saltano due pagine.
    update public.anni_stato set pagina = (valori ->> 'a')::smallint, inizia_il = clock_timestamp()
    where id = 1 and pagina = (valori ->> 'da')::smallint
      and exists (select 1 from bozze.anni_schede s where s.anno = anni_stato.anno and s.ordine = (valori ->> 'a')::smallint);
  elsif azione = 'pausa' then
    update public.anni_stato set pausa = (valori ->> 'pausa')::boolean, inizia_il = clock_timestamp() where id = 1;
  elsif azione = 'durata' then
    update public.anni_stato set durata_s = (valori ->> 'secondi')::smallint where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
create function public.anni_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.anni_regia(azione, valori); $$;

-- ================================================================== scontro tra icone

create table public.icone_stato (
  id smallint primary key default 1 check (id = 1),
  anno smallint,
  attivo boolean not null default false,
  voto_s smallint not null default 20 check (voto_s between 5 and 120),
  esito_s smallint not null default 9 check (esito_s between 3 and 60),
  prossimo_il timestamptz
);
insert into public.icone_stato (id) values (1);

-- Ogni anno: prima le due sfidanti, poi chi vince contro la campionessa in carica.
create table public.icone_scontri (
  id bigint generated always as identity primary key,
  anno smallint not null,
  fase text not null check (fase in ('sfidanti', 'campione')),
  -- {id, nome, categoria, frase, anno}: gli schermi sanno solo chi è sul ring, mai chi arriverà.
  a jsonb not null,
  b jsonb not null,
  stato text not null default 'aperto' check (stato in ('aperto', 'chiuso', 'annullato')),
  inizia_il timestamptz not null,
  scade_il timestamptz not null,
  -- Chi ha votato, senza dire per chi.
  votato uuid[] not null default '{}',
  -- Tutto il resto si scrive solo alla chiusura.
  voti_a smallint, voti_b smallint,
  vince smallint,
  pari boolean,
  campione smallint,
  di_fila smallint
);
create unique index icone_uno_aperto on public.icone_scontri ((true)) where stato = 'aperto';
create table private.icone_voti (
  scontro_id bigint not null references public.icone_scontri (id) on delete cascade,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  scelta smallint not null check (scelta in (1, 2)),
  primary key (scontro_id, profilo_id)
);
create index icone_voti_profilo_idx on private.icone_voti (profilo_id);
alter table public.icone_stato enable row level security;
alter table public.icone_scontri enable row level security;
alter table private.icone_voti enable row level security;
revoke all on public.icone_stato, public.icone_scontri, private.icone_voti from public, anon, authenticated;
grant select on public.icone_stato, public.icone_scontri to authenticated;
create policy "membri leggono lo stato" on public.icone_stato for select to authenticated using ((select private.e_membro()));
create policy "membri leggono gli scontri" on public.icone_scontri for select to authenticated using ((select private.e_membro()));

create function private.icona(quale int) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', id, 'nome', nome, 'categoria', categoria, 'frase', frase, 'anno', anno) from materiale.icone where id = quale;
$$;

-- Apre il prossimo scontro dell'anno. Falso se l'anno è finito.
create function private.icone_apri(s public.icone_stato) returns boolean
language plpgsql set search_path = '' as $$
declare
  u public.icone_scontri;
  regina int;
  due smallint[];
begin
  select * into u from public.icone_scontri where anno = s.anno and stato = 'chiuso' order by id desc limit 1;
  if u.id is null then
    -- Le due dell'anno non ancora viste; se ne manca una entra una riserva.
    select array_agg(x.id order by x.riserva, x.id) into due from (
      select i.id, i.riserva from materiale.icone i
      where (i.riserva or i.anno = s.anno) and not exists (select 1 from public.icone_scontri c where c.stato = 'chiuso' and i.id in ((c.a ->> 'id')::int, (c.b ->> 'id')::int))
      order by i.riserva, i.id limit 2) x;
    if coalesce(cardinality(due), 0) < 2 then return false; end if;
    insert into public.icone_scontri (anno, fase, a, b, inizia_il, scade_il)
    values (s.anno, 'sfidanti', private.icona(due[1]), private.icona(due[2]), clock_timestamp(), clock_timestamp() + make_interval(secs => s.voto_s));
    return true;
  end if;
  regina := u.campione;
  if u.fase = 'campione' or regina = u.vince then return false; end if;
  insert into public.icone_scontri (anno, fase, a, b, inizia_il, scade_il)
  values (s.anno, 'campione', private.icona(u.vince), private.icona(regina), clock_timestamp(), clock_timestamp() + make_interval(secs => s.voto_s));
  return true;
end;
$$;

create function private.icone_chiudi(c public.icone_scontri) returns void
language plpgsql set search_path = '' as $$
declare
  uno int; due int; v int; prima int; serie int;
begin
  select count(*) filter (where scelta = 1), count(*) filter (where scelta = 2) into uno, due from private.icone_voti where scontro_id = c.id;
  select campione, di_fila into prima, serie from public.icone_scontri where stato = 'chiuso' order by id desc limit 1;
  -- A parità la campionessa (sempre la seconda) resta; tra due sfidanti decide il caso.
  v := case when uno > due then 1 when due > uno or c.fase = 'campione' then 2 else 1 + floor(random() * 2)::int end;
  v := ((case v when 1 then c.a else c.b end) ->> 'id')::int;
  update public.icone_scontri set stato = 'chiuso', voti_a = uno, voti_b = due, pari = uno = due, vince = v,
    campione = case when c.fase = 'campione' or prima is null then v else prima end,
    di_fila = case when prima is null then 1 when c.fase = 'sfidanti' then serie when v = prima then serie + 1 else 1 end
  where id = c.id;
  update public.icone_stato set prossimo_il = clock_timestamp() + make_interval(secs => esito_s) where id = 1;
end;
$$;

-- Guarda l'ora e manda avanti. La chiama la TV; se tace, i telefoni.
create function private.icone_avanza() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.icone_stato;
  c public.icone_scontri;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into s from public.icone_stato where id = 1 for update;
  select * into c from public.icone_scontri where stato = 'aperto';
  if found then
    if clock_timestamp() >= c.scade_il + interval '1 second' then perform private.icone_chiudi(c); end if;
  elsif s.attivo and clock_timestamp() >= s.prossimo_il then
    if not private.icone_apri(s) then update public.icone_stato set attivo = false, prossimo_il = null where id = 1; end if;
  end if;
end;
$$;
create function public.icone_avanza() returns void language sql set search_path = '' as $$ select private.icone_avanza(); $$;

-- Un voto a testa, si può cambiare finché c'è tempo.
create function private.icone_vota(scontro bigint, scelta smallint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.icone_scontri;
  io uuid := (select auth.uid());
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into c from public.icone_scontri where id = scontro for update;
  if c.stato is distinct from 'aperto' or clock_timestamp() > c.scade_il + interval '1 second' then raise exception 'Troppo tardi'; end if;
  insert into private.icone_voti as v (scontro_id, profilo_id, scelta) values (scontro, io, icone_vota.scelta)
  on conflict (scontro_id, profilo_id) do update set scelta = excluded.scelta;
  if io <> all (c.votato) then update public.icone_scontri set votato = votato || io where id = c.id; end if;
end;
$$;
create function public.icone_vota(scontro bigint, scelta smallint) returns void
language sql set search_path = '' as $$ select private.icone_vota(scontro, scelta); $$;
create function private.icone_mio_voto(scontro bigint) returns smallint
language sql stable security definer set search_path = '' as $$
  select scelta from private.icone_voti where scontro_id = scontro and profilo_id = (select auth.uid());
$$;
create function public.icone_mio_voto(scontro bigint) returns smallint
language sql stable set search_path = '' as $$ select private.icone_mio_voto(scontro); $$;

-- I disegni, solo delle icone già salite sul ring. Ai telefoni basta il ritratto.
create function private.icone_disegni(quali smallint[], solo_ritratto boolean) returns table (id smallint, fermo text, colpo text, sconfitta text, ritratto text)
language sql stable security definer set search_path = '' as $$
  select i.id, case when not solo_ritratto then i.fermo end, case when not solo_ritratto then i.colpo end, case when not solo_ritratto then i.sconfitta end,
    coalesce(i.ritratto, i.immagine)
  from materiale.icone i where i.id = any (quali) and private.e_membro()
    and exists (select 1 from public.icone_scontri c where i.id in ((c.a ->> 'id')::int, (c.b ->> 'id')::int));
$$;
create function public.icone_disegni(quali smallint[], solo_ritratto boolean) returns table (id smallint, fermo text, colpo text, sconfitta text, ritratto text)
language sql stable set search_path = '' as $$ select * from private.icone_disegni(quali, solo_ritratto); $$;

create function private.icone_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.icone_stato;
  c public.icone_scontri;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.icone_stato where id = 1 for update;
  select * into c from public.icone_scontri where stato = 'aperto';
  if azione = 'avvia' then
    if c.id is not null then
      -- Già sul ring: torna in onda e basta.
      update public.serata set modulo = 'icone' where id = 1 and modulo <> 'icone';
      return;
    end if;
    s.anno := (valori ->> 'anno')::smallint;
    update public.icone_stato set anno = s.anno, attivo = true, prossimo_il = null where id = 1;
    if not private.icone_apri(s) then raise exception 'Lo scontro di quest''anno è già fatto, o mancano le icone'; end if;
    update public.serata set modulo = 'icone', anno = s.anno where id = 1;
  elsif azione = 'tempo' then
    update public.icone_scontri set scade_il = greatest(scade_il, clock_timestamp()) + interval '10 seconds' where id = c.id;
  elsif azione = 'chiudi' then
    if c.id is not null then perform private.icone_chiudi(c); end if;
  elsif azione = 'rifai' then
    -- Si rivota l'ultimo scontro con le stesse due icone.
    if c.id is null then select * into c from public.icone_scontri where stato = 'chiuso' order by id desc limit 1; end if;
    if c.id is null then return; end if;
    update public.icone_scontri set stato = 'annullato' where id = c.id;
    insert into public.icone_scontri (anno, fase, a, b, inizia_il, scade_il) values (c.anno, c.fase, c.a, c.b, clock_timestamp(), clock_timestamp() + make_interval(secs => s.voto_s));
    update public.icone_stato set anno = c.anno, attivo = true, prossimo_il = null where id = 1;
    update public.serata set modulo = 'icone' where id = 1 and modulo <> 'icone';
  elsif azione = 'imposta' then
    update public.icone_stato set voto_s = coalesce((valori ->> 'voto_s')::smallint, voto_s) where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
create function public.icone_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.icone_regia(azione, valori); $$;

-- Se la regia cambia modulo, il voto aperto si annulla: alla ripresa tornano le stesse due icone.
create function private.icone_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.icone_stato set attivo = false, prossimo_il = null where id = 1;
  update public.icone_scontri set stato = 'annullato' where stato = 'aperto';
  return null;
end;
$$;
create trigger icone_pausa after update of modulo on public.serata
for each row when (old.modulo = 'icone' and new.modulo <> 'icone') execute function private.icone_pausa();

-- ================================================================== modalità test: anche questi risultati vanno a parte

create or replace function private.tabelle_serata() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.punti', 'public.lire', 'public.palline', 'public.scambi', 'public.squizz_round', 'private.squizz_soluzioni', 'private.squizz_risposte',
    'public.squizz_immagini', 'public.rota_turni', 'public.rota_giri', 'public.asta_lotti', 'public.missioni', 'public.missioni_accuse',
    'public.missioni_contestazioni', 'public.missioni_decisioni', 'public.icone_scontri', 'private.icone_voti'];
$$;
create function private.icone_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.icone_stato set anno = null, attivo = false, prossimo_il = null where id = 1;
  update public.anni_stato set anno = null, pagina = 0, pausa = false where id = 1;
  return null;
end;
$$;
create trigger icone_prova after update of prova on public.serata
for each row when (old.prova <> new.prova) execute function private.icone_prova();

revoke all on function private.icona(int), private.icone_apri(public.icone_stato), private.icone_chiudi(public.icone_scontri), private.icone_pausa(), private.icone_prova() from public, anon, authenticated;
revoke all on function private.anni_pagine(int), private.anni_regia(text, jsonb), private.icone_avanza(), private.icone_vota(bigint, smallint), private.icone_mio_voto(bigint),
  private.icone_disegni(smallint[], boolean), private.icone_regia(text, jsonb), public.anni_pagine(int), public.anni_regia(text, jsonb), public.icone_avanza(),
  public.icone_vota(bigint, smallint), public.icone_mio_voto(bigint), public.icone_disegni(smallint[], boolean), public.icone_regia(text, jsonb) from public, anon;
grant execute on function private.anni_pagine(int), private.anni_regia(text, jsonb), private.icone_avanza(), private.icone_vota(bigint, smallint), private.icone_mio_voto(bigint),
  private.icone_disegni(smallint[], boolean), private.icone_regia(text, jsonb), public.anni_pagine(int), public.anni_regia(text, jsonb), public.icone_avanza(),
  public.icone_vota(bigint, smallint), public.icone_mio_voto(bigint), public.icone_disegni(smallint[], boolean), public.icone_regia(text, jsonb) to authenticated;
alter publication supabase_realtime add table public.anni_stato, public.icone_stato, public.icone_scontri;
