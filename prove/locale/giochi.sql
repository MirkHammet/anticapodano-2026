-- Prova di Ruota, asta, missioni e Squizz misto con dieci giocatori finti. Ogni "assert" che non torna ferma tutto.
insert into auth.users select ('00000000-0000-0000-0000-00000000001' || g)::uuid from generate_series(0, 9) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000001' || g)::uuid, 'G' || g, case when g = 0 then 'mirko' else 'g' || g end, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 9) g;
insert into public.gadget (id, nome, etichetta, serie)
select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4 from generate_series(1, 18) g;
insert into public.rota_penitenze (testo) select 'Penitenza finta numero ' || g from generate_series(1, 24) g;

create function pg_temp.id(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000001' || g)::uuid $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.id(g)::text, false) $$;
create function pg_temp.punti(g int, quale text) returns int language sql as $$ select coalesce(sum(punti), 0)::int from public.punti where profilo_id = pg_temp.id(g) and gioco = quale $$;
create function pg_temp.rifiuta(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when raise_exception then return true; end $$;

-- ---------------------------------------------------------------- Squizz: piazzamento e misto
do $$
declare n int; r public.squizz_round;
begin
  perform pg_temp.sono(0);
  perform public.squizz_regia('avvia', '{"anno":1991,"quante":3}');
  for i in 1..2 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s'; perform public.squizz_avanza();
    select * into r from public.squizz_round order by id desc limit 1;
    update public.squizz_round set inizia_il = now() - interval '1 s' where id = r.id;
    for g in 0..6 loop
      perform pg_temp.sono(g);
      -- 0 e 1 indovinano, 2-6 sbagliano.
      perform public.squizz_rispondi(r.id, case when g < 2 then (select giusta from private.squizz_soluzioni where round_id = r.id) else ((select giusta from private.squizz_soluzioni where round_id = r.id) % 4 + 1)::smallint end);
      perform pg_sleep(0.003);
    end loop;
    update public.squizz_round set scade_il = now() - interval '5 s' where id = r.id; perform public.squizz_avanza();
  end loop;
  assert (select array_agg(pg_temp.punti(g, 'squizz') order by g) from generate_series(0, 7) g) = array[12,8,1,1,1,1,1,0], 'piazzamento: ' || (select array_agg(pg_temp.punti(g, 'squizz') order by g) from generate_series(0, 7) g)::text;
  perform pg_temp.sono(0);
  perform public.squizz_regia('annulla', '{"anno":1991,"posizione":1}');
  perform public.squizz_regia('annulla', '{"anno":1991,"posizione":2}');
  assert pg_temp.punti(0, 'squizz') = 0, 'annullo di tutto l''anno';
  perform public.squizz_regia('ripristina', '{"anno":1991,"posizione":2}');
  assert (select bool_and(categoria is not null) from public.squizz_round where stato = 'chiuso'), 'categorie';
  assert pg_temp.punti(0, 'squizz') = 12, 'ripristino del piazzamento';
  assert private.rota_prossimo(1991) is not null, 'prossimo alla Ruota';

  perform public.squizz_regia('ferma'); perform public.squizz_regia('misto', '{"quanti":3}');
  select count(*) into n from public.squizz_round;
  for i in 1..5 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select count(*) from public.squizz_round) = n + 3 and (select not attivo from public.squizz_stato), 'misto: tre domande e basta';
  assert (select count(distinct (anno_vero, tipo, usata)) = 3 and bool_and(anno_vero between 1990 and 2000) from public.squizz_round where anno = 0), 'misto senza doppioni';
  assert (select anno from public.serata) = 1991, 'il misto non cambia l''anno';

  -- Promemoria della mezzanotte: mai a domanda aperta, e la domanda dopo aspetta che finisca. Chiesto due volte vale una.
  perform public.squizz_regia('misto', '{"quanti":2}');
  update public.squizz_stato set prossimo_il = now() - interval '1 s'; perform public.squizz_avanza();
  assert public.squizz_promemoria(8) is null, 'promemoria sopra una domanda';
  update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  assert public.squizz_promemoria(8) is not null, 'promemoria dopo l''esito'; assert public.squizz_promemoria(8) = (select promemoria_il from public.squizz_stato), 'promemoria chiesto due volte';
  assert (select prossimo_il = promemoria_il + interval '8 s' from public.squizz_stato), 'la domanda dopo aspetta';
  perform pg_temp.sono(1); assert pg_temp.rifiuta('select public.squizz_promemoria(8)'), 'promemoria da un ospite'; perform pg_temp.sono(0);
  perform public.squizz_regia('ferma'); update public.squizz_stato set attivo = false, prossimo_il = null, extra = null, promemoria_il = null;

  -- Videogiochi: in ordine, con un buco, senza punti. Scorta: oltre la 40, saltando le posizioni vuote.
  insert into bozze.squizz_videogiochi (posizione, gioco, alternative, file) select g, 'Gioco finto ' || g, '{x,y,z}', '0000010' || g || '.mp3' from unnest(array[1, 2, 5]) g;
  insert into bozze.squizz_brani (anno, posizione, titolo, artista, alternative, file) select 1991, g, 'T' || g, 'A', '{B - x,C - y,D - z}', '000002' || g || '.mp3' from unnest(array[33, 58]) g;
  assert pg_temp.rifiuta('select public.squizz_regia(''videogiochi'', ''{"quanti":5}'')'), 'videogiochi senza estratti';
  perform public.squizz_regia('brani', '{"pronti":true}');
  select sum(punti) into n from public.punti;
  assert (select restano from public.squizz_scorte() where anno = 0 and categoria = 'videogiochi') = 3 and (select restano from public.squizz_scorte() where anno = 1991 and categoria = 'hit') = 2, 'scorte';
  perform public.squizz_regia('videogiochi', '{"quanti":10}');
  for i in 1..5 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    select * into r from public.squizz_round order by id desc limit 1;
    if r.stato = 'aperto' then perform public.squizz_rispondi(r.id, (select giusta from private.squizz_soluzioni where round_id = r.id)); end if;
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select array_agg(usata order by posizione) = array[1, 2, 5]::smallint[] and bool_and(tipo = 'videogioco' and testo = 'Che videogioco è?') from public.squizz_round where anno = 1), 'videogiochi';
  assert (select sum(punti) from public.punti) = n and (select not attivo from public.squizz_stato), 'videogiochi senza punti';
  perform public.squizz_regia('altri_brani', '{"anno":1991,"quanti":5}');
  for i in 1..4 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select array_agg(posizione order by posizione) = array[33, 58]::smallint[] from public.squizz_round where anno = 1991 and posizione > 30), 'scorta con i buchi';
  assert not exists (select 1 from public.squizz_scorte() where anno = 1991 and categoria = 'hit'), 'scorta finita';

  -- Fuori serie: solo le categorie scelte, dall'anno scelto, prima le riserve. Valgono per l'anno; i videogiochi non danno punti.
  insert into bozze.squizz_videogiochi (anno, posizione, gioco, alternative, file) values (1991, 6, 'Gioco finto 6', '{x,y,z}', '00000106.mp3');
  insert into bozze.houston_prezzi (anno, posizione, oggetto, prezzo_lire, tolleranza_perc) select 1991, 20 + g, 'Cosa finta ' || g, 1000, 10 from generate_series(1, 2) g;
  assert pg_temp.rifiuta('select public.squizz_regia(''scelte'', ''{"anno":1991,"quanti":5,"categorie":["cartoni"]}'')')
    and pg_temp.rifiuta('select public.squizz_regia(''scelte'', ''{"anno":1991,"quanti":5,"categorie":["hit"]}'')'), 'categoria vuota';
  perform public.squizz_regia('scelte', '{"anno":1991,"quanti":2,"categorie":["cultura"]}');
  for i in 1..3 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select count(*) = 2 and bool_and(tipo = 'domanda' and usata > 25 and posizione in (61, 62)) from public.squizz_round where anno = 1991 and posizione > 60), 'solo cultura';
  assert (select categorie is null and extra is null and not attivo from public.squizz_stato), 'fuori serie finito';
  perform public.squizz_regia('scelte', '{"anno":1991,"quanti":9,"categorie":["prezzi","videogiochi","cartoni"]}');
  for i in 1..9 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    select * into r from public.squizz_round order by id desc limit 1;
    if r.stato = 'aperto' and r.tipo = 'videogioco' then perform public.squizz_rispondi(r.id, (select giusta from private.squizz_soluzioni where round_id = r.id)); end if;
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select bool_and(tipo in ('prezzo', 'videogioco')) and count(*) filter (where tipo = 'videogioco') = 1 and array_agg(usata) filter (where tipo = 'prezzo') @> '{21,22}' from public.squizz_round where anno = 1991 and posizione > 62), 'prezzi e videogiochi';
  assert (select (esiti -> 0 ->> 'punti')::int = 0 and (esiti -> 0 ->> 'ok')::boolean from public.squizz_round where anno = 1991 and tipo = 'videogioco'), 'videogioco senza punti';
  -- Sigle dei cartoni: dalla più famosa, con i punti dell'anno; una sigla già sentita non torna in un altro anno.
  insert into bozze.squizz_cartoni (anno, posizione, cartone, alternative, file) values
    (1991, 1, 'Cartone finto 1', '{x,y,z}', '00000301.mp3'), (1991, 2, 'Cartone finto 2', '{x,y,z}', '00000302.mp3'),
    (1994, 1, 'Cartone finto 1', '{x,y,z}', '00000301.mp3'), (1989, 1, 'Cartone finto 3', '{x,y,z}', '00000303.mp3');
  perform public.squizz_regia('scelte', '{"anno":1991,"quanti":2,"categorie":["cartoni"]}');
  for i in 1..3 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    select * into r from public.squizz_round order by id desc limit 1;
    if r.stato = 'aperto' then
      assert r.opzioni @> array['Cartone finto ' || r.usata, 'x', 'y', 'z'] and r.file = '0000030' || r.usata || '.mp3' and r.testo = 'Di che cartone è questa musica?', 'sigla';
      perform public.squizz_rispondi(r.id, (select giusta from private.squizz_soluzioni where round_id = r.id));
    end if;
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select array_agg(usata order by id) = '{1,2}' and bool_and(categoria = 'cartoni' and (esiti -> 0 ->> 'punti')::int > 0) from public.squizz_round where tipo = 'cartone'), 'due sigle con i punti';
  assert not exists (select 1 from public.squizz_scorte() where anno = 1994 and categoria = 'cartoni') and (select restano from public.squizz_scorte() where anno = 0 and categoria = 'cartoni') = 1, 'sigla già sentita, 1989 pescabile';
  -- Film: colonne sonore dalla cartella degli estratti, citazioni anche senza. Dalla più famosa, con i punti; estratti e battute già usciti non tornano.
  insert into bozze.squizz_colonne (anno, posizione, film, alternative, file) values
    (1991, 1, 'Film finto 1', '{fa,fb,fc}', '00000401.mp3'), (1991, 2, 'Film finto 2', '{fd,fe,ff}', '00000402.mp3'),
    (1994, 1, 'Film finto 1', '{fa,fb,fc}', '00000401.mp3'), (1989, 1, 'Film finto 3', '{fg,fh,fi}', '00000403.mp3');
  insert into bozze.squizz_citazioni (anno, posizione, battuta, film, alternative) values
    (1991, 1, 'Battuta finta 1', 'Citato 1', '{ca,cb,cc}'), (1991, 2, 'Battuta finta 2', 'Citato 2', '{cd,ce,cf}'), (1996, 1, 'Battuta finta 1', 'Citato 1', '{ca,cb,cc}');
  perform public.squizz_regia('brani', '{"pronti":false}');
  assert pg_temp.rifiuta('select public.squizz_regia(''scelte'', ''{"anno":1991,"quanti":5,"categorie":["colonne"]}'')'), 'colonne senza estratti';
  perform public.squizz_regia('scelte', '{"anno":1991,"quanti":2,"categorie":["citazioni"]}');
  for i in 1..5 loop
    -- A metà la TV trova la cartella e si passa alle colonne sonore.
    if i = 3 then perform public.squizz_regia('brani', '{"pronti":true}'); perform public.squizz_regia('scelte', '{"anno":1991,"quanti":2,"categorie":["colonne"]}'); end if;
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    select * into r from public.squizz_round order by id desc limit 1;
    if r.stato = 'aperto' then
      if r.tipo = 'citazione' then assert r.testo = 'Battuta finta ' || r.usata and r.file is null and r.opzioni @> array['Citato ' || r.usata], 'citazione';
      else assert r.testo = 'Di che film è questa musica?' and r.file = '0000040' || r.usata || '.mp3' and r.opzioni @> array['Film finto ' || r.usata], 'colonna'; end if;
      perform public.squizz_rispondi(r.id, (select giusta from private.squizz_soluzioni where round_id = r.id));
    end if;
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select array_agg(tipo || usata order by id) = '{citazione1,citazione2,colonna1,colonna2}' and bool_and(categoria = 'schermo' and (esiti -> 0 ->> 'punti')::int > 0) from public.squizz_round where tipo in ('colonna', 'citazione')), 'film con i punti';
  assert not exists (select 1 from public.squizz_scorte() where anno = 1994 and categoria = 'colonne') and not exists (select 1 from public.squizz_scorte() where anno = 1996 and categoria = 'citazioni')
    and (select restano from public.squizz_scorte() where anno = 0 and categoria = 'colonne') = 1, 'film già usciti';
  -- Da tutti gli anni: mai domande di serie di un anno ancora da giocare.
  assert (select restano from public.squizz_scorte() where anno = 0 and categoria = 'cultura') < (select sum(restano) from public.squizz_scorte() where anno > 1 and categoria = 'cultura'), 'anni da giocare protetti';
  perform public.squizz_regia('scelte', '{"quanti":3,"categorie":["cultura"]}');
  for i in 1..4 loop
    update public.squizz_stato set prossimo_il = now() - interval '1 s' where prossimo_il is not null; perform public.squizz_avanza();
    update public.squizz_round set scade_il = now() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  end loop;
  assert (select count(*) = 3 and bool_and(tipo = 'domanda' and (usata > 25 or anno_vero < (select max(anno) from public.squizz_round))) from (select * from public.squizz_round where anno = 0 order by id desc limit 3) x), 'cultura da tutti gli anni';
  -- Come prima di queste prove: il resto del file parte da qui.
  delete from public.squizz_round where anno = 1991 and posizione > 60; delete from bozze.houston_prezzi where oggetto like 'Cosa finta %';
end $$;

-- ---------------------------------------------------------------- Ruota del Bucio de culo
create function pg_temp.fermo() returns void language sql as $$ update public.rota_giri set fermo_il = fermo_il - interval '1 minute' $$;
do $$
declare g public.rota_giri; u uuid; n int; k int; visti text[] := '{}';
begin
  perform pg_temp.sono(3);
  assert pg_temp.rifiuta(format('select public.rota_gira(%L)', gen_random_uuid())), 'gira senza turno';
  assert (select count(*) = 24 and sum(valore) = 0 and count(*) filter (where valore = 3) = 1 and count(*) filter (where valore = -3) = 1 from public.rota_spicchi), 'spicchi in pari';
  -- Dieci turni: si gira finché esce una pallina.
  for i in 0..9 loop
    perform pg_temp.sono(0);
    perform public.rota_regia('turno', jsonb_build_object('anno', 1991, 'profilo_id', pg_temp.id(i)));
    perform pg_temp.sono((i + 1) % 10);
    assert pg_temp.rifiuta(format('select public.rota_gira(%L)', gen_random_uuid())), 'gira chi non è di turno';
    perform pg_temp.sono(i);
    for k in 1..200 loop
      exit when not exists (select 1 from public.rota_turni where aperto);
      u := gen_random_uuid(); perform public.rota_gira(u); perform public.rota_gira(u);
      select * into g from public.rota_giri order by id desc limit 1;
      assert g.numero = k, 'leva doppia';
      if g.esito <> 'gadget' then assert pg_temp.rifiuta('select public.rota_lascia()') and pg_temp.rifiuta(format('select public.rota_gira(%L)', gen_random_uuid())), 'gira o lascia mentre gira'; end if;
      assert g.esito <> 'punti' or (select punti from public.punti where riferimento = 'giro:' || g.id) = g.valore, 'punti della ruota';
      perform pg_temp.fermo();
      visti := visti || g.esito;
    end loop;
    assert (select count(*) from public.palline where profilo_id = pg_temp.id(i) and gioco = 'rota' and aperta_il is null and serie is not null and consegnata_il is null) = 1, 'pallina del turno';
  end loop;
  assert (select min(lire) >= 0 from public.portafogli), 'portafoglio sotto zero';
  assert (select count(*) from public.palline where gioco = 'rota') = 10, 'dieci palline';
  raise notice 'esiti: %', visti;

  -- Annullo: il gadget torna e il turno si riapre.
  perform pg_temp.sono(0);
  select * into g from public.rota_giri order by id desc limit 1;
  perform public.rota_regia('annulla', jsonb_build_object('giro', g.id));
  assert (select count(*) from public.palline where gioco = 'rota') = 9 and exists (select 1 from public.rota_turni where aperto), 'annullo';
  -- Si può lasciare senza aver mai girato, e chi è al massimo dei premi non gira più.
  perform pg_temp.sono(9); perform public.rota_lascia();
  assert (select not aperto and lasciato from public.rota_turni order by id desc limit 1), 'lascia';
  -- Chi è già al massimo gira lo stesso, anche se lo sono tutti: al posto del gacha esce "niente" e il turno va avanti.
  perform pg_temp.sono(0); update public.rota_stato set max_premi = 0;
  insert into public.squizz_round (anno, posizione, usata, tipo, stato, testo, inizia_il, scade_il, esiti) values
    (1993, 1, 1, 'domanda', 'chiuso', 'x', now(), now(), jsonb_build_array(jsonb_build_object('p', pg_temp.id(2), 'ok', true, 'punti', 10, 'ms', 900), jsonb_build_object('p', pg_temp.id(3), 'ok', false, 'punti', 0, 'ms', 900)));
  perform public.rota_regia('turno', '{"anno":1993}');
  assert (select aperto and profilo_id = pg_temp.id(3) from public.rota_turni order by id desc limit 1), 'tutti al massimo, gira lo stesso l''ultimo';
  select count(*) into n from public.palline;
  perform pg_temp.sono(3); visti := '{}';
  for k in 1..200 loop
    perform public.rota_gira(gen_random_uuid()); perform pg_temp.fermo();
    select * into g from public.rota_giri order by id desc limit 1; visti := visti || g.esito;
    exit when g.esito = 'niente';
  end loop;
  assert 'niente' = any (visti) and not 'gadget' = any (visti) and (select count(*) from public.palline) = n, 'al massimo: niente al posto del gacha';
  assert (select tipo = 'gadget' from public.rota_spicchi where id = g.spicchio) and (select aperto from public.rota_turni order by id desc limit 1), 'il turno resta aperto';
  -- Se qualcuno può ancora vincere, passa davanti a chi è al massimo.
  perform pg_temp.sono(0); update public.rota_stato set max_premi = 1;
  delete from public.rota_giri where profilo_id = pg_temp.id(2) and esito = 'gadget';
  assert private.rota_prossimo(1993) = pg_temp.id(2), 'prima chi può vincere';
  delete from public.squizz_round where anno = 1993; delete from public.punti where gioco = 'squizz'; update public.rota_stato set max_premi = 3;

  -- Libera: si vincono i gacha fino al massimo a testa, e si gira anche più volte di fila.
  perform public.rota_regia('libera', '{"attiva":true}');
  select count(*) into n from public.palline; k := (select count(*) from public.rota_giri where profilo_id = pg_temp.id(4) and esito = 'gadget');
  perform pg_temp.sono(4); visti := '{}';
  for i in 1..400 loop
    perform public.rota_gira(gen_random_uuid());
    assert pg_temp.rifiuta(format('select public.rota_gira(%L)', gen_random_uuid())), 'gira mentre gira';
    perform pg_temp.fermo();
    select * into g from public.rota_giri order by id desc limit 1; visti := visti || g.esito;
    exit when g.esito = 'niente';
  end loop;
  assert cardinality(array_positions(visti, 'gadget')) = 3 - k and g.esito = 'niente' and (select count(*) from public.palline) = n + 3 - k, 'libera: tre gacha in tutto, poi niente';
  perform pg_temp.sono(0); perform public.rota_regia('libera', '{"attiva":false}');
end $$;

-- ---------------------------------------------------------------- asta
do $$ begin assert (select lire_per_punto = 1000 from public.asta_stato) and (select punti_riuscita = 5 from public.missioni_stato), 'valori del 29/12'; end $$;
do $$
declare l public.asta_lotti; j jsonb; soldi int;
begin
  update public.asta_stato set lire_per_punto = 0; delete from public.lire;
  perform pg_temp.sono(0); perform public.asta_regia('apri');
  select * into l from public.asta_lotti order by id desc limit 1;
  assert (select modulo from public.serata) = 'asta' and l.scade_il > now() + interval '20 s', 'apertura';
  perform pg_temp.sono(1);
  assert public.asta_offri(l.id, 5000) ? 'no', 'sotto la base';
  assert public.asta_offri(l.id, 10000) ? 'ok' and public.asta_offri(l.id, 10000) ? 'ok', 'offerta rimandata';
  assert public.asta_offri(l.id, 20000) ? 'no', 'rilancio su sé stesso';
  perform pg_temp.sono(2);
  assert public.asta_offri(l.id, 10500) ? 'no' and public.asta_offri(l.id, 100001) ? 'no' and public.asta_offri(l.id, 37000) ? 'ok', 'cifra libera';
  select * into l from public.asta_lotti order by id desc limit 1;
  assert l.migliore = pg_temp.id(2) and jsonb_array_length(l.offerte) = 2 and l.scade_il between clock_timestamp() + interval '9 s' and clock_timestamp() + interval '11 s', 'tempo del rilancio';
  perform pg_temp.sono(0); perform public.asta_regia('togli_offerta');
  select * into l from public.asta_lotti order by id desc limit 1;
  assert l.migliore = pg_temp.id(1) and l.offerta = 10000 and jsonb_array_length(l.offerte) = 1, 'via l''ultima puntata';
  update public.serata set modulo = 'attesa'; assert (select stato from public.asta_lotti where id = l.id) = 'sospeso', 'pausa';
  perform public.asta_regia('riprendi'); perform public.asta_avanza();
  assert (select stato from public.asta_lotti where id = l.id) = 'aperto', 'chiusa in anticipo';
  -- Tempo scaduto da un attimo e la regia cambia schermata: la vendita vale lo stesso.
  update public.asta_lotti set scade_il = clock_timestamp() - interval '0.1 s' where id = l.id; update public.serata set modulo = 'attesa';
  assert (select stato from public.asta_lotti where id = l.id) = 'venduto' and (select profilo_id = pg_temp.id(1) and gadget_id = l.gadget_id and oro = l.oro from public.palline where riferimento = 'lotto:' || l.id), 'venduto';
  select lire into soldi from public.portafogli where profilo_id = pg_temp.id(1); assert soldi = 90000, 'portafoglio';
  -- Un lotto a testa (di base spento), e un lotto senza offerte che torna in palio.
  assert (select not un_lotto_a_testa from public.asta_stato), 'niente limite di base';
  perform public.asta_regia('imposta', '{"un_lotto_a_testa":true}'); perform public.asta_regia('apri'); select * into l from public.asta_lotti order by id desc limit 1;
  perform pg_temp.sono(1); assert public.asta_offri(l.id, 10000) ->> 'no' = 'Hai già vinto un lotto', 'un lotto a testa';
  update public.asta_lotti set scade_il = now() - interval '2 s' where id = l.id; perform public.asta_avanza();
  assert (select stato from public.asta_lotti where id = l.id) = 'invenduto', 'invenduto';
  assert public.asta_offri(l.id, 10000) ? 'no', 'offerta fuori tempo';
  perform pg_temp.sono(0);
  perform public.asta_regia('annulla_vendita', jsonb_build_object('lotto', (select min(id) from public.asta_lotti)));
  assert not exists (select 1 from public.palline where gioco = 'asta') and (select not ha_vinto and p.lire = 100000 from public.portafogli p where profilo_id = pg_temp.id(1)), 'annullo della vendita';
end $$;

-- ---------------------------------------------------------------- missioni
do $$
declare m public.missioni; a public.missioni_accuse; c public.missioni_contestazioni; altro bigint;
begin
  perform pg_temp.sono(1);
  assert pg_temp.rifiuta('select public.missioni_regia(''imposta'', ''{"attive":true}'')'), 'un ospite comanda';
  perform pg_temp.sono(0); perform public.missioni_regia('imposta', '{"attive":true}');
  assert (select count(*) from public.missioni where profilo_id >= pg_temp.id(0)) = 10, 'una a testa';
  assert (select bool_and((b.vista_da_mirko) = (x.profilo_id = pg_temp.id(0))) from public.missioni x join bozze.missioni b on b.id = x.origine), 'quelle già lette solo a chi le ha lette';
  assert (select bool_and(difficolta = 1) from public.missioni), 'prima le facili';

  -- Fatta, smentita, poi confermata: punti subito, svelata, e ne arriva un'altra tosta.
  perform pg_temp.sono(1); perform public.missioni_azione('fatta', jsonb_build_object('chi', pg_temp.id(2)));
  select * into m from public.missioni where profilo_id = pg_temp.id(1);
  perform pg_temp.sono(3); perform public.missioni_azione('conferma', jsonb_build_object('missione', m.id, 'vero', true));
  assert (select stato from public.missioni where id = m.id) = 'da_confermare', 'conferma chi non è testimone';
  perform pg_temp.sono(2); perform public.missioni_azione('conferma', jsonb_build_object('missione', m.id, 'vero', false));
  assert (select stato from public.missioni where id = m.id) = 'in_corso', 'smentita';
  perform pg_temp.sono(1); perform public.missioni_azione('fatta', jsonb_build_object('chi', pg_temp.id(2)));
  perform pg_temp.sono(2); perform public.missioni_azione('conferma', jsonb_build_object('missione', m.id, 'vero', true));
  assert pg_temp.punti(1, 'missioni') = 5 and (select svelata_il is not null from public.missioni where id = m.id), 'conferma';
  assert (select difficolta = 2 from public.missioni where profilo_id = pg_temp.id(1) and stato = 'in_corso'), 'la seconda è tosta';

  -- Contestazione al voto: 3 contesta, vince chi dice che non vale.
  perform pg_temp.sono(3); perform public.missioni_azione('contesta', jsonb_build_object('missione', m.id, 'frase', 'Ma quando mai'));
  select * into c from public.missioni_contestazioni order by id desc limit 1;
  perform pg_temp.sono(0); perform public.missioni_regia('al_voto', jsonb_build_object('contestazione', c.id));
  for g in 4..6 loop perform pg_temp.sono(g); perform public.missioni_azione('vota', jsonb_build_object('contestazione', c.id, 'vale', g = 4)); end loop;
  perform pg_temp.sono(1); perform public.missioni_azione('vota', jsonb_build_object('contestazione', c.id, 'vale', true));
  assert (select (select count(*) from jsonb_object_keys(voti)) = 3 from public.missioni_contestazioni where id = c.id), 'vota chi è coinvolto';
  update public.missioni_contestazioni set voto_scade_il = now() where id = c.id; perform public.missioni_azione('avanza');
  assert pg_temp.punti(1, 'missioni') = 0, 'missione non valida';
  perform pg_temp.sono(0); perform public.missioni_regia('annulla', jsonb_build_object('decisione', (select max(id) from public.missioni_decisioni)));
  assert pg_temp.punti(1, 'missioni') = 5 and (select stato from public.missioni_contestazioni where id = c.id) = 'aperta', 'annullo della decisione';
  perform public.missioni_regia('giudica', jsonb_build_object('contestazione', c.id, 'vale', true));
  assert pg_temp.punti(1, 'missioni') = 5, 'vale';

  -- Accuse: giusta +2 e missione bruciata; due infondate -1 e -2, poi basta.
  assert (select sgamate from public.missioni_stato) = 2, 'due sgamate';
  update public.missioni_stato set sgamate = 3;
  perform pg_temp.sono(4); perform public.missioni_azione('accusa', jsonb_build_object('chi', pg_temp.id(5), 'frase', 'Vuole il sale'));
  select * into a from public.missioni_accuse order by id desc limit 1;
  perform pg_temp.sono(5); perform public.missioni_azione('rispondi', jsonb_build_object('accusa', a.id, 'vero', true));
  assert pg_temp.punti(4, 'missioni') = 2 and (select stato from public.missioni where id = a.missione_id) = 'bruciata', 'sgamato';
  for g in 6..7 loop
    perform pg_temp.sono(4); perform public.missioni_azione('accusa', jsonb_build_object('chi', pg_temp.id(g), 'frase', 'Boh'));
    select * into a from public.missioni_accuse order by id desc limit 1;
    perform pg_temp.sono(g); perform public.missioni_azione('rispondi', jsonb_build_object('accusa', a.id, 'vero', false));
  end loop;
  assert pg_temp.punti(4, 'missioni') = -1, 'penalità';
  -- Tre tentativi concessi solo per questa prova: di base sono due, giusti compresi.
  perform pg_temp.sono(4);
  assert pg_temp.rifiuta(format('select public.missioni_azione(''accusa'', %L)', jsonb_build_object('chi', pg_temp.id(8), 'frase', 'x'))), 'oltre il limite';
  -- 7 aveva mentito: la rettifica gliela brucia e rifà i conti (l'altra resta il primo errore).
  perform pg_temp.sono(0); perform public.missioni_regia('rettifica', jsonb_build_object('accusa', a.id, 'giusta', true));
  assert pg_temp.punti(4, 'missioni') = 3 and (select stato from public.missioni where id = a.missione_id) = 'bruciata', 'rettifica';
  perform public.missioni_regia('annulla', jsonb_build_object('decisione', (select max(id) from public.missioni_decisioni)));
  assert pg_temp.punti(4, 'missioni') = -1 and (select stato = 'in_corso' and svelata_il is null from public.missioni where id = a.missione_id), 'annullo della rettifica';

  -- Primo cambio gratis, poi 10.000 e 20.000; la stessa richiesta due volte si paga una volta.
  perform pg_temp.sono(8);
  for i in 1..3 loop
    select id into altro from public.missioni where profilo_id = pg_temp.id(8) and stato = 'in_corso';
    perform public.missioni_azione('cambia', jsonb_build_object('missione', altro)); perform public.missioni_azione('cambia', jsonb_build_object('missione', altro));
    assert (select coalesce(sum(lire), 0) from public.lire where profilo_id = pg_temp.id(8) and riferimento like 'cambio:%') = (array[0, -10000, -30000])[i], 'costo dei cambi ' || i;
  end loop;
  perform pg_temp.sono(0); perform public.missioni_regia('nuova', jsonb_build_object('chi', pg_temp.id(8)));
  assert (select count(*) filter (where stato = 'in_corso') = 1 and count(*) = 5 and count(*) filter (where cambio) = 3 from public.missioni where profilo_id = pg_temp.id(8)), 'missione gratis';
  perform public.missioni_regia('rimborsa', jsonb_build_object('spesa', (select max(id) from public.lire where profilo_id = pg_temp.id(8))));
  assert (select sum(lire) from public.lire where profilo_id = pg_temp.id(8) and riferimento like 'cambio:%') = -10000, 'rimborso';

  -- Extra: solo dopo le due a testa, a 20.000 e poi 40.000, senza toccare le lire impegnate all'asta.
  perform pg_temp.sono(9); perform public.missioni_azione('compra');
  assert not exists (select 1 from public.lire where profilo_id = pg_temp.id(9) and riferimento like 'missione:%'), 'comprata con una in corso';
  for i in 1..2 loop
    update public.missioni set stato = 'fallita', chiusa_il = now() where profilo_id = pg_temp.id(9) and stato = 'in_corso'; perform public.missioni_azione('avanza');
  end loop;
  assert not exists (select 1 from public.missioni where profilo_id = pg_temp.id(9) and stato = 'in_corso'), 'terza gratis';
  delete from public.asta_lotti where stato in ('aperto', 'sospeso');
  insert into public.asta_lotti (gadget_id, offerta, migliore, scade_il) values (11, (select lire - 15000 from public.portafogli where profilo_id = pg_temp.id(9)), pg_temp.id(9), now() + interval '1 h') returning id into altro;
  assert pg_temp.rifiuta('select public.missioni_azione(''compra'')'), 'spende le lire impegnate';
  delete from public.asta_lotti where id = altro;
  for i in 1..2 loop
    perform public.missioni_azione('compra');
    assert (select sum(lire) from public.lire where profilo_id = pg_temp.id(9) and riferimento like 'missione:%') = (array[-20000, -60000])[i], 'costo delle extra';
    assert (select difficolta from public.missioni where profilo_id = pg_temp.id(9) and stato = 'in_corso') = 2, 'le extra sono toste';
    update public.missioni set stato = 'fallita', chiusa_il = now() where profilo_id = pg_temp.id(9) and stato = 'in_corso' and i = 1;
  end loop;
  perform pg_temp.sono(0); perform public.missioni_regia('recap');
  assert (select modulo from public.serata) = 'missioni' and (select attive from public.missioni_stato) and exists (select 1 from public.missioni where stato = 'in_corso'), 'recap';
  perform public.missioni_regia('riapri', jsonb_build_object('missione', m.id));
  assert (select count(*) from public.missioni where profilo_id = pg_temp.id(1) and stato = 'in_corso') = 1 and pg_temp.punti(1, 'missioni') = 0, 'riaperta';
end $$;

-- ---------------------------------------------------------------- palline, album e scambi
do $$
declare p public.palline; q public.palline; s public.scambi; n int; visti int[];
begin
  delete from public.palline; delete from public.asta_lotti;
  perform pg_temp.sono(1);
  assert pg_temp.rifiuta('select public.gacha_regia(''azzera'')'), 'regia chiusa agli ospiti';
  -- Fine anno: una a chi vince, una al migliore nei prezzi, e il secondo giro non ne aggiunge.
  perform pg_temp.sono(0);
  insert into public.squizz_round (anno, posizione, usata, tipo, stato, testo, inizia_il, scade_il, esiti) values
    (1992, 1, 1, 'domanda', 'chiuso', 'x', now(), now(), jsonb_build_array(jsonb_build_object('p', pg_temp.id(2), 'ok', true, 'punti', 10, 'ms', 900), jsonb_build_object('p', pg_temp.id(3), 'ok', false, 'punti', 0, 'ms', 900))),
    (1992, 2, 2, 'prezzo', 'chiuso', 'x', now(), now(), jsonb_build_array(jsonb_build_object('p', pg_temp.id(2), 'ok', true, 'punti', 4, 'ms', 900), jsonb_build_object('p', pg_temp.id(3), 'ok', true, 'punti', 8, 'ms', 900)));
  perform public.gacha_regia('automatico', '{"gioco":"houston","attivo":false}');
  perform private.palline_anno(1992, true);
  assert (select array_agg(gioco) from public.palline) = array['squizz'], 'automatici spenti';
  perform public.gacha_regia('anno', '{"anno":1992}'); perform public.gacha_regia('anno', '{"anno":1992}');
  assert (select count(*) = 2 and bool_and(profilo_id = pg_temp.id(case gioco when 'squizz' then 2 else 3 end)) from public.palline), 'palline dell''anno';
  -- In coda finché la regia non consegna: non si apre, e se il vincitore cambia passa a quello giusto. Dopo, resta dov'è.
  assert (select bool_and(consegnata_il is null) from public.palline), 'premi in coda';
  select * into p from public.palline where gioco = 'squizz';
  perform pg_temp.sono(2); assert pg_temp.rifiuta(format('select public.pallina_apri(%s)', p.id)), 'aperta prima della consegna'; perform pg_temp.sono(0);
  update public.squizz_round set stato = 'annullato' where anno = 1992 and posizione = 1; perform private.palline_anno(1992, null);
  assert (select profilo_id = pg_temp.id(3) from public.palline where id = p.id), 'il premio segue il vincitore';
  -- Il primo dell'anno è anche il migliore nei prezzi: quel gacha va al secondo nei prezzi.
  assert (select profilo_id = pg_temp.id(2) from public.palline where gioco = 'houston'), 'prezzi al secondo';
  perform public.gacha_regia('consegna', jsonb_build_object('ids', jsonb_build_array(p.id)));
  update public.squizz_round set stato = 'chiuso' where anno = 1992 and posizione = 1; perform private.palline_anno(1992, null);
  assert (select profilo_id = pg_temp.id(3) and consegnata_il is not null from public.palline where id = p.id)
    and (select count(*) from public.palline where consegnata_il is null) = 1, 'consegnato';
  perform pg_temp.sono(3); perform public.pallina_apri(p.id); perform pg_temp.sono(0);
  -- La prima missione riuscita ne dà una; annullata, sparisce.
  insert into public.missioni (profilo_id, origine, difficolta, titolo, testo, riuscita) values (pg_temp.id(5), 90, 1, 'x', 'x', 'x');
  update public.missioni set stato = 'riuscita' where profilo_id = pg_temp.id(5);
  assert (select count(*) from public.palline where gioco = 'missioni') = 1, 'pallina della missione';
  update public.missioni set valida = false where profilo_id = pg_temp.id(5);
  assert (select count(*) from public.palline where gioco = 'missioni') = 0, 'missione non valida';
  delete from public.missioni where profilo_id = pg_temp.id(5);

  -- Pezzi dell'Antinatale: si collegano da soli all'iscrizione o dalla regia, non toccano l'urna, si scambiano, sopravvivono all'azzeramento.
  delete from public.palline;
  select count(*) into n from private.urna;
  insert into public.antinatale_gacha (gadget_id, di) values (4, 'reduce'), (13, 'altro'), (10, 'altro');
  insert into auth.users values ('00000000-0000-0000-0000-000000000099');
  insert into public.profili (id, nome, slug) values ('00000000-0000-0000-0000-000000000099', 'Reduce', 'reduce');
  assert (select gadget_id = 4 and profilo_id = '00000000-0000-0000-0000-000000000099' from public.palline), 'collegato all''iscrizione';
  perform public.gacha_regia('antinatale', jsonb_build_object('di', 'altro', 'a', pg_temp.id(5))); perform public.gacha_regia('antinatale', jsonb_build_object('di', 'altro', 'a', pg_temp.id(4)));
  assert (select count(*) = 2 from public.palline where profilo_id = pg_temp.id(4)) and (select count(*) from private.urna) = n, 'collegati dalla regia, urna intatta';
  perform pg_temp.sono(4);
  perform public.scambio('proponi', jsonb_build_object('mia', (select id from public.palline where gadget_id = 13), 'sua', (select id from public.palline where gadget_id = 4)));
  perform set_config('app.uid', '00000000-0000-0000-0000-000000000099', false); perform public.scambio('accetta', jsonb_build_object('scambio', (select max(id) from public.scambi)));
  assert (select profilo_id from public.palline where gadget_id = 4) = pg_temp.id(4), 'scambio di un pezzo vecchio';
  perform pg_temp.sono(0); perform public.gacha_regia('togli', jsonb_build_object('pallina', (select id from public.palline where gadget_id = 4))); perform public.gacha_regia('azzera');
  assert (select count(*) = 3 and bool_and(case gadget_id when 4 then profilo_id <> pg_temp.id(4) else profilo_id = pg_temp.id(4) end) from public.palline), 'azzera li riporta a casa';
  delete from auth.users where id = '00000000-0000-0000-0000-000000000099'; delete from public.palline; delete from public.antinatale_gacha;

  perform public.gacha_regia('immagini', '{"4":"data:image/webp;base64,AAAA","4f":"data:image/webp;base64,BBBB","12":"data:image/webp;base64,CCCC"}');
  assert (select immagine like '%BBBB' from public.gadget_immagini where gadget_id = 4 and oro) and (select count(*) from public.gadget_immagini) = 3, 'immagini';
  delete from public.gadget_immagini;
  perform public.gacha_modello(4::smallint, '#aabbcc', 'AAAA'); perform public.gacha_modello(4::smallint, '#aabbcc', 'BBBB');
  assert (select modello = 'BBBB' and (select count(*) from public.gadget_modelli) = 1 from public.gadget_modelli), 'modelli 3D';
  perform pg_temp.sono(1);
  begin perform public.gacha_modello(4::smallint, '#aabbcc', 'CCCC'); raise exception 'NO';
  exception when others then assert sqlerrm = 'Solo per la regia', 'i modelli li carica solo la regia'; end;
  perform pg_temp.sono(0); delete from public.gadget_modelli;

  -- Facce: la propria, o quella di chiunque se si è regia. Una foto nuova butta l'avatar vecchio.
  perform pg_temp.sono(1);
  perform public.faccia_salva(pg_temp.id(1), 'data:image/jpeg;base64,AAAA', 'data:image/png;base64,BBBB');
  assert pg_temp.rifiuta(format('select public.faccia_salva(%L, ''data:image/jpeg;base64,AAAA'')', pg_temp.id(2))), 'faccia di un altro';
  assert (select avatar is not null from public.facce where profilo_id = pg_temp.id(1)) and (select faccia_il is not null from public.profili where id = pg_temp.id(1)), 'faccia salvata';
  perform public.faccia_salva(pg_temp.id(1), 'data:image/jpeg;base64,CCCC');
  assert (select avatar is null from public.facce where profilo_id = pg_temp.id(1)), 'foto nuova';
  perform pg_temp.sono(0); perform public.faccia_salva(pg_temp.id(1), null, 'data:image/png;base64,DDDD');
  assert (select faccia like '%CCCC' and avatar like '%DDDD' from public.facce where profilo_id = pg_temp.id(1)), 'avatar dalla regia';
  delete from public.facce;

  -- Urna piccola: 18 pezzi più 18 d'oro, palline chiuse comprese, poi basta.
  delete from public.palline;
  assert pg_temp.rifiuta('select public.gacha_regia(''copie'', ''{"copie":1}'')'), 'copie intoccabili';
  update public.gadget set copie = 1, copie_oro = 1;
  perform public.gacha_regia('dai', jsonb_build_object('richiesta', 'a', 'chi', (select jsonb_agg(pg_temp.id(g)) from generate_series(0, 9) g)));
  perform public.gacha_regia('dai', jsonb_build_object('richiesta', 'a', 'chi', (select jsonb_agg(pg_temp.id(g)) from generate_series(0, 9) g)));
  assert (select count(*) from public.palline) = 10, 'regalo doppio';
  for i in 1..26 loop perform public.gacha_regia('dai', jsonb_build_object('richiesta', 'b' || i, 'chi', jsonb_build_array(pg_temp.id(1)))); end loop;
  assert pg_temp.rifiuta(format('select public.gacha_regia(''dai'', %L)', jsonb_build_object('richiesta', 'c', 'chi', jsonb_build_array(pg_temp.id(1))))), 'più palline che pezzi';
  assert pg_temp.rifiuta('select public.asta_regia(''apri'')'), 'all''asta un pezzo già promesso';
  assert private.pallina_dai(pg_temp.id(1), 'x', 'x', 'x') is null, 'urna promessa';
  for p in select * from public.palline order by id loop
    perform set_config('app.uid', p.profilo_id::text, false); perform public.pallina_apri(p.id);
    select * into q from public.palline where id = p.id; perform public.pallina_apri(p.id);
    assert q.gadget_id is not null and q = (select x from public.palline x where id = p.id), 'aperta una volta sola';
  end loop;
  assert (select count(distinct (gadget_id, oro)) from public.palline) = 36 and (select count(*) from private.urna) = 0, 'ogni pezzo una volta';

  -- Scambio: chi riceve accetta, i pezzi cambiano padrone, le altre proposte cadono.
  perform pg_temp.sono(2); select * into p from public.palline where profilo_id = pg_temp.id(2); select * into q from public.palline where profilo_id = pg_temp.id(3);
  assert pg_temp.rifiuta(format('select public.pallina_apri(%s)', q.id)), 'apre quella di un altro';
  assert pg_temp.rifiuta(format('select public.scambio(''proponi'', %L)', jsonb_build_object('mia', q.id, 'sua', p.id))), 'scambia roba non sua';
  perform public.scambio('proponi', jsonb_build_object('mia', p.id, 'sua', q.id)); perform public.scambio('proponi', jsonb_build_object('mia', p.id, 'sua', q.id));
  perform pg_temp.sono(4); perform public.scambio('proponi', jsonb_build_object('mia', (select id from public.palline where profilo_id = pg_temp.id(4)), 'sua', q.id));
  assert (select count(*) from public.scambi) = 2, 'proposta doppia';
  select * into s from public.scambi order by id limit 1;
  assert pg_temp.rifiuta(format('select public.scambio(''accetta'', ''{"scambio":%s}'')', s.id)), 'accetta un estraneo';
  perform pg_temp.sono(2); assert pg_temp.rifiuta(format('select public.scambio(''accetta'', ''{"scambio":%s}'')', s.id)), 'si accetta da solo';
  perform pg_temp.sono(3); perform public.scambio('accetta', jsonb_build_object('scambio', s.id)); perform public.scambio('accetta', jsonb_build_object('scambio', s.id));
  assert (select profilo_id from public.palline where id = p.id) = pg_temp.id(3) and (select profilo_id from public.palline where id = q.id) = pg_temp.id(2)
    and (select count(*) from public.scambi where stato = 'proposto') = 0, 'scambio';
  perform pg_temp.sono(0);
  perform public.gacha_regia('sposta', jsonb_build_object('pallina', p.id, 'a', pg_temp.id(9))); perform public.gacha_regia('togli', jsonb_build_object('pallina', q.id));
  assert (select profilo_id from public.palline where id = p.id) = pg_temp.id(9) and (select count(*) from private.urna) = 1, 'sposta e togli';

  -- Finisce una serie: via il suo spicchio e un gruppo, la distribuzione resta quella. Le palline di serie pescano solo lì.
  delete from public.palline; perform private.rota_aggiorna();
  assert (select count(*) from public.rota_spicchi where attivo) = 24, 'spicchi tutti dentro';
  for i in 1..8 loop
    select private.pallina_dai(pg_temp.id(1), 'x', 'x', 's' || i, now() - interval '1 s', 2::smallint) into n;
    if i % 2 = 0 then perform pg_temp.sono(0); perform public.gacha_regia('consegna', jsonb_build_object('ids', jsonb_build_array(n))); perform pg_temp.sono(1); perform public.pallina_apri(n); end if;
  end loop;
  perform pg_temp.sono(0);
  select private.palline_libere(2::smallint) into n;
  for i in 1..n loop perform private.pallina_dai(pg_temp.id(1), 'x', 'x', 't' || i, now(), 2::smallint); end loop;
  assert private.pallina_dai(pg_temp.id(1), 'x', 'x', 'u', now(), 2::smallint) is null, 'serie finita';
  assert (select bool_and(gg.serie = 2) from public.palline pp join public.gadget gg on gg.id = pp.gadget_id), 'serie sbagliata';
  for i in 1..60 loop assert (select g.serie <> 2 from private.pesca(null) x join public.gadget g on g.id = x.gadget_id), 'pesca un pezzo prenotato'; end loop;
  perform private.rota_aggiorna();
  assert (select array[count(*), count(*) filter (where tipo = 'gadget'), count(*) filter (where tipo = 'punti'), count(*) filter (where tipo = 'lire')] from public.rota_spicchi where attivo) = array[18, 3, 6, 9]::bigint[]
    and not exists (select 1 from public.rota_spicchi where attivo and serie = 2), 'distribuzione dopo una serie finita';
  delete from public.palline; perform private.rota_aggiorna();

  -- Il caso è davvero caso: su 3600 estrazioni ogni pezzo esce circa 100 volte.
  delete from public.palline;
  select array_agg(c) into visti from (select count(*)::int as c from generate_series(1, 3600) x cross join lateral
    (select gadget_id, oro from private.urna where x > 0 order by random() limit 1) u group by gadget_id, oro) t;
  assert cardinality(visti) = 36 and (select min(v) > 55 and max(v) < 150 from unnest(visti) v), 'estrazione storta: ' || visti::text;

  -- I punti usciti dalla Ruota sono a caso: tre persone devono comunque averne.
  insert into public.punti (profilo_id, punti, gioco, motivo) select pg_temp.id(x), 500, 'regia', 'podio finto' from generate_series(5, 7) x;
  perform public.gacha_regia('podio');
  assert (select count(distinct profilo_id) from public.palline where gioco = 'podio') = 3 and pg_temp.rifiuta('select public.gacha_regia(''podio'')'), 'podio';
  delete from public.squizz_round where anno = 1992; delete from public.palline;
  update public.gadget set copie = 4, copie_oro = 0; perform public.gacha_regia('automatico', '{"gioco":"houston","attivo":true}');
end $$;

-- Cosa vede un invitato con il ruolo vero dei client.
select pg_temp.sono(9);
set role authenticated;
do $$ begin
  assert (select count(*) from public.missioni where svelata_il is null and profilo_id <> (select auth.uid())) = 0, 'vede missioni altrui';
  assert (select count(*) from public.missioni_accuse a join public.missioni m on m.id = a.missione_id where m.svelata_il is null) = 0, 'vede accuse altrui';
  assert (select count(*) from public.missioni_elenco()) = 0 and (select count(*) from public.missioni_decisioni) = 0 and (select count(*) from public.rota_penitenze) = 0, 'vede roba della regia';
  begin update public.missioni set stato = 'riuscita'; assert false, 'missione modificabile'; exception when insufficient_privilege then null; end;
  begin perform 1 from bozze.missioni; assert false, 'bozze leggibili'; exception when insufficient_privilege then null; end;
  begin perform private.rota_lancia(null, null, null); assert false, 'lancia chiamabile'; exception when insufficient_privilege then null; end;
  begin perform private.missioni_assegna(null); assert false, 'assegna chiamabile'; exception when insufficient_privilege then null; end;
  begin update public.gadget set copie = 9; assert false, 'gadget modificabile'; exception when insufficient_privilege then null; end;
  begin update public.palline set oro = true; assert false, 'palline modificabili'; exception when insufficient_privilege then null; end;
  begin perform private.pallina_dai((select auth.uid()), 'x', 'x', 'x'); assert false, 'pallina_dai chiamabile'; exception when insufficient_privilege then null; end;
  assert (select count(*) from public.rota_spicchi) = 24, 'spicchi leggibili';
  begin perform private.rota_aggiorna(); assert false, 'aggiorna chiamabile'; exception when insufficient_privilege then null; end;
  begin perform 1 from private.urna; assert false, 'urna leggibile'; exception when insufficient_privilege then null; end;
  assert (select count(*) from public.portafogli) >= 10, 'portafogli';
  insert into public.presenze (profilo_id, modulo) values ((select auth.uid()), 'rota') on conflict (profilo_id) do update set modulo = excluded.modulo;
end $$;
reset role;
select pg_temp.sono(0);
set role authenticated;
do $$ begin
  assert (select count(*) from public.missioni where svelata_il is null and profilo_id <> (select auth.uid())) = 0, 'la regia vede i testi';
  assert (select count(*) from public.missioni_elenco()) >= 9 and (select count(*) from public.missioni_decisioni) > 0, 'elenco della regia';
end $$;
reset role;
select public.missioni_regia('finale');
do $$ begin assert (select count(*) from public.missioni where svelata_il is null) = 0 and not (select attive from public.missioni_stato), 'gran finale'; end $$;
-- Si riparte puliti per la prova degli schermi.
delete from public.squizz_round; delete from public.rota_giri; delete from public.rota_turni; delete from public.asta_lotti;
select public.missioni_regia('azzera');
do $$ begin assert not exists (select 1 from public.lire where riferimento ~ '^(missione|cambio):'), 'spese azzerate'; end $$;
update public.missioni_stato set sgamate = 2;
delete from public.palline; update public.gadget set copie = 4, copie_oro = 0;
update public.asta_stato set un_lotto_a_testa = false, lire_per_punto = 1000; update public.squizz_stato set anno = null, attivo = false, extra = null, brani_pronti = false;
delete from auth.users where id >= '00000000-0000-0000-0000-000000000010';
update public.serata set modulo = 'attesa', annuncio = null;
insert into public.antinatale_gacha (gadget_id, di) values (2, 'reduce'), (11, 'reduce');
\echo GIOCHI OK
