-- Prova del motore dello Squizz con cinque giocatori finti. Ogni "assert" che non torna ferma tutto.
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(0, 5) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000000' || g)::uuid, 'P' || g, 'p' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 5) g;

create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000000' || g, false) $$;
create function pg_temp.ultimo() returns public.squizz_round language sql as $$ select * from public.squizz_round order by id desc limit 1 $$;
create function pg_temp.giusta() returns smallint language sql as $$ select giusta from private.squizz_soluzioni order by round_id desc limit 1 $$;
-- Il tempo passa spostando le scadenze.
create function pg_temp.scade() returns void language plpgsql as $$ begin
  update public.squizz_round set inizia_il = inizia_il - interval '1 hour', scade_il = scade_il - interval '1 hour' where stato = 'aperto';
  perform public.squizz_avanza(); end $$;
create function pg_temp.prossima() returns void language plpgsql as $$ begin
  update public.squizz_stato set prossimo_il = now() - interval '1 second' where prossimo_il is not null;
  perform public.squizz_avanza(); end $$;

do $$
declare r public.squizz_round; g smallint; n int; t jsonb;
begin
  perform pg_temp.sono(1);
  begin perform public.squizz_regia('avvia', '{"anno":1994,"quante":10,"tempo_s":15,"pausa_s":7}'); assert false, 'un ospite comanda';
  exception when raise_exception then null; end;

  perform pg_temp.sono(0);
  perform public.squizz_regia('avvia', '{"anno":1994,"quante":10,"tempo_s":15,"pausa_s":7}');
  assert (select modulo = 'squizz' and anno = 1994 from public.serata), 'serata non aggiornata';
  perform public.squizz_avanza(); perform public.squizz_avanza();
  assert (select count(*) from public.squizz_round) = 1, 'doppia apertura';
  r := pg_temp.ultimo(); g := pg_temp.giusta();
  assert r.posizione = 1 and r.opzioni[g] = 'Quella giusta' and r.giusta is null and r.soluzione is null, 'round 1';

  -- 1, 2, 3 giuste in ordine; 4 sbagliata; 5 non risponde.
  for i in 1..3 loop perform pg_temp.sono(i); perform public.squizz_rispondi(r.id, g); perform pg_sleep(0.005); end loop;
  perform pg_temp.sono(4); perform public.squizz_rispondi(r.id, (g % 4 + 1)::smallint);
  t := public.squizz_rispondi(r.id, g);
  assert (t ->> 'scelta')::int = g % 4 + 1, 'si può cambiare risposta';
  assert cardinality((pg_temp.ultimo()).risposto) = 4, 'conteggio risposte';
  perform pg_temp.scade(); r := pg_temp.ultimo();
  assert r.stato = 'chiuso' and r.giusta = g and r.soluzione = 'Quella giusta' and jsonb_array_length(r.esiti) = 4, 'chiusura';
  assert (select array_agg((e ->> 'punti')::int order by pos) from jsonb_array_elements(r.esiti) with ordinality x(e, pos)) = array[10, 9, 8, 0], 'punti domanda';
  assert (select array_agg(p.punti order by p.profilo_id) from public.punti p where gioco = 'squizz' and riferimento like 'anno:%') = array[10, 8, 6, 1], 'piazzamento';
  perform pg_temp.sono(5);
  assert public.squizz_rispondi(r.id, g) ? 'tardi', 'risposta fuori tempo accettata';
  perform public.squizz_avanza();
  assert (select count(*) from public.squizz_round) = 1, 'pausa non rispettata';

  -- Annullo dell'ultima domanda: punti via.
  perform pg_temp.sono(0); perform public.squizz_regia('annulla', '{"anno":1994,"posizione":1}');
  assert (select count(*) from public.punti where gioco = 'squizz') = 0 and (pg_temp.ultimo()).soluzione is null, 'annullo';

  -- Ripensamento: stessi punti di prima. Poi si annulla di nuovo.
  perform public.squizz_regia('ripristina', '{"anno":1994,"posizione":1}');
  assert (select array_agg(p.punti order by p.profilo_id) from public.punti p where gioco = 'squizz' and riferimento like 'anno:%') = array[10, 8, 6, 1]
    and (pg_temp.ultimo()).giusta = g, 'ripristino';
  perform public.squizz_regia('annulla', '{"anno":1994,"posizione":1}');

  -- Senza brani le posizioni 4 e 9 usano due riserve diverse; la 7 è un prezzo.
  for i in 2..7 loop
    perform pg_temp.prossima(); r := pg_temp.ultimo(); assert r.posizione = i, 'posizione ' || i;
    if i = 4 then assert r.usata = 26 and r.tipo = 'domanda', 'riserva'; end if;
    if i < 7 then perform pg_temp.scade(); end if;
  end loop;
  assert r.tipo = 'prezzo' and r.opzioni is null, 'prezzo';
  perform pg_temp.sono(1); perform public.squizz_rispondi(r.id, null, 1100);
  perform pg_temp.sono(2); perform public.squizz_rispondi(r.id, null, 1000);
  perform pg_temp.sono(3); perform public.squizz_rispondi(r.id, null, 5000);
  begin perform pg_temp.sono(4); perform public.squizz_rispondi(r.id, 1::smallint, null); assert false, 'prezzo senza valore';
  exception when raise_exception then null; end;
  perform pg_temp.scade();
  r := pg_temp.ultimo();
  assert (select array_agg((e ->> 'punti')::int order by e ->> 'p') from jsonb_array_elements(r.esiti) e) = array[9, 10, 2], 'punti prezzo';

  -- Errore scoperto dopo: si annulla il prezzo quando è già uscita un'altra domanda, e solo quello.
  perform pg_temp.prossima(); perform pg_temp.scade(); perform pg_temp.sono(0);
  select sum(punti) into n from public.punti;
  perform public.squizz_regia('annulla', '{"anno":1994,"posizione":7}');
  assert not exists (select 1 from public.punti) and (pg_temp.ultimo()).stato = 'chiuso'
    and (select annuncio = 'Domanda 7 del 1994: non vale' from public.serata), 'annullo di una vecchia';
  perform public.squizz_regia('ripristina', '{"anno":1994,"posizione":7}');
  assert (select sum(punti) from public.punti) = n, 'ripristino di una vecchia';

  -- Cambio modulo: pausa da solo, poi ripresa dalla domanda giusta.
  perform pg_temp.sono(0);
  update public.serata set modulo = 'classifica';
  assert not (select attivo from public.squizz_stato), 'pausa automatica';
  perform pg_temp.prossima(); assert (pg_temp.ultimo()).posizione = 8, 'avanza in pausa';
  update public.serata set modulo = 'squizz'; perform public.squizz_regia('riprendi');
  for i in 9..10 loop perform pg_temp.prossima(); perform pg_temp.scade(); end loop;
  assert (pg_temp.ultimo()).posizione = 10 and (select usata from public.squizz_round where posizione = 9) = 27, 'seconda riserva';
  perform pg_temp.prossima();
  assert (select not attivo and prossimo_il is null from public.squizz_stato), 'fine anno';

  -- Allungare un anno già finito: si riparte dall'undicesima, con i brani.
  insert into bozze.squizz_brani (anno, posizione, titolo, artista, alternative, file) values
    (1994, 14, 'T (versione X)', 'A', '{B - x,C - y,D - z}', '0000000a.mp3'), (1995, 4, 'Serie - T (sigla)', 'A', '{Sigla di x,Sigla di y,Sigla di z}', '0000000b.mp3');
  perform public.squizz_regia('brani', '{"pronti":true}');
  perform public.squizz_regia('tempi', '{"quante":15}'); perform public.squizz_regia('riprendi');
  for i in 11..14 loop perform pg_temp.prossima(); r := pg_temp.ultimo(); perform pg_temp.scade(); end loop;
  assert r.posizione = 14 and r.tipo = 'brano' and r.file = '0000000a.mp3' and (pg_temp.ultimo()).soluzione = 'A - T'
    and (pg_temp.ultimo()).opzioni @> '{A - T,B - x,C - y,D - z}', 'brano';

  perform public.squizz_regia('avvia', '{"anno":1995,"quante":4,"tempo_s":15,"pausa_s":7}');
  for i in 1..4 loop perform pg_temp.prossima(); perform pg_temp.scade(); end loop;
  assert (pg_temp.ultimo()).soluzione = 'Sigla di Serie', 'sigla';

  -- Avanti: chiude la domanda aperta prima del tempo, poi salta la pausa.
  perform public.squizz_regia('tempi', '{"quante":6}'); perform public.squizz_regia('riprendi'); perform public.squizz_avanza();
  update public.squizz_round set inizia_il = clock_timestamp() - interval '3 seconds' where stato = 'aperto';
  r := pg_temp.ultimo(); perform public.squizz_regia('piu_tempo');
  assert (pg_temp.ultimo()).scade_il = r.scade_il + interval '5 seconds', 'più tempo';
  perform public.squizz_regia('avanti'); r := pg_temp.ultimo();
  assert r.stato = 'aperto' and r.scade_il <= clock_timestamp(), 'avanti non chiude';
  perform pg_sleep(1.25); perform public.squizz_avanza(); assert (pg_temp.ultimo()).stato = 'chiuso', 'avanti chiusura';
  perform public.squizz_regia('avanti'); perform public.squizz_avanza();
  assert (pg_temp.ultimo()).posizione = 6, 'avanti non salta la pausa';
  perform pg_temp.scade();

  -- Altri brani: due richiesti, tre disponibili, poi la serie normale riparte da dov'era.
  insert into bozze.squizz_brani (anno, posizione, titolo, artista, alternative, file)
  select 1994, p, 'T' || p, 'A', '{B - x,C - y,D - z}', '000000' || p || '.mp3' from generate_series(31, 33) p;
  perform public.squizz_regia('altri_brani', '{"anno":1994,"quanti":2}');
  for i in 31..32 loop perform pg_temp.prossima(); r := pg_temp.ultimo(); assert r.posizione = i and r.tipo = 'brano', 'extra ' || i; perform pg_temp.scade(); end loop;
  perform pg_temp.prossima();
  assert (select not attivo and prossimo_il is null and extra is null from public.squizz_stato), 'fine degli extra';
  perform public.squizz_regia('altri_brani', '{"anno":1994,"quanti":5}');
  perform pg_temp.prossima(); perform pg_temp.scade(); perform pg_temp.prossima();
  assert (pg_temp.ultimo()).posizione = 33 and (select not attivo from public.squizz_stato), 'extra finiti';
  perform public.squizz_regia('tempi', '{"quante":15}'); perform public.squizz_regia('riprendi'); perform pg_temp.prossima();
  assert (pg_temp.ultimo()).posizione = 15, 'la serie normale riprende'; perform pg_temp.scade();
  perform public.squizz_regia('brani', '{"pronti":false}');
  begin perform public.squizz_regia('altri_brani', '{"anno":1994,"quanti":5}'); assert false, 'extra senza estratti';
  exception when raise_exception then null; end;

  -- Anno zero: niente punti.
  select count(*) into n from public.punti;
  perform public.squizz_regia('avvia', '{"anno":1989,"quante":25,"tempo_s":15,"pausa_s":7}'); perform public.squizz_avanza();
  r := pg_temp.ultimo(); perform public.squizz_rispondi(r.id, pg_temp.giusta()); perform pg_temp.scade();
  assert r.anno = 1989 and (select count(*) from public.punti) = n, 'il 1989 dà punti';

  -- Hanno risposto tutti: la domanda si chiude senza aspettare il tempo.
  perform pg_temp.prossima(); r := pg_temp.ultimo(); assert r.stato = 'aperto', 'domanda da chiudere';
  update public.squizz_round set inizia_il = clock_timestamp() - interval '3 seconds', scade_il = clock_timestamp() + interval '12 seconds' where id = r.id;
  -- Il quinto è iscritto ma non collegato: non conta.
  insert into public.presenze (profilo_id, visto_il) select p.id, case when p.nome = 'P5' then now() - interval '1 hour' else now() end from public.profili p where p.nome <> 'P4';
  insert into public.presenze (profilo_id, visto_il) select p.id, now() from public.profili p where p.nome = 'P4';
  for i in 0..3 loop perform pg_temp.sono(i); perform public.squizz_rispondi(r.id, 1::smallint); end loop;
  perform public.squizz_avanza();
  assert (pg_temp.ultimo()).stato = 'aperto' and (pg_temp.ultimo()).scade_il > clock_timestamp(), 'chiusa mentre ne manca uno';
  perform pg_temp.sono(4); perform public.squizz_rispondi(r.id, 1::smallint); perform public.squizz_avanza();
  assert (pg_temp.ultimo()).stato = 'chiuso' and jsonb_array_length((pg_temp.ultimo()).esiti) = 5, 'non si chiude quando hanno risposto tutti i collegati';
  delete from public.presenze;
  perform pg_temp.sono(0);

  perform public.squizz_regia('azzera', '{"anno":1994}');
  assert (select count(*) from public.squizz_round where anno = 1994) = 0 and (select count(*) from public.punti where gioco = 'squizz') = 0, 'azzera';
end $$;

-- Cosa vede un invitato con il ruolo vero dei client.
select pg_temp.sono(1);
set role authenticated;
do $$ begin
  assert (select count(*) from public.squizz_round) > 0, 'i membri non leggono i round';
  begin perform 1 from private.squizz_soluzioni; assert false, 'soluzioni leggibili'; exception when insufficient_privilege then null; end;
  begin perform 1 from private.squizz_risposte; assert false, 'risposte leggibili'; exception when insufficient_privilege then null; end;
  begin perform 1 from bozze.squizz_brani; assert false, 'bozze leggibili'; exception when insufficient_privilege then null; end;
  begin update public.squizz_round set risposto = '{}'; assert false, 'round modificabile'; exception when insufficient_privilege then null; end;
  begin perform private.squizz_apri(null); assert false, 'apri chiamabile'; exception when insufficient_privilege then null; end;
  perform public.squizz_avanza();
end $$;
select set_config('app.uid', '', false);
do $$ begin perform public.squizz_avanza(); assert false, 'avanza senza profilo'; exception when raise_exception then null; end $$;
reset role;
-- Per la prova degli schermi.
insert into bozze.squizz_brani (anno, posizione, titolo, artista, alternative, file)
select 1997, p, 'Titolo finto', 'Artista finto', '{Uno - a,Due - b,Tre - c}', '000001' || p || '.mp3' from generate_series(31, 40) p;
\echo SQUIZZ OK
