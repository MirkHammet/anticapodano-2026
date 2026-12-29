-- Presentazione degli anni, catena dell'anno e tutorial in TV, con materiale finto.
insert into auth.users select ('00000000-0000-0000-0000-00000000003' || g)::uuid from generate_series(0, 3) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000003' || g)::uuid, 'I' || g, 'i' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 3) g;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000003' || g, false) $$;
create function pg_temp.sbaglia(comando text, perche text) returns void language plpgsql as $$
begin
  begin execute comando; exception when raise_exception then return; end;
  raise 'doveva fallire: %', perche using errcode = 'assert_failure';
end $$;
insert into bozze.anni_schede (anno, ordine, titolo) values (1990, 0, 'Apertura'), (1990, 1, 'Uno'), (1990, 2, 'Due');
do $$
begin
  perform pg_temp.sono(0);
  assert (select passi = '{anni,squizz,classifica}' and passo = 1 and not attiva from public.scaletta), 'catena senza lo scontro tra icone';
  perform public.prova_regia('accendi'); assert (select count(*) from public.anni_pagine(1990)) = 3, 'presentazioni vere anche in prova'; perform public.prova_regia('spegni');

  perform public.anni_regia('avvia', '{"anno":1990}'); perform public.anni_regia('vai', '{"da":0,"a":1}'); perform public.anni_regia('vai', '{"da":0,"a":2}'); perform public.anni_regia('vai', '{"da":1,"a":7}');
  assert (select pagina = 1 and anno = 1990 from public.anni_stato) and (select modulo = 'anni' and anno = 1990 from public.serata), 'pagine';

  -- Catena dell'anno: ogni attività finita fa partire la prossima.
  perform public.scaletta_regia('via', '{"anno":1990}'); perform public.scaletta_avanza();
  assert (select modulo = 'anni' and anno = 1990 from public.serata) and (select finito_il is null and attiva from public.scaletta), 'parte dall''anno in TV';
  update public.anni_stato set pagina = 2, inizia_il = now() - interval '1 hour'; perform public.scaletta_regia('da_sola', '{"si":false}'); perform public.scaletta_avanza(); perform public.scaletta_avanza();
  assert (select prossimo_il > now() and passo = 1 from public.scaletta), 'finite le pagine, un attimo di pausa';
  update public.scaletta set prossimo_il = now() - interval '1 s'; perform public.scaletta_avanza();
  assert (select modulo = 'anni' from public.serata) and (select finito_il is not null from public.scaletta), 'spento, aspetta la regia';
  perform public.scaletta_regia('da_sola', '{"si":true}'); perform public.scaletta_avanza();
  assert (select modulo = 'squizz' from public.serata) and (select attivo and anno = 1990 from public.squizz_stato) and (select passo = 2 from public.scaletta), 'riacceso, poi lo Squizz, già avviato';
  update public.serata set modulo = 'asta'; perform public.scaletta_avanza();
  assert (select not attiva from public.scaletta), 'la regia manda altro: la catena si ferma';
  perform public.scaletta_regia('riprendi'); assert (select modulo = 'squizz' from public.serata) and (select attiva from public.scaletta), 'e riprende da lì';
  perform public.scaletta_regia('avanti'); assert (select modulo = 'classifica' from public.serata), 'dopo lo Squizz la classifica';
  perform pg_temp.sbaglia($q$select public.scaletta_regia('avanti')$q$, 'oltre la fine');
  perform public.scaletta_regia('passi', '{"passi":["squizz","classifica","rota"]}');
  assert (select passo = 2 and attiva from public.scaletta), 'cambiano i passi, quello in onda resta';
  perform public.scaletta_regia('passi', '{"passi":["anni","classifica"]}'); perform public.scaletta_regia('via', '{"anno":1995}');
  assert (select modulo = 'classifica' and anno = 1995 from public.serata), 'senza pagine si salta';

  -- Tutorial: avanti e indietro dalla regia, mai fuori dalle otto pagine, e un doppio tocco non ne salta una.
  perform public.tutorial_regia('pagina', '{"a":5}'); perform public.tutorial_regia('apri');
  assert (select modulo = 'tutorial' from public.serata) and (select pagina = 1 from public.tutorial_stato), 'si apre dalla prima';
  perform public.tutorial_regia('pagina', '{"da":1,"a":2}'); perform public.tutorial_regia('pagina', '{"da":1,"a":2}'); assert (select pagina = 2 from public.tutorial_stato), 'doppio tocco';
  perform public.tutorial_regia('pagina', '{"da":2,"a":1}'); assert (select pagina = 1 from public.tutorial_stato), 'indietro';
  perform public.tutorial_regia('pagina', '{"a":0}'); assert (select pagina = 1 from public.tutorial_stato), 'prima della prima';
  perform public.tutorial_regia('pagina', '{"a":9}'); assert (select pagina = 8 from public.tutorial_stato), 'oltre l''ultima';
  update public.serata set modulo = 'classifica'; assert (select pagina = 8 from public.tutorial_stato), 'interrotto, resta dov''era';
  perform public.prova_regia('accendi'); assert (select pagina = 1 from public.tutorial_stato), 'in prova da capo'; perform public.prova_regia('spegni');

  perform pg_temp.sono(1);
  perform pg_temp.sbaglia($q$select public.scaletta_regia('avanti')$q$, 'un ospite comanda la catena');
  perform pg_temp.sbaglia($q$select public.tutorial_regia('apri')$q$, 'un ospite comanda il tutorial');
end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.tutorial_stato) = 1, 'gli schermi leggono la pagina';
  begin update public.tutorial_stato set pagina = 2; assert false, 'pagina modificabile'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$ begin begin perform 1 from public.tutorial_stato; assert false, 'tutorial senza accesso'; exception when insufficient_privilege then null; end; end $$;
reset role;
\echo CATENA OK
