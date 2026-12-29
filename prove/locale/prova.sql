-- Modalità prova: si accende sopra una festa già iniziata, si gioca, si spegne, e la festa torna identica.
insert into auth.users select ('00000000-0000-0000-0000-00000000002' || g)::uuid from generate_series(0, 4) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000002' || g)::uuid, 'P' || g, 'p' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 4) g;
insert into public.gadget (id, nome, etichetta, serie) select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4 from generate_series(1, 18) g on conflict do nothing;
insert into bozze_test.squizz_domande (anno, posizione, domanda, giusta, plausibile, ignorante, goliardica) select 1991, p, 'PROVA ' || p, 'A', 'B', 'C', 'D' from unnest(array[1, 2, 3, 26]) p;
insert into bozze_test.missioni (id, titolo, testo, riuscita, difficolta) overriding system value select g, 'PROVA ' || g, 'PROVA', 'x', 1 from generate_series(1, 2) g;
create function pg_temp.id(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000002' || g)::uuid $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.id(g)::text, false) $$;
create function pg_temp.impronta() returns text language plpgsql as $$
declare t text; h text; r text := '';
begin
  foreach t in array private.tabelle_serata() loop execute format('select coalesce(md5(string_agg(x::text, '','' order by x::text)), ''-'') from %s x', t) into h; r := r || h; end loop;
  return r;
end $$;
do $$
declare prima text; n int; r public.squizz_round;
begin
  perform pg_temp.sono(1);
  begin perform public.prova_regia('accendi'); assert false, 'un ospite accende la prova'; exception when raise_exception then null; end;
  perform pg_temp.sono(0);
  -- Una festa con dentro un po' di tutto.
  perform public.squizz_regia('avvia', '{"anno":1991,"quante":3}');
  update public.squizz_stato set prossimo_il = now() - interval '1 s'; perform public.squizz_avanza();
  select * into r from public.squizz_round order by id desc limit 1;
  assert r.testo not like 'PROVA%', 'domanda finta alla festa';
  update public.squizz_round set inizia_il = now() - interval '1 s' where id = r.id; perform public.squizz_rispondi(r.id, 1::smallint);
  insert into public.punti (profilo_id, punti, gioco, motivo, riferimento, assegnato_da) values (pg_temp.id(1), 5, 'mano', 'x', 'a', pg_temp.id(4)), (pg_temp.id(4), 5, 'mano', 'x', 'a', null);
  insert into public.lire (profilo_id, lire, motivo) values (pg_temp.id(1), 1000, 'x');
  perform private.pallina_dai(pg_temp.id(1), 'mano', 'x', 'uno'); perform private.pallina_dai(pg_temp.id(2), 'mano', 'x', 'due');
  insert into public.antinatale_gacha (gadget_id, di) values (3, 'p2'), (7, 'p3'); perform private.antinatale_collega('p2', pg_temp.id(2));
  update public.palline set profilo_id = pg_temp.id(3) where gioco = 'antinatale'; -- scambiato
  insert into public.scambi (da, a, da_pallina, a_pallina) select pg_temp.id(1), pg_temp.id(2), (select id from public.palline where riferimento = 'uno'), (select id from public.palline where riferimento = 'due');
  perform public.missioni_regia('imposta', '{"attive":true}'); perform public.missioni_azione('avanza');
  assert (select count(*) from public.missioni where titolo not like 'PROVA%') > 0, 'missioni vere';
  update public.missioni set testimone_id = pg_temp.id(2);
  update public.serata set anno = 1993; update public.rota_spicchi set attivo = false where id = 4;
  update public.squizz_stato set attivo = false; perform public.squizz_avanza();
  prima := pg_temp.impronta();

  perform public.prova_regia('accendi'); perform public.prova_regia('accendi');
  assert (select prova and modulo = 'attesa' from public.serata), 'accesa';
  assert (select count(*) from public.punti) + (select count(*) from public.squizz_round) + (select count(*) from public.lire) + (select count(*) from public.missioni) = 0, 'si parte puliti';
  assert (select profilo_id = pg_temp.id(2) from public.palline where riferimento = 'pezzo:3') and (select count(*) from public.palline) = 1, 'pezzi dell''Antinatale anche in prova';
  perform public.squizz_regia('avvia', '{"anno":1991,"quante":4}');
  for i in 1..5 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select count(*) >= 3 and bool_and(testo like 'PROVA%') from public.squizz_round), 'domande vere in prova';
  perform public.missioni_regia('imposta', '{"attive":true}'); perform public.missioni_azione('avanza');
  assert (select count(*) = 5 and bool_and(titolo like 'PROVA%') from public.missioni), 'cinque missioni finte, anche ripetute';
  perform private.pallina_dai(pg_temp.id(1), 'mano', 'x', 'uno');
  update public.serata set mezzanotte = now();
  perform public.prova_regia('azzera');
  assert (select count(*) from public.missioni) = 0 and (select prova from public.serata), 'azzera';
  perform private.pallina_dai(pg_temp.id(1), 'mano', 'x', 'uno');
  -- Uno si iscrive durante la prova.
  perform private.antinatale_collega('p3', pg_temp.id(3));

  perform public.prova_regia('spegni');
  assert (select not prova and anno = 1993 and mezzanotte > now() from public.serata), 'spenta';
  assert (select count(*) from public.palline where riferimento = 'pezzo:7') = 1, 'pezzo di chi si è iscritto in prova';
  delete from public.palline where riferimento = 'pezzo:7';
  assert pg_temp.impronta() = prima, 'la festa non è tornata com''era';
  assert (select attive from public.missioni_stato) and (select not attivo from public.rota_spicchi where id = 4), 'stati';

  -- Un profilo cancellato durante la prova non blocca il ritorno.
  perform public.prova_regia('accendi'); delete from auth.users where id = pg_temp.id(4); perform public.prova_regia('spegni');
  assert (select assegnato_da is null from public.punti where profilo_id = pg_temp.id(1) and gioco = 'mano') and (select count(*) from public.punti where gioco = 'mano') = 1, 'profilo cancellato';
  insert into public.punti (profilo_id, punti, gioco, motivo) values (pg_temp.id(1), 1, 'mano', 'dopo');

  -- Caricamento: mai sul quiz vero, due volte vale una.
  assert public.bozze_carica(true, 'squizz_domande', '[{"anno":1992,"posizione":1,"domanda":"PROVA","giusta":"a","plausibile":"b","ignorante":"c","goliardica":"d","filone":"x","difficolta":1}]') = 1, 'carica';
  perform public.bozze_carica(true, 'squizz_domande', '[{"anno":1992,"posizione":1,"domanda":"PROVA bis","giusta":"a","plausibile":"b","ignorante":"c","goliardica":"d","filone":"x","difficolta":1}]');
  assert (select domanda = 'PROVA bis' from bozze_test.squizz_domande where anno = 1992), 'sostituisce';
  begin perform public.bozze_carica(false, 'squizz_domande', '[]'); assert false, 'scrive nel quiz vero'; exception when raise_exception then null; end;
  perform public.bozze_carica(false, 'anni_schede', '[{"anno":1990,"ordine":1,"titolo":"Finta"}]');
  assert public.bozze_carica(false, 'squizz_cartoni', '[{"anno":1990,"posizione":1,"cartone":"Finto","alternative":["a","b","c"],"file":"0000abcd.mp3","fonte":"x","verificato":false}]') = 1, 'sigle vere';
  assert (select count(*) from bozze.squizz_cartoni) = 1, 'sigle vere scritte';
  assert public.squizz_risposte('squizz_cartoni', '[{"anno":1990,"posizione":1,"alternative":["d","e","f"],"cartone":"Altro","file":"0000abce.mp3"}]') = 1, 'risposte';
  assert (select alternative = '{d,e,f}' and cartone = 'Altro' and file = '0000abce.mp3' from bozze.squizz_cartoni), 'risposte scritte';
  assert public.squizz_risposte('squizz_cartoni', '[{"anno":1990,"posizione":1,"elimina":true}]') = 1, 'riga tolta';
  assert not exists (select 1 from bozze.squizz_cartoni), 'riga tolta davvero';
  -- Film: si caricano come le sigle, e i doppioni tra tutte le categorie si trovano senza leggere i titoli.
  assert public.bozze_carica(false, 'squizz_colonne', '[{"anno":1990,"posizione":1,"film":"Uno","alternative":["Due","Tre","Quattro"],"file":"0000abcd.mp3"},{"anno":1990,"posizione":2,"film":"Cinque","alternative":["Sei","Sette","sei!"],"file":"0000abce.mp3"}]') = 2, 'colonne';
  assert public.bozze_carica(false, 'squizz_citazioni', '[{"anno":1990,"posizione":1,"battuta":"Finta","film":"Otto","alternative":["TRE ","Nove","Dieci"]},{"anno":1991,"posizione":1,"battuta":"Finta 2","film":"Undici","alternative":["Dodici","Tredici","Quattordici"]}]') = 2, 'citazioni';
  assert (select array_agg(tabella || anno || '/' || posizione order by tabella) = '{squizz_citazioni1990/1,squizz_colonne1990/2}' from public.squizz_doppioni()), 'doppioni';
  assert public.squizz_risposte('squizz_citazioni', '[{"anno":1990,"posizione":1,"battuta":"Altra","film":"Otto","alternative":["a1","a2","a3"]}]') = 1
    and public.squizz_risposte('squizz_colonne', '[{"anno":1990,"posizione":2,"elimina":true}]') = 1, 'film corretti';
  assert (select battuta = 'Altra' from bozze.squizz_citazioni where anno = 1990) and not exists (select 1 from public.squizz_doppioni()), 'niente più doppioni';
  delete from bozze.squizz_colonne; delete from bozze.squizz_citazioni;
  begin perform public.squizz_risposte('squizz_domande', '[]'); assert false, 'riscrive altro'; exception when raise_exception then null; end;
  assert (select count(*) from public.prova_materiale()) = 10, 'conteggi';
end $$;
set role authenticated;
do $$ begin
  begin perform 1 from materiale.missioni; assert false, 'materiale leggibile'; exception when insufficient_privilege then null; end;
  begin perform 1 from bozze_test.missioni; assert false, 'prova leggibile'; exception when insufficient_privilege then null; end;
  begin update public.serata set prova = true; assert false, 'prova modificabile a mano'; exception when insufficient_privilege then null; end;
  begin perform private.serata_svuota(); assert false, 'svuota chiamabile'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo PROVA OK
