-- Squizz, categoria Cartoni: per ogni anno, dal 1989, le sigle dei cartoni in versione strumentale.
-- Il materiale sta in bozze.squizz_cartoni (vero) e bozze_test.squizz_cartoni (di prova), come il resto dello Squizz.

create table bozze.squizz_cartoni (
  id integer generated always as identity primary key,
  anno smallint not null check (anno between 1989 and 2000),
  -- Dalla più famosa: escono in quest'ordine.
  posizione smallint not null check (posizione > 0),
  cartone text not null,
  alternative text[] not null check (cardinality(alternative) = 3),
  file text not null check (file ~ '^[0-9a-f]{8}\.(mp3|m4a)$'),
  durata_s smallint,
  fonte text,
  verificato boolean not null default false,
  unique (anno, posizione)
);
comment on table bozze.squizz_cartoni is 'Sigle dei cartoni per lo Squizz. SPOILER: Mirko gioca. Lo stesso file può tornare in più anni, ma esce una volta sola a serata.';
create table bozze_test.squizz_cartoni (like bozze.squizz_cartoni including all);

do $$
declare
  s text;
begin
  foreach s in array array['bozze', 'bozze_test'] loop
    execute format('alter table %I.squizz_cartoni enable row level security', s);
    execute format('revoke all on %I.squizz_cartoni from public, anon, authenticated', s);
    execute format('grant select, insert, update, delete on %I.squizz_cartoni to service_role', s);
  end loop;
end $$;
create view materiale.squizz_cartoni with (security_invoker = true) as
  select * from bozze.squizz_cartoni where not private.in_prova()
  union all select * from bozze_test.squizz_cartoni where private.in_prova();
revoke all on materiale.squizz_cartoni from public, anon, authenticated;

alter table public.squizz_round drop constraint squizz_round_tipo_check;
alter table public.squizz_round add constraint squizz_round_tipo_check check (tipo in ('domanda', 'prezzo', 'brano', 'cartone', 'videogioco'));
comment on column public.squizz_stato.categorie is 'Fuori serie: da quali categorie si pesca. Null = serie normale dell''anno.';

-- Le sigle non servono alla serie di nessun anno, quindi si possono sempre pescare, 1989 compreso.
-- Una sigla già sentita in un altro anno non torna.
create or replace view private.squizz_magazzino with (security_invoker = true) as
select x.*, x.categoria = 'cartoni' or x.anno > 1989 and (x.scorta or x.anno < (select max(r.anno) from public.squizz_round r where r.anno > 1989)) is true as avanzo
from (
  select anno, posizione, 'domanda' as tipo, 'cultura' as categoria, posizione > 25 as scorta from materiale.squizz_domande
  union all select anno, posizione, 'prezzo', 'prezzi', false from materiale.houston_prezzi where posizione is not null and not riserva
  union all select anno, posizione, 'brano', 'hit', posizione > 30 from materiale.squizz_brani
  union all select c.anno, c.posizione, 'cartone', 'cartoni', true from materiale.squizz_cartoni c
    where not exists (select 1 from public.squizz_round r where r.tipo = 'cartone' and r.file = c.file)
  union all select 1::smallint, posizione, 'videogioco', 'videogiochi', true from materiale.squizz_videogiochi) x
where not private.squizz_usata(x.anno, x.tipo, x.posizione);
revoke all on private.squizz_magazzino from public, anon, authenticated;

create or replace function private.squizz_categoria(r public.squizz_round) returns text
language sql stable set search_path = '' as $$
  select case r.tipo when 'prezzo' then 'prezzi' when 'brano' then 'musica' when 'cartone' then 'cartoni' when 'domanda' then
    (select case when d.filone = 'musica' then 'musica' when d.filone in ('cartoni', 'videogiochi', 'giochi', 'merenda') then 'cartoni' else 'schermo' end
     from materiale.squizz_domande d where d.anno = coalesce(r.anno_vero, r.anno) and d.posizione = r.usata limit 1) end;
$$;

-- Ritocchi alle funzioni che ci sono già: si cambia solo il pezzo che serve, e se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
  dopo text;
begin
  for r in select * from (values
    ('squizz_apri', 'l.tipo in (''brano'', ''videogioco'')', 'l.tipo in (''brano'', ''cartone'', ''videogioco'')'),
    ('squizz_crea', 'v materiale.squizz_videogiochi;', 'v materiale.squizz_videogiochi;
  c materiale.squizz_cartoni;'),
    ('squizz_crea', 'elsif t = ''brano'' then', 'elsif t = ''cartone'' then
    select * into c from materiale.squizz_cartoni x where x.anno = a and x.posizione = q;
    testi := c.cartone || c.alternative;
  elsif t = ''brano'' then'),
    ('squizz_crea', 'when ''videogioco'' then ''Che videogioco è?''', 'when ''cartone'' then ''Di che cartone è questa musica?'' when ''videogioco'' then ''Che videogioco è?'''),
    ('squizz_crea', 'when ''videogioco'' then v.file', 'when ''cartone'' then c.file when ''videogioco'' then v.file'),
    ('bozze_carica', 'when ''squizz_brani'' then ''anno, posizione''', 'when ''squizz_brani'' then ''anno, posizione'' when ''squizz_cartoni'' then ''anno, posizione'''),
    ('prova_materiale', '(''Videogiochi'',', '(''Sigle dei cartoni'', (select count(*) from bozze.squizz_cartoni), (select count(*) from bozze_test.squizz_cartoni)),
    (''Videogiochi'',')) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    dopo := replace(prima, r.vecchio, r.nuovo);
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute dopo;
  end loop;
end $$;
