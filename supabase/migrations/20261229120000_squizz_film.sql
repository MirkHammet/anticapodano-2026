-- Squizz, due categorie sui film: colonne sonore (si sente un estratto) e citazioni (si legge una battuta), sempre con quattro titoli.
-- Funzionano come i cartoni: solo fuori serie, per anno o da tutti gli anni, con i punti dell'anno.
-- Il materiale vero sta in bozze, quello di prova in bozze_test. Questa migrazione non cancella niente.

create table bozze.squizz_colonne (
  id integer generated always as identity primary key,
  anno smallint not null check (anno between 1989 and 2000),
  -- Dalla più famosa: escono in quest'ordine.
  posizione smallint not null check (posizione > 0),
  film text not null,
  alternative text[] not null check (cardinality(alternative) = 3),
  file text not null check (file ~ '^[0-9a-f]{8}\.(mp3|m4a)$'),
  durata_s smallint,
  fonte text,
  verificato boolean not null default false,
  unique (anno, posizione)
);
comment on table bozze.squizz_colonne is 'Colonne sonore dei film per lo Squizz. SPOILER: Mirko gioca. Lo stesso file esce una volta sola a serata.';
create table bozze.squizz_citazioni (
  id integer generated always as identity primary key,
  anno smallint not null check (anno between 1989 and 2000),
  posizione smallint not null check (posizione > 0),
  -- Senza virgolette: le mettono gli schermi. Più lunga di così sul telefono nasconderebbe le risposte.
  battuta text not null check (char_length(battuta) between 1 and 180),
  film text not null,
  alternative text[] not null check (cardinality(alternative) = 3),
  fonte text,
  verificato boolean not null default false,
  unique (anno, posizione)
);
comment on table bozze.squizz_citazioni is 'Battute dei film per lo Squizz. SPOILER: Mirko gioca. La stessa battuta esce una volta sola a serata.';
create table bozze_test.squizz_colonne (like bozze.squizz_colonne including all);
create table bozze_test.squizz_citazioni (like bozze.squizz_citazioni including all);

do $$
declare
  s text;
  t text;
begin
  foreach t in array array['squizz_colonne', 'squizz_citazioni'] loop
    foreach s in array array['bozze', 'bozze_test'] loop
      execute format('alter table %I.%I enable row level security', s, t);
      execute format('revoke all on %I.%I from public, anon, authenticated', s, t);
      execute format('grant select, insert, update, delete on %I.%I to service_role', s, t);
    end loop;
    execute format('create view materiale.%1$I with (security_invoker = true) as select * from bozze.%1$I where not private.in_prova()
      union all select * from bozze_test.%1$I where private.in_prova()', t);
    execute format('revoke all on materiale.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Materiale di prova, tutto inventato: tre righe per anno. I file non esistono: in TV si legge "Estratto non trovato".
insert into bozze_test.squizz_colonne (anno, posizione, film, alternative, file)
select a, p, format('Film di prova %s-%s', a, p), array[format('Altro film %s-%s A', a, p), format('Altro film %s-%s B', a, p), format('Altro film %s-%s C', a, p)],
  lpad(to_hex(a * 16 + p), 8, '0') || '.mp3'
from generate_series(1989, 2000) a, generate_series(1, 3) p;
insert into bozze_test.squizz_citazioni (anno, posizione, battuta, film, alternative)
select a, p, case p when 1 then format('Battuta di prova %s.', a)
    when 2 then format('Battuta di prova %s, di quelle che al cinema si dicono piano e poi si ripetono per anni.', a)
    else rpad(format('Battuta di prova %s, lunga quanto si può: ', a), 179, 'una parola dopo l''altra, ') || '.' end,
  format('Film citato %s-%s', a, p), array[format('Film sbagliato %s-%s A', a, p), format('Film sbagliato %s-%s B', a, p), format('Film sbagliato %s-%s col titolo lungo', a, p)]
from generate_series(1989, 2000) a, generate_series(1, 3) p;

alter table public.squizz_round drop constraint squizz_round_tipo_check;
alter table public.squizz_round add constraint squizz_round_tipo_check check (tipo in ('domanda', 'prezzo', 'brano', 'cartone', 'videogioco', 'colonna', 'citazione'));
alter table public.squizz_stato drop constraint squizz_stato_categorie_check;
alter table public.squizz_stato add constraint squizz_stato_categorie_check
  check (cardinality(categorie) > 0 and categorie <@ '{cultura,prezzi,hit,cartoni,videogiochi,colonne,citazioni}');

-- Come le sigle: si possono sempre pescare, 1989 compreso. Un estratto o una battuta già usciti non tornano, nemmeno in un altro anno.
create or replace view private.squizz_magazzino with (security_invoker = true) as
select x.*, x.categoria in ('cartoni', 'videogiochi', 'colonne', 'citazioni') or x.anno > 1989 and (x.scorta or x.anno < (select max(r.anno) from public.squizz_round r where r.anno > 1989)) is true as avanzo
from (
  select anno, posizione, 'domanda' as tipo, 'cultura' as categoria, posizione > 25 as scorta from materiale.squizz_domande
  union all select anno, posizione, 'prezzo', 'prezzi', false from materiale.houston_prezzi where posizione is not null and not riserva
  union all select anno, posizione, 'brano', 'hit', posizione > 30 from materiale.squizz_brani
  union all select c.anno, c.posizione, 'cartone', 'cartoni', true from materiale.squizz_cartoni c
    where not exists (select 1 from public.squizz_round r where r.tipo = 'cartone' and r.file = c.file)
  union all select f.anno, f.posizione, 'colonna', 'colonne', true from materiale.squizz_colonne f
    where not exists (select 1 from public.squizz_round r where r.tipo = 'colonna' and r.file = f.file)
  union all select z.anno, z.posizione, 'citazione', 'citazioni', true from materiale.squizz_citazioni z
    where not exists (select 1 from public.squizz_round r where r.tipo = 'citazione' and r.testo = z.battuta)
  union all select anno, posizione, 'videogioco', 'videogiochi', true from materiale.squizz_videogiochi) x
where not private.squizz_usata(x.anno, x.tipo, x.posizione);
revoke all on private.squizz_magazzino from public, anon, authenticated;

-- Il premio "migliore" dei film va con cinema e TV.
create or replace function private.squizz_categoria(r public.squizz_round) returns text
language sql stable set search_path = '' as $$
  select case r.tipo when 'prezzo' then 'prezzi' when 'brano' then 'musica' when 'cartone' then 'cartoni' when 'colonna' then 'schermo' when 'citazione' then 'schermo' when 'domanda' then
    (select case when d.filone = 'musica' then 'musica' when d.filone in ('cartoni', 'videogiochi', 'giochi', 'merenda') then 'cartoni' else 'schermo' end
     from materiale.squizz_domande d where d.anno = coalesce(r.anno_vero, r.anno) and d.posizione = r.usata limit 1) end;
$$;

-- Ritocchi alle funzioni che ci sono già: si cambia solo il pezzo che serve, e se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    ('squizz_apri', $v$x.tipo in ('domanda', 'prezzo')$v$, $n$x.tipo in ('domanda', 'prezzo', 'citazione')$n$),
    ('squizz_apri', $v$l.tipo in ('brano', 'cartone', 'videogioco')$v$, $n$l.tipo in ('brano', 'cartone', 'videogioco', 'colonna', 'citazione')$n$),
    ('squizz_regia', $v$x.tipo in ('domanda', 'prezzo')$v$, $n$x.tipo in ('domanda', 'prezzo', 'citazione')$n$),
    ('squizz_regia', $v$quali <@ '{hit,cartoni,videogiochi}'$v$, $n$quali <@ '{hit,cartoni,videogiochi,colonne}'$n$),
    ('squizz_crea', $v$c materiale.squizz_cartoni;$v$, $n$c materiale.squizz_cartoni;
  f materiale.squizz_colonne;
  z materiale.squizz_citazioni;$n$),
    ('squizz_crea', $v$elsif t = 'cartone' then$v$, $n$elsif t = 'colonna' then
    select * into f from materiale.squizz_colonne x where x.anno = a and x.posizione = q;
    testi := f.film || f.alternative;
  elsif t = 'citazione' then
    select * into z from materiale.squizz_citazioni x where x.anno = a and x.posizione = q;
    testi := z.film || z.alternative;
  elsif t = 'cartone' then$n$),
    ('squizz_crea', $v$when 'cartone' then 'Di che cartone$v$, $n$when 'colonna' then 'Di che film è questa musica?' when 'citazione' then z.battuta when 'cartone' then 'Di che cartone$n$),
    ('squizz_crea', $v$when 'cartone' then c.file$v$, $n$when 'colonna' then f.file when 'cartone' then c.file$n$),
    ('bozze_carica', $v$when 'squizz_cartoni' then 'anno, posizione'$v$, $n$when 'squizz_cartoni' then 'anno, posizione' when 'squizz_colonne' then 'anno, posizione' when 'squizz_citazioni' then 'anno, posizione'$n$),
    ('bozze_carica', $v$not in ('icone', 'anni_schede', 'squizz_cartoni')$v$, $n$not in ('icone', 'anni_schede', 'squizz_cartoni', 'squizz_colonne', 'squizz_citazioni')$n$),
    ('prova_materiale', $v$('Videogiochi',$v$, $n$('Colonne sonore', (select count(*) from bozze.squizz_colonne), (select count(*) from bozze_test.squizz_colonne)),
    ('Citazioni', (select count(*) from bozze.squizz_citazioni), (select count(*) from bozze_test.squizz_citazioni)),
    ('Videogiochi',$n$)) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;

-- Come prima, anche per i film: per le colonne sonore si riscrivono pure titolo ed estratto, per le citazioni titolo e battuta.
create or replace function private.squizz_risposte(tabella text, righe jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  dove text;
  quante int := 0;
  n int;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if tabella not in ('squizz_brani', 'squizz_cartoni', 'squizz_videogiochi', 'squizz_colonne', 'squizz_citazioni') then raise exception 'Tabella non ammessa'; end if;
  for r in select * from jsonb_array_elements(righe) loop
    dove := format('posizione = %L', r ->> 'posizione')
      || case when tabella <> 'squizz_videogiochi' then format(' and anno = %L', r ->> 'anno') else '' end;
    if r ? 'elimina' then
      execute format('delete from bozze.%I where %s', tabella, dove);
    else
      if jsonb_array_length(r -> 'alternative') <> 3 then raise exception 'Servono tre risposte sbagliate'; end if;
      execute format('update bozze.%I set alternative = array(select jsonb_array_elements_text($1 -> ''alternative''))%s where %s', tabella,
        case when tabella = 'squizz_cartoni' and r ? 'cartone' then ', cartone = $1 ->> ''cartone'', file = $1 ->> ''file'''
             when tabella = 'squizz_colonne' and r ? 'film' then ', film = $1 ->> ''film'', file = $1 ->> ''file'''
             when tabella = 'squizz_citazioni' and r ? 'film' then ', film = $1 ->> ''film'', battuta = $1 ->> ''battuta''' else '' end, dove) using r;
    end if;
    get diagnostics n = row_count;
    quante := quante + n;
  end loop;
  return quante;
end;
$$;

-- Ogni risposta, giusta o sbagliata, deve comparire una volta sola in tutto il materiale vero, se no si indovina per esclusione.
-- Dopo il caricamento dice quali righe dei film ripetono una risposta già scritta altrove, senza dire quale: togliendole tutte
-- (squizz_risposte con "elimina") non resta nessun doppione. Maiuscole, spazi e punteggiatura non contano.
create function private.squizz_doppioni() returns table (tabella text, anno int, posizione int)
language sql stable security definer set search_path = '' as $$
  with scritte as (
    select 1 as ordine, 'squizz_domande' as dove, d.anno::int as quando, d.posizione::int as riga, x.testo, x.n
      from bozze.squizz_domande d, unnest(array[d.giusta, d.plausibile, d.ignorante, d.goliardica]) with ordinality x(testo, n)
    union all select 1, 'squizz_brani', b.anno, b.posizione, x.testo, x.n from bozze.squizz_brani b, unnest(b.titolo || b.alternative) with ordinality x(testo, n)
    union all select 1, 'squizz_cartoni', c.anno, c.posizione, x.testo, x.n from bozze.squizz_cartoni c, unnest(c.cartone || c.alternative) with ordinality x(testo, n)
    union all select 1, 'squizz_videogiochi', v.anno, v.posizione, x.testo, x.n from bozze.squizz_videogiochi v, unnest(v.gioco || v.alternative) with ordinality x(testo, n)
    union all select 2, 'squizz_colonne', f.anno, f.posizione, x.testo, x.n from bozze.squizz_colonne f, unnest(f.film || f.alternative) with ordinality x(testo, n)
    union all select 3, 'squizz_citazioni', z.anno, z.posizione, x.testo, x.n from bozze.squizz_citazioni z, unnest(z.film || z.alternative) with ordinality x(testo, n)
  ), contate as (
    select s.*, regexp_replace(lower(s.testo), '[^[:alnum:]]+', '', 'g') as chiave from scritte s
  ), in_fila as (
    select k.*, row_number() over (partition by k.chiave order by k.ordine, k.quando, k.riga, k.n) as volta from contate k
  )
  select distinct i.dove, i.quando, i.riga from in_fila i where i.ordine > 1 and i.volta > 1 and private.e_staff();
$$;
create function public.squizz_doppioni() returns table (tabella text, anno int, posizione int)
language sql stable set search_path = '' as $$ select * from private.squizz_doppioni(); $$;
revoke all on function private.squizz_doppioni(), public.squizz_doppioni() from public, anon;
grant execute on function private.squizz_doppioni(), public.squizz_doppioni() to authenticated;
