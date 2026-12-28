-- I videogiochi valgono per il loro anno, come le altre categorie: "solo il 1994" pesca quelli del 1994, "tutti gli anni"
-- li pesca tutti. Prima finivano tutti in un anno solo. Continuano a non dare punti.
create or replace view private.squizz_magazzino with (security_invoker = true) as
select x.*, x.categoria in ('cartoni', 'videogiochi') or x.anno > 1989 and (x.scorta or x.anno < (select max(r.anno) from public.squizz_round r where r.anno > 1989)) is true as avanzo
from (
  select anno, posizione, 'domanda' as tipo, 'cultura' as categoria, posizione > 25 as scorta from materiale.squizz_domande
  union all select anno, posizione, 'prezzo', 'prezzi', false from materiale.houston_prezzi where posizione is not null and not riserva
  union all select anno, posizione, 'brano', 'hit', posizione > 30 from materiale.squizz_brani
  union all select c.anno, c.posizione, 'cartone', 'cartoni', true from materiale.squizz_cartoni c
    where not exists (select 1 from public.squizz_round r where r.tipo = 'cartone' and r.file = c.file)
  union all select anno, posizione, 'videogioco', 'videogiochi', true from materiale.squizz_videogiochi) x
where not private.squizz_usata(x.anno, x.tipo, x.posizione);
revoke all on private.squizz_magazzino from public, anon, authenticated;

-- La posizione di un videogioco è unica: se è uscito una volta è uscito, qualunque anno sia scritto sulla domanda.
create or replace function private.squizz_usata(a int, t text, q int) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.squizz_round r where r.tipo = t and r.usata = q and (t = 'videogioco' or coalesce(r.anno_vero, r.anno) = a));
$$;

-- Ritocchi alle funzioni che ci sono già: si cambia solo il pezzo che serve, e se non c'è più ci si ferma.
do $$
declare
  c record;
  dopo text;
begin
  for c in select * from (values
    ('squizz_apri', $v$x.categoria = 'videogiochi' or case$v$, $n$case$n$),
    ('squizz_regia', $v$x.categoria = 'videogiochi' or case$v$, $n$case$n$),
    ('squizz_regia', $v$case when quali = '{videogiochi}' then 1 else coalesce((valori ->> 'anno')::smallint, 0) end$v$, $n$coalesce((valori ->> 'anno')::smallint, 0)$n$)
  ) as t(funzione, vecchio, nuovo) loop
    select pg_get_functiondef(p.oid) into strict dopo from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = c.funzione;
    if strpos(dopo, c.vecchio) = 0 then raise exception 'In private.% non trovo: %', c.funzione, c.vecchio; end if;
    execute replace(dopo, c.vecchio, c.nuovo);
  end loop;
end $$;

-- I videogiochi di prova, uno o due per anno.
update bozze_test.squizz_videogiochi set anno = 1990 + (posizione - 1) % 11;

-- La regia può riscrivere le risposte del materiale vero senza vederlo e senza cambiare le righe: solo risposte sbagliate
-- (per le sigle anche titolo ed estratto). Con "elimina" toglie una riga. Restituisce solo quante righe ha toccato.
create function private.squizz_risposte(tabella text, righe jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  dove text;
  quante int := 0;
  n int;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if tabella not in ('squizz_brani', 'squizz_cartoni', 'squizz_videogiochi') then raise exception 'Tabella non ammessa'; end if;
  for r in select * from jsonb_array_elements(righe) loop
    dove := format('posizione = %L', r ->> 'posizione')
      || case when tabella <> 'squizz_videogiochi' then format(' and anno = %L', r ->> 'anno') else '' end;
    if r ? 'elimina' then
      execute format('delete from bozze.%I where %s', tabella, dove);
    else
      if jsonb_array_length(r -> 'alternative') <> 3 then raise exception 'Servono tre risposte sbagliate'; end if;
      execute format('update bozze.%I set alternative = array(select jsonb_array_elements_text($1 -> ''alternative''))%s where %s', tabella,
        case when tabella = 'squizz_cartoni' and r ? 'cartone' then ', cartone = $1 ->> ''cartone'', file = $1 ->> ''file''' else '' end, dove) using r;
    end if;
    get diagnostics n = row_count;
    quante := quante + n;
  end loop;
  return quante;
end;
$$;
create function public.squizz_risposte(tabella text, righe jsonb) returns int
language sql set search_path = '' as $$ select private.squizz_risposte(tabella, righe); $$;
revoke all on function private.squizz_risposte(text, jsonb), public.squizz_risposte(text, jsonb) from public, anon;
grant execute on function private.squizz_risposte(text, jsonb), public.squizz_risposte(text, jsonb) to authenticated;
