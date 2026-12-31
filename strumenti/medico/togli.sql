-- Toglie il medico dello Squizz dal database: il contrario esatto di supabase/migrations/20261231120000_medico_squizz.sql.
-- Si perdono solo il registro dei tempi e i referti: punti, lire, domande e giochi non si toccano. Le pagine nuove reggono: senza queste tabelle il medico sparisce da solo.
-- Non a domanda aperta. Per spegnerlo e basta non serve: "Spento" in regia, Salute, Medico dello Squizz.
begin;

do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    ('squizz_crea', $v$make_interval(secs => s.lettura_s)$v$, $n$interval '2.5 seconds'$n$),
    ('squizz_avanza', $v$private.in_finale(s.tempo_s + 6 + ceil(s.lettura_s)::int)$v$, $n$private.in_finale(s.tempo_s + 9)$n$)) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;

create or replace function private.tabelle_ora_vera() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.profili', 'public.serata', 'public.facce', 'public.avatar_modelli', 'private.festa_salvata', 'private.ingressi'];
$$;

do $$
declare f record;
begin
  -- Prima le porte pubbliche, poi ciò che chiamano.
  for f in select p.oid::regprocedure as firma from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname ~ '^diagnosi_(scrivi|io|regia|vedi|referto)$' order by n.nspname = 'private' loop
    execute format('drop function %s', f.firma);
  end loop;
end $$;

drop table public.diagnosi_stato, public.diagnosi_referti, private.diagnosi_righe;
alter table public.squizz_stato drop column lettura_s;

commit;
