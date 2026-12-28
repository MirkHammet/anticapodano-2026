-- Scontro tra icone e presentazione degli anni, con materiale finto.
insert into auth.users select ('00000000-0000-0000-0000-00000000003' || g)::uuid from generate_series(0, 3) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000003' || g)::uuid, 'I' || g, 'i' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 3) g;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000003' || g, false) $$;
create function pg_temp.vota(uno int, due int) returns public.icone_scontri language plpgsql as $$
declare c public.icone_scontri;
begin
  select * into c from public.icone_scontri where stato = 'aperto';
  for g in 1..uno + due loop perform pg_temp.sono(g); perform public.icone_vota(c.id, 2::smallint); perform public.icone_vota(c.id, (case when g <= uno then 1 else 2 end)::smallint); end loop;
  perform pg_temp.sono(0);
  assert (select cardinality(votato) = uno + due and voti_a is null from public.icone_scontri where id = c.id), 'votato';
  update public.icone_scontri set scade_il = now() - interval '2 s' where id = c.id; perform public.icone_avanza();
  update public.icone_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null;
  select * into c from public.icone_scontri where id = c.id;
  perform public.icone_avanza();
  return c;
end $$;
insert into bozze.icone (id, anno, nome, frase, riserva) select g, 1990 + (g - 1) / 2, 'Icona finta ' || g, 'Grido finto', false from generate_series(1, 7) g;
insert into bozze.icone (id, anno, nome, frase, riserva) values (90, 1990, 'Riserva finta', 'x', true);
insert into bozze_test.icone (id, anno, nome, frase) values (1, 1990, 'PROVA 1', 'x'), (2, 1990, 'PROVA 2', 'x');
insert into bozze.anni_schede (anno, ordine, titolo) values (1990, 0, 'Apertura'), (1990, 1, 'Uno'), (1990, 2, 'Due');
do $$
declare c public.icone_scontri;
begin
  perform pg_temp.sono(1);
  begin perform public.icone_regia('avvia', '{"anno":1990}'); assert false, 'un ospite comanda'; exception when raise_exception then null; end;
  perform pg_temp.sono(0);
  perform public.icone_regia('avvia', '{"anno":1990}');
  assert (select count(*) from public.icone_disegni(array[1, 2, 3]::smallint[], true)) = 2, 'disegni solo di chi è sul ring';
  c := pg_temp.vota(2, 1);
  assert c.vince = 1 and c.campione = 1 and c.di_fila = 1 and c.voti_a = 2 and c.voti_b = 1, 'prima campionessa';
  assert not exists (select 1 from public.icone_scontri where stato = 'aperto') and (select not attivo from public.icone_stato), 'il primo anno basta uno scontro';
  begin perform public.icone_regia('avvia', '{"anno":1990}'); assert false, 'anno ripetuto'; exception when raise_exception then null; end;
  perform public.icone_regia('avvia', '{"anno":1991}');
  c := pg_temp.vota(0, 2); assert c.vince = 4 and c.campione = 1 and c.fase = 'sfidanti', 'sfidante';
  -- Interrotto a metà: riprende dalle stesse due.
  update public.serata set modulo = 'attesa'; assert not exists (select 1 from public.icone_scontri where stato = 'aperto'), 'pausa';
  perform public.icone_regia('avvia', '{"anno":1991}');
  c := pg_temp.vota(1, 1); assert c.fase = 'campione' and c.vince = 1 and c.pari and c.di_fila = 2, 'a parità resta la campionessa';
  perform public.icone_regia('rifai'); c := pg_temp.vota(2, 0); assert c.vince = 4 and c.campione = 4 and c.di_fila = 1, 'si rivota e cambia';
  perform public.icone_regia('avvia', '{"anno":1993}');
  assert (select (a ->> 'id')::int = 7 and (b ->> 'id')::int = 90 from public.icone_scontri where stato = 'aperto'), 'riserva';

  perform public.prova_regia('accendi');
  assert (select count(*) from public.icone_scontri) = 0 and (select anno is null from public.icone_stato), 'prova pulita';
  perform public.icone_regia('avvia', '{"anno":1990}');
  assert (select a ->> 'nome' = 'PROVA 1' from public.icone_scontri where stato = 'aperto'), 'icone finte';
  assert (select count(*) from public.anni_pagine(1990)) = 3, 'presentazioni vere anche in prova';
  perform public.prova_regia('spegni');
  assert (select count(*) from public.icone_scontri) = 6 and (select count(*) from private.icone_voti) = 9 and not exists (select 1 from public.icone_scontri where a ->> 'nome' like 'PROVA%'), 'scontri veri tornati';

  perform public.anni_regia('avvia', '{"anno":1990}'); perform public.anni_regia('vai', '{"da":0,"a":1}'); perform public.anni_regia('vai', '{"da":0,"a":2}'); perform public.anni_regia('vai', '{"da":1,"a":7}');
  assert (select pagina = 1 and anno = 1990 from public.anni_stato) and (select modulo = 'anni' and anno = 1990 from public.serata), 'pagine';
end $$;
set role authenticated;
do $$ begin
  begin perform 1 from private.icone_voti; assert false, 'voti leggibili'; exception when insufficient_privilege then null; end;
  begin perform 1 from bozze.icone; assert false, 'icone leggibili'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo ICONE OK
