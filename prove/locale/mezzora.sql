-- Un anno ogni mezz'ora: scatti, coda, conferma in ordine, doppi tocchi, ora di partenza, spento, orologio di prova e ritorno alla festa. Materiale finto.
insert into auth.users select ('00000000-0000-0000-0000-00000000006' || g)::uuid from generate_series(0, 1) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000006' || g)::uuid, 'M' || g, 'm' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 1) g;
insert into bozze.anni_schede (anno, ordine, titolo) select a, g, 'Pagina ' || g from generate_series(1989, 1992) a, generate_series(0, 2) g;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000006' || g, false) $$;
create function pg_temp.rifiuta(comando text) returns boolean language plpgsql as $$ begin execute comando; return false; exception when raise_exception then return true; end $$;
create function pg_temp.alle(ora text) returns void language sql as $$ select public.orologio_regia('imposta', jsonb_build_object('quando', '2026-12-31T' || ora)) $$;
create function pg_temp.fatti() returns text language sql as $$ select coalesce(string_agg(right(anno::text, 2), ' ' order by anno), '') from public.anni_confermati $$;
create function pg_temp.in_onda(m text, a int) returns boolean language sql as $$ select modulo = m and anno is not distinct from a from public.serata $$;

do $$ begin
  assert (select anni_a_tempo and anni_da = timestamptz '2026-12-31 18:00+01' from public.serata), 'accesa, dalle 18 della festa';
  assert private.anno_scatta(1989) = timestamptz '2026-12-31 18:00+01' and private.anno_scatta(1990) = timestamptz '2026-12-31 18:30+01' and private.anno_scatta(2000) = timestamptz '2026-12-31 23:30+01', 'dodici anni, mezz''ora l''uno';

  -- La festa vera ha già giocato il 1989: la prova non lo deve toccare.
  perform pg_temp.sono(0);
  update public.serata set anni_da = clock_timestamp() + interval '2 hours'; update public.serata set anno = 1990; assert pg_temp.fatti() = '', 'nei preparativi scegliere un anno non conta';
  update public.serata set anni_da = clock_timestamp() + interval '10 minutes'; update public.serata set anno = 1989; assert pg_temp.fatti() = '89', 'un anno scelto a mano non torna in coda';
  update public.serata set anni_da = '2026-12-31 18:00+01';
  perform public.prova_regia('accendi'); assert pg_temp.fatti() = '', 'la prova parte da zero';

  perform pg_temp.alle('17:59:30'); assert pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1989}')$q$), 'prima delle 18 non è ora';
  perform pg_temp.alle('18:00:00'); assert pg_temp.in_onda('attesa', null), 'scattata l''ora non cambia niente';
  perform pg_temp.sono(1); assert pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1989}')$q$), 'un ospite'; perform pg_temp.sono(0);
  perform public.anno_regia('conferma', '{"anno":1989}'); assert pg_temp.in_onda('anni', 1989) and pg_temp.fatti() = '89', 'confermato: parte la catena del 1989';
  assert (select attiva and anno = 1989 and passo = 1 from public.scaletta), 'la catena è quella';

  -- Tre scatti senza conferma: in coda, e solo in ordine.
  perform pg_temp.alle('19:30:05'); assert pg_temp.in_onda('anni', 1989), 'l''anno non cambia da solo';
  assert pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1991}')$q$) and pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1993}')$q$), 'prima il 1990';
  perform public.anno_regia('conferma', '{"anno":1990}'); perform public.anno_regia('conferma', '{"anno":1990}');
  assert pg_temp.in_onda('anni', 1990) and pg_temp.fatti() = '89 90', 'due tocchi, un anno solo';
  perform public.anno_regia('fatto', '{"anno":1991,"si":true}'); perform public.anno_regia('conferma', '{"anno":1992}');
  assert pg_temp.in_onda('anni', 1992) and pg_temp.fatti() = '89 90 91 92', 'tolto dalla coda, si passa al seguente';
  perform public.anno_regia('fatto', '{"anno":1991,"si":false}'); assert pg_temp.fatti() = '89 90 92', 'e si può rimettere';
  perform public.anno_regia('conferma', '{"anno":1991}'); assert pg_temp.in_onda('anni', 1991), 'e giocare';

  -- Giocato per un'altra strada, in anticipo.
  perform public.scaletta_regia('via', '{"anno":1993}'); assert pg_temp.fatti() like '%93', 'il via dalla catena conta';
  -- Niente da giocare nella catena: l'anno cambia lo stesso.
  perform public.scaletta_regia('passi', '{"passi":["anni"]}'); delete from bozze.anni_schede where anno = 1994;
  perform pg_temp.alle('20:30:00'); perform public.anno_regia('conferma', '{"anno":1994}'); assert (select anno = 1994 from public.serata) and pg_temp.fatti() like '%94', 'anno senza materiale';
  perform public.scaletta_regia('passi', '{"passi":["anni","squizz","classifica"]}');

  -- Indietro con l'orologio: ciò che deve ancora scattare torna da fare.
  perform pg_temp.alle('18:29:50'); assert pg_temp.fatti() = '89', 'dal 1990 in poi si rifà';

  -- Ora di partenza diversa, e spento.
  update public.serata set anni_da = '2026-12-31 19:00+01'; perform pg_temp.alle('19:00:01'); delete from public.anni_confermati where true;
  perform public.anno_regia('conferma', '{"anno":1989}'); assert pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1990}')$q$), 'dalle 19 il 1990 è alle 19:30';
  perform pg_temp.alle('19:30:00'); update public.serata set anni_a_tempo = false; assert pg_temp.rifiuta($q$select public.anno_regia('conferma', '{"anno":1990}')$q$), 'spenta, niente scatti';
  update public.serata set anni_a_tempo = true, anni_da = '2026-12-31 18:00+01';
  assert pg_temp.rifiuta($q$select public.anno_regia('fatto', '{"anno":2001,"si":true}')$q$) and pg_temp.rifiuta($q$select public.anno_regia('boh', '{"anno":1990}')$q$), 'comandi sbagliati';

  perform public.prova_regia('azzera'); assert pg_temp.fatti() = '', 'da capo';
  perform pg_temp.alle('18:30:00'); perform public.anno_regia('conferma', '{"anno":1989}'); perform public.anno_regia('conferma', '{"anno":1990}');
  perform public.prova_regia('spegni'); assert pg_temp.fatti() = '89' and pg_temp.in_onda('attesa', 1989), 'spento il test tornano gli anni della festa';
end $$;

-- ---------------------------------------------------------------- permessi
set role authenticated;
do $$ begin
  perform set_config('app.uid', '00000000-0000-0000-0000-000000000060', false);
  assert (select count(*) = 1 from public.anni_confermati), 'la regia li legge';
  update public.serata set anni_a_tempo = false where id = 1; assert found, 'e comanda'; update public.serata set anni_a_tempo = true where id = 1;
  begin insert into public.anni_confermati values (1995); assert false, 'scrivibile a mano'; exception when insufficient_privilege then null; end;
  perform set_config('app.uid', '00000000-0000-0000-0000-000000000061', false);
  assert (select count(*) = 0 from public.anni_confermati), 'un ospite no';
  update public.serata set anni_a_tempo = false where id = 1; assert not found, 'né comanda';
end $$;
reset role;
\echo MEZZORA OK
