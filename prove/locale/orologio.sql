-- Orologio di prova ed eventi del cambio anno: doppi avvii, salti avanti e indietro, promemoria, ultimo minuto e mezzanotte. Materiale finto.
insert into auth.users select ('00000000-0000-0000-0000-00000000004' || g)::uuid from generate_series(0, 3) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000004' || g)::uuid, 'O' || g, 'o' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 3) g;
insert into public.gadget (id, nome, etichetta, serie) select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4 from generate_series(1, 18) g on conflict do nothing;
insert into bozze.anni_schede (anno, ordine, titolo) select a, g, 'Pagina ' || g from generate_series(1990, 1992) a, generate_series(0, 2) g;
insert into bozze_test.squizz_domande (anno, posizione, domanda, giusta, plausibile, ignorante, goliardica) select a, p, 'PROVA ' || p, 'A', 'B', 'C', 'D' from generate_series(1990, 1993) a, generate_series(1, 3) p;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000004' || g, false) $$;
create function pg_temp.rifiuta(comando text) returns boolean language plpgsql as $$ begin execute comando; return false; exception when raise_exception then return true; end $$;
create function pg_temp.ora(testo text) returns boolean language sql as $$ select private.adesso() between (testo::timestamp at time zone 'Europe/Rome') and (testo::timestamp at time zone 'Europe/Rome') + interval '2 seconds' $$;
create function pg_temp.catena(m text, p int) returns boolean language sql as $$ select (select modulo = m from public.serata) and (select passo = p from public.scaletta) $$;
create function pg_temp.impronta() returns text language plpgsql as $$
declare t text; h text; r text := '';
begin
  foreach t in array private.tabelle_serata() loop execute format('select coalesce(md5(string_agg(x::text, '','' order by x::text)), ''-'') from %s x', t) into h; r := r || h; end loop;
  return r;
end $$;

-- ---------------------------------------------------------------- nessuno guarda più l'ora per conto suo
do $$ begin
  assert (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.prosrc ~ '\m(now|clock_timestamp)\(\)')
    = '{adesso,avatar_salva,faccia_salva,ingresso_usa,orologio_regia,tocca_aggiornato_il}', 'una funzione guarda ancora l''ora vera';
  assert not exists (select 1 from information_schema.columns where table_schema in ('public', 'private') and column_default ~ '\m(now|clock_timestamp)\(\)'
    and not table_schema || '.' || table_name = any (private.tabelle_ora_vera())), 'una tabella guarda ancora l''ora vera';
end $$;

-- ---------------------------------------------------------------- fuori dal test non si tocca
do $$
declare prima text;
begin
  perform pg_temp.sono(0);
  assert pg_temp.rifiuta($q$select public.orologio_regia('imposta', '{"quando":"2026-12-31T23:50"}')$q$) and pg_temp.rifiuta($q$select public.orologio_regia('salta', '{"secondi":-10}')$q$)
    and pg_temp.rifiuta($q$select public.orologio_regia('vera')$q$), 'la festa vera non si sposta';
  begin update public.serata set ora_scarto_ms = 1000; assert false, 'scarto fuori dal test'; exception when check_violation then null; end;
  assert abs(extract(epoch from private.adesso() - clock_timestamp())) < 0.1, 'fuori dal test è l''ora vera';
  -- Una festa con dentro qualcosa, per vedere se torna identica.
  perform private.pallina_dai('00000000-0000-0000-0000-000000000041', 'mano', 'x', 'uno'); insert into public.punti (profilo_id, punti, gioco, motivo) values ('00000000-0000-0000-0000-000000000041', 5, 'mano', 'x');
  prima := pg_temp.impronta();

  perform public.prova_regia('accendi');
  perform pg_temp.sono(1); assert pg_temp.rifiuta($q$select public.orologio_regia('vera')$q$), 'un ospite'; perform pg_temp.sono(0);
  assert (select ora_scarto_ms > 0 from public.orologio_regia('imposta', '{"quando":"2027-03-10T21:15:00"}')) and pg_temp.ora('2027-03-10 21:15'), 'ora impostata, italiana';
  perform pg_sleep(0.3); assert private.adesso() > timestamp '2027-03-10 21:15:00.2' at time zone 'Europe/Rome', 'e scorre';
  perform private.pallina_dai('00000000-0000-0000-0000-000000000041', 'mano', 'x', 'due');
  assert (select vinta_il > '2027-03-10' from public.palline where riferimento = 'due'), 'anche ciò che si scrive segue l''orologio';
  perform public.orologio_regia('imposta', '{"quando":"2026-08-01T12:00"}'); assert pg_temp.ora('2026-08-01 12:00'), 'indietro, con l''ora legale';
  assert (select private.adesso() - vinta_il between interval '0' and interval '3 seconds' from public.palline where riferimento = 'due'), 'un gacha appena vinto resta appena vinto, mai nel futuro';
  assert pg_temp.rifiuta($q$select public.orologio_regia('imposta', '{"quando":"3000-01-01T12:00"}')$q$) and pg_temp.rifiuta($q$select public.orologio_regia('imposta')$q$), 'data fuori misura';
  perform public.orologio_regia('salta', '{"secondi":-3610}'); assert pg_temp.ora('2026-12-31 22:59:50'), 'dieci secondi prima del promemoria di un''ora';
  update public.serata set annuncio = 'x', annuncio_scade_il = private.adesso() + interval '60 s'; perform public.orologio_regia('salta', '{"secondi":-70}');
  assert (select annuncio_scade_il - private.adesso() between interval '55 s' and interval '60 s' from public.serata), 'un annuncio resta il suo minuto';
  perform public.orologio_regia('vera'); assert (select ora_scarto_ms = 0 from public.serata) and abs(extract(epoch from private.adesso() - clock_timestamp())) < 0.1, 'torna all''ora vera';
  perform public.orologio_regia('salta', '{"secondi":-10}'); perform public.prova_regia('azzera');
  assert (select ora_scarto_ms = 0 and prova from public.serata), 'da capo, anche l''ora';
  perform public.orologio_regia('salta', '{"secondi":600}'); perform public.prova_regia('spegni');
  assert (select ora_scarto_ms = 0 and not prova from public.serata) and abs(extract(epoch from private.adesso() - clock_timestamp())) < 0.1, 'spento il test, ora vera';
  assert pg_temp.impronta() = prima, 'la festa torna identica, orari compresi';
  assert (select anno is null from public.anni_stato), 'niente presentazione di prova alla festa';
end $$;
set role authenticated;
do $$ begin
  begin update public.serata set ora_scarto_ms = 5; assert false, 'scarto modificabile a mano'; exception when insufficient_privilege then null; end;
  begin perform private.orologio_sposta(5); assert false, 'sposta chiamabile'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------------------------------------------------------------- doppi avvii della catena
do $$
declare t timestamptz; n int;
begin
  perform pg_temp.sono(0); perform public.prova_regia('accendi');
  perform public.scaletta_regia('via', '{"anno":1990}'); select inizia_il into t from public.anni_stato;
  perform public.scaletta_regia('via', '{"anno":1990}'); perform public.anni_regia('avvia', '{"anno":1990}');
  assert pg_temp.catena('anni', 1) and (select inizia_il = t from public.anni_stato), 'due via, una partenza sola';
  -- La TV con dati vecchi non gira pagina prima del tempo; la regia sì.
  perform public.anni_regia('vai', '{"da":0,"a":1,"anno":1990,"auto":true}'); assert (select pagina = 0 from public.anni_stato), 'la TV aspetta il suo tempo';
  perform public.anni_regia('vai', '{"da":0,"a":1,"anno":1991}'); assert (select pagina = 0 from public.anni_stato), 'pagina di un altro anno';
  update public.anni_stato set inizia_il = private.adesso() - interval '8 s';
  perform public.anni_regia('vai', '{"da":0,"a":1,"anno":1990,"auto":true}'); perform public.anni_regia('vai', '{"da":0,"a":1,"anno":1990,"auto":true}');
  assert (select pagina = 1 from public.anni_stato), 'poi va, di una pagina';
  update public.anni_stato set inizia_il = private.adesso() - interval '1 hour', pausa = true; perform public.anni_regia('vai', '{"da":1,"a":2,"anno":1990,"auto":true}');
  assert (select pagina = 1 from public.anni_stato), 'ferma, resta ferma'; perform public.anni_regia('pausa', '{"pausa":false}');
  -- Interrotta e ripresa subito, prima che la catena se ne accorga: dalla pagina dov'era.
  update public.serata set modulo = 'attesa'; perform public.scaletta_regia('riprendi'); perform public.scaletta_regia('riprendi');
  assert pg_temp.catena('anni', 1) and (select pagina = 1 from public.anni_stato), 'riprende dalla stessa pagina, anche con due tocchi';
  -- "Avanti" toccato mentre la catena va da sola.
  perform public.scaletta_regia('avanti', '{"da":1,"anno":1990}'); perform public.scaletta_regia('avanti', '{"da":1,"anno":1990}');
  assert pg_temp.catena('squizz', 2), 'due avanti, un passo solo';
  perform public.scaletta_regia('avanti', '{"da":2,"anno":1989}'); assert pg_temp.catena('squizz', 2), 'avanti di un altro anno';

  -- ---------------------------------------------------------------- salti con una domanda aperta
  perform public.squizz_regia('tempi', '{"quante":3,"tempo_s":20,"pausa_s":7}'); perform public.squizz_avanza();
  select count(*) into n from public.squizz_round where stato = 'aperto'; assert n = 1, 'domanda aperta';
  foreach n in array array[-3610, 600, -20000] loop
    perform public.orologio_regia('salta', jsonb_build_object('secondi', n)); perform public.squizz_avanza(); perform public.scaletta_avanza();
    assert (select scade_il - private.adesso() between interval '15 s' and interval '24 s' from public.squizz_round where stato = 'aperto') and pg_temp.catena('squizz', 2), 'il salto non tocca i secondi della domanda';
  end loop;
  update public.squizz_round set inizia_il = private.adesso() - interval '3 s' where stato = 'aperto'; perform pg_temp.sono(1); perform public.squizz_rispondi((select max(id) from public.squizz_round), 1::smallint); perform pg_temp.sono(0);
  update public.squizz_round set scade_il = private.adesso() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  assert (select stato = 'chiuso' from public.squizz_round), 'e si chiude al suo tempo';

  -- ---------------------------------------------------------------- premio dell'anno: una volta sola, e mai sopra una domanda
  insert into public.punti (profilo_id, punti, gioco, motivo) values ('00000000-0000-0000-0000-000000000041', 5, 'mano', 'x');
  perform public.scaletta_regia('passi', '{"passi":["squizz","classifica"]}'); perform public.scaletta_regia('via', '{"anno":1991}'); perform public.squizz_avanza();
  assert (select count(*) = 1 from public.palline where gioco = 'anno') and not exists (select 1 from public.squizz_round where stato = 'aperto'), 'prima chi ha vinto il 1990, poi la domanda';
  perform public.orologio_regia('salta', '{"secondi":-9000}'); perform public.squizz_avanza();
  assert private.premio_in_scena() and not exists (select 1 from public.squizz_round where stato = 'aperto'), 'anche col salto indietro';
  update public.palline set vinta_il = vinta_il - interval '11 s' where gioco = 'anno'; perform public.squizz_avanza();
  assert exists (select 1 from public.squizz_round where stato = 'aperto' and anno = 1991), 'poi si gioca';
  update public.squizz_round set inizia_il = private.adesso() - interval '3 s' where stato = 'aperto'; perform pg_temp.sono(1); perform public.squizz_rispondi((select max(id) from public.squizz_round), 1::smallint); perform pg_temp.sono(0);
  perform public.orologio_regia('salta', '{"secondi":-20000}'); assert not private.premio_in_scena(), 'tornando indietro non si ripresenta';
  update public.serata set anno = 1990; update public.serata set anno = 1991; assert (select count(*) = 1 from public.palline where gioco = 'anno'), 'un premio per anno, anche ripassandoci';
  update public.squizz_round set scade_il = private.adesso() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  perform public.scaletta_regia('passi', '{"passi":["anni","squizz","classifica"]}');
end $$;

-- ---------------------------------------------------------------- promemoria nello Squizz
do $$
declare t timestamptz;
begin
  assert (select attivo from public.squizz_stato) and not exists (select 1 from public.squizz_round where stato = 'aperto'), 'tra una domanda e l''altra';
  perform public.orologio_regia('salta', '{"secondi":-3601}');
  t := public.squizz_promemoria(8, 60); assert (select prossimo_il = t + interval '8 s' from public.squizz_stato), 'la domanda dopo slitta';
  update public.squizz_stato set promemoria_il = t - interval '40 s', prossimo_il = private.adesso() + interval '3 s';
  assert public.squizz_promemoria(8, 60) = t - interval '40 s' and (select prossimo_il < private.adesso() + interval '4 s' from public.squizz_stato), 'TV ricaricata: già visto, non torna e non fa slittare';
  assert public.squizz_promemoria(8, 30) >= private.adesso(), 'quello dopo sì';
  perform public.orologio_regia('salta', '{"secondi":-3601}'); assert public.squizz_promemoria(8, 60) >= private.adesso() - interval '1 s', 'tornando indietro ricompare';
end $$;

-- ---------------------------------------------------------------- ultimo minuto e mezzanotte
do $$
declare s int; n int;
begin
  update public.squizz_stato set prossimo_il = private.adesso() - interval '1 s', promemoria_il = null; select count(*) into n from public.squizz_round;
  -- Con 20 secondi a domanda: chi non fa in tempo a finire prima delle 23:59 non comincia.
  foreach s in array array[-85, -59, -1, 0, 170] loop
    perform public.orologio_regia('salta', jsonb_build_object('secondi', s)); perform public.squizz_avanza();
    assert (select count(*) from public.squizz_round) = n and (select attivo from public.squizz_stato), 'nessuna domanda sotto il finale, a ' || s;
  end loop;
  update public.serata set finale_attivo = false; assert not private.in_finale(), 'finale spento'; update public.serata set finale_attivo = true;
  perform public.orologio_regia('salta', '{"secondi":181}'); perform public.squizz_avanza();
  assert (select count(*) from public.squizz_round) = n + 1, 'finito il brindisi si riprende';
  update public.squizz_round set scade_il = private.adesso() - interval '5 s' where stato = 'aperto'; perform public.squizz_avanza();
  -- La catena: attività finita durante il finale, la prossima parte dopo.
  update public.squizz_stato set attivo = false, prossimo_il = null; perform public.scaletta_regia('vai', '{"passo":2}'); update public.squizz_stato set attivo = false, prossimo_il = null;
  perform public.orologio_regia('salta', '{"secondi":-100}'); perform public.scaletta_avanza(); assert (select prossimo_il is not null from public.scaletta), 'finita prima del finale';
  update public.scaletta set prossimo_il = private.adesso() - interval '1 s';
  foreach s in array array[-60, -1, 0, 1, 179] loop
    perform public.orologio_regia('salta', jsonb_build_object('secondi', s)); perform public.scaletta_avanza(); assert pg_temp.catena('squizz', 2), 'catena ferma, a ' || s;
  end loop;
  perform public.orologio_regia('salta', '{"secondi":181}'); perform public.scaletta_avanza(); perform public.scaletta_avanza(); assert pg_temp.catena('classifica', 3), 'poi un passo, uno solo';
  -- Indietro, prima della mezzanotte: la catena resta dov'è e non si blocca.
  perform public.orologio_regia('salta', '{"secondi":-7000}'); perform public.scaletta_avanza(); assert pg_temp.catena('classifica', 3) and (select attiva from public.scaletta), 'il salto indietro non la sposta';
  perform public.scaletta_regia('via', '{"anno":1992}'); assert pg_temp.catena('anni', 1) and (select inizia_il > private.adesso() + interval '8 s' from public.anni_stato), 'anno dopo: prima il premio del 1991';
  perform public.scaletta_regia('via', '{"anno":1992}'); perform public.anni_regia('avvia', '{"anno":1992}'); assert (select inizia_il > private.adesso() + interval '8 s' from public.anni_stato), 'doppio via: il premio non si mangia l''apertura';
  perform public.prova_regia('spegni');
end $$;
\echo OROLOGIO OK
