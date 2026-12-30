-- Secondo giro: punti, lire e gacha con le regole nuove, cambio anno, cerimonia finale, regali, risposte in ritardo, link personali. Ogni "assert" che non torna ferma tutto.
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || g)::uuid from generate_series(0, 5) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000000' || g)::uuid, 'P' || g, 'p' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 5) g;
insert into public.gadget (id, nome, etichetta, serie, copie, copie_oro) select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4, 4, 1 from generate_series(1, 18) g;

create function pg_temp.id(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || g)::uuid $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.id(g)::text, false) $$;
create function pg_temp.lire(g int, quali text) returns int language sql as $$ select coalesce(sum(lire), 0)::int from public.lire where profilo_id = pg_temp.id(g) and riferimento like quali $$;
create function pg_temp.punti(g int, quali text) returns int language sql as $$ select coalesce(sum(punti), 0)::int from public.punti where profilo_id = pg_temp.id(g) and riferimento like quali $$;
create function pg_temp.rifiuta(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when raise_exception then return true; end $$;
create function pg_temp.ultimo() returns public.squizz_round language sql as $$ select * from public.squizz_round order by id desc limit 1 $$;
create function pg_temp.giusta() returns smallint language sql as $$ select giusta from private.squizz_soluzioni order by round_id desc limit 1 $$;
create function pg_temp.scade() returns void language plpgsql as $$ begin
  update public.squizz_round set inizia_il = inizia_il - interval '1 hour', scade_il = scade_il - interval '1 hour' where stato = 'aperto'; perform public.squizz_avanza(); end $$;
create function pg_temp.prossima() returns void language plpgsql as $$ begin
  update public.squizz_stato set prossimo_il = now() - interval '1 second' where prossimo_il is not null; perform public.squizz_avanza(); end $$;
/** Un round già chiuso: `esiti` come {giocatore: punti}. */
create function pg_temp.fatto(a int, pos int, cat text, chi int[], quanti int[]) returns void language sql as $$
  insert into public.squizz_round (anno, posizione, usata, tipo, categoria, stato, testo, inizia_il, scade_il, esiti)
  values (a, pos, pos, case cat when 'ogay' then 'prezzo' when 'musica' then 'brano' else 'citazione' end, cat, 'chiuso', 'x', now(), now(),
    (select jsonb_agg(jsonb_build_object('p', pg_temp.id(chi[i]), 'ok', quanti[i] >= 6, 'punti', quanti[i], 'ms', 1000 + i, 'valore', 5)) from generate_subscripts(chi, 1) i)) $$;

-- ---------------------------------------------------------------- Squizz: lire, prezzo esatto, risposte in ritardo
do $$
declare r public.squizz_round; g smallint; t jsonb;
begin
  perform pg_temp.sono(0);
  assert (select bool_and(lire = 100000) from public.portafogli), 'si parte da 100.000';
  perform public.squizz_regia('avvia', '{"anno":1994,"quante":7,"tempo_s":15,"pausa_s":7}');
  perform public.squizz_avanza(); r := pg_temp.ultimo(); g := pg_temp.giusta();
  update public.squizz_round set inizia_il = clock_timestamp() - interval '5 seconds' where id = r.id returning * into r;
  -- 1 tocca dopo 1 secondo ma la rete ce ne mette 4; 2 arriva prima, toccando dopo.
  perform pg_temp.sono(2); perform public.squizz_rispondi(r.id, g, null, r.inizia_il + interval '3 seconds');
  perform pg_temp.sono(1); perform public.squizz_rispondi(r.id, g, null, r.inizia_il + interval '1 second');
  perform pg_temp.sono(3); perform public.squizz_rispondi(r.id, (g % 4 + 1)::smallint, null, r.inizia_il - interval '1 minute');
  assert (select array_agg(ms order by profilo_id) = '{1000,3000,0}' from private.squizz_risposte where round_id = r.id), 'conta il tocco, mai prima del via';
  -- Domanda chiusa mentre la risposta di 4 era in viaggio: entra lo stesso e i conti si rifanno. Quella toccata dopo no.
  update public.squizz_round set scade_il = clock_timestamp() - interval '2 seconds' where id = r.id returning * into r; perform public.squizz_avanza();
  assert (pg_temp.ultimo()).stato = 'chiuso' and jsonb_array_length((pg_temp.ultimo()).esiti) = 3, 'chiusa';
  perform pg_temp.sono(5); assert public.squizz_rispondi(r.id, g, null, clock_timestamp()) ? 'tardi', 'toccata a tempo scaduto';
  assert public.squizz_rispondi(r.id, g) ? 'tardi', 'senza tocco conta l''arrivo';
  perform pg_temp.sono(4); t := public.squizz_rispondi(r.id, g, null, r.scade_il - interval '1 second');
  assert (t ->> 'scelta')::int = g and jsonb_array_length((pg_temp.ultimo()).esiti) = 4 and pg_temp.punti(4, 'anno:1994') = 8 and pg_temp.punti(2, 'anno:1994') = 6, 'risposta in viaggio alla chiusura';
  -- Troppo tardi anche se dice di aver toccato in tempo: il tocco vale al massimo 8 secondi prima dell'arrivo.
  update public.squizz_round set inizia_il = inizia_il - interval '1 minute', scade_il = scade_il - interval '1 minute' where id = r.id returning * into r;
  perform pg_temp.sono(5); assert public.squizz_rispondi(r.id, g, null, r.inizia_il + interval '1 second') ? 'tardi', 'tolleranza limitata';

  assert pg_temp.lire(1, 'squizz:%') = 1000 and pg_temp.lire(2, 'squizz:%') = 0, 'mille al più veloce, il primo dell''anno aspetta la fine';
  perform pg_temp.sono(0); perform public.squizz_regia('annulla', '{"anno":1994,"posizione":1}');
  assert not exists (select 1 from public.lire), 'annullata: via le lire';
  perform public.squizz_regia('ripristina', '{"anno":1994,"posizione":1}'); assert pg_temp.lire(1, 'squizz:veloce:%') = 1000, 'ripristinata: tornano';
  for i in 2..7 loop perform pg_temp.prossima(); if i < 7 then perform pg_temp.scade(); end if; end loop;
  r := pg_temp.ultimo(); assert r.tipo = 'prezzo', 'il settimo è un prezzo';
  perform pg_temp.sono(1); perform public.squizz_rispondi(r.id, null, 1050);
  perform pg_temp.sono(2); perform public.squizz_rispondi(r.id, null, 1000);
  perform pg_temp.scade();
  assert (pg_temp.ultimo()).categoria = 'ogay' and pg_temp.punti(2, 'esatto:%') = 1 and pg_temp.punti(1, 'esatto:%') = 0 and pg_temp.lire(2, 'squizz:esatto:%') = 15000, 'prezzo esatto';
  assert pg_temp.lire(1, 'squizz:veloce:%') = 2000, 'più veloce tra chi sta nella tolleranza';
  assert not exists (select 1 from public.lire where riferimento = 'squizz:primo:1994'), 'anno ancora in corso';
  perform pg_temp.prossima();
  assert (select not attivo from public.squizz_stato) and pg_temp.lire(1, 'squizz:primo:1994') = 20000 and pg_temp.lire(2, 'squizz:primo:1994') = 0, 'ventimila al primo, ad anno finito';
  -- Una correzione dopo la fine sposta anche quelle.
  perform pg_temp.sono(0); perform public.squizz_regia('annulla', '{"anno":1994,"posizione":1}');
  assert pg_temp.lire(1, 'squizz:primo:1994') = 0 and pg_temp.lire(2, 'squizz:primo:1994') = 20000, 'cambia il primo, cambiano le lire';
  assert (select lire from public.portafogli where profilo_id = pg_temp.id(2)) = 135000, 'il portafogli non segue i punti';
  -- 1989: lire dei singoli sì, punti e ventimila no.
  perform public.squizz_regia('avvia', '{"anno":1989,"quante":1}'); r := pg_temp.ultimo(); perform public.squizz_avanza();
  assert (pg_temp.ultimo()).id = r.id, 'mentre la TV dice chi ha vinto l''anno la domanda aspetta';
  update public.palline set vinta_il = vinta_il - interval '11 seconds' where gioco = 'anno'; perform public.squizz_avanza(); r := pg_temp.ultimo();
  perform public.squizz_rispondi(r.id, pg_temp.giusta()); perform pg_temp.scade(); perform pg_temp.prossima();
  assert pg_temp.lire(0, 'squizz:veloce:1989:%') = 1000 and not exists (select 1 from public.punti where riferimento like '%1989%') and not exists (select 1 from public.lire where riferimento = 'squizz:primo:1989'), 'il 1989';
  perform public.squizz_regia('azzera', '{"anno":1994}'); perform public.squizz_regia('azzera', '{"anno":1989}');
  assert not exists (select 1 from public.lire) and not exists (select 1 from public.punti), 'azzerato';

  -- Categorie vecchie e conti vecchi: si rifanno dai risultati.
  perform pg_temp.fatto(1991, 1, 'schermo', '{1,2}', '{10,0}'); perform pg_temp.fatto(1991, 2, 'musica', '{1,2}', '{0,10}');
  insert into public.punti (profilo_id, punti, gioco, motivo, riferimento) values (pg_temp.id(3), 2, 'squizz', 'x', 'categoria:1991:schermo');
  perform private.conti_rifai();
  assert (select array_agg(categoria order by posizione) = '{cultura,musica}' from public.squizz_round where anno = 1991) and pg_temp.punti(1, 'categoria:1991:cultura') = 2
    and pg_temp.punti(2, 'categoria:1991:musica') = 2 and pg_temp.punti(3, '%') = 0 and pg_temp.lire(1, 'squizz:primo:1991') = 20000, 'conti rifatti';
  delete from public.squizz_round; delete from public.lire; delete from public.punti; update public.serata set anno = null; delete from public.palline;
end $$;

-- ---------------------------------------------------------------- cambio anno
do $$
declare v int[]; n int;
begin
  perform pg_temp.sono(0);
  for a in 1990..1996 loop perform pg_temp.fatto(a, 1, 'cultura', '{1,2}', '{10,6}'); end loop;
  insert into public.punti (profilo_id, punti, gioco, motivo) values (pg_temp.id(1), 50, 'regia', 'x'), (pg_temp.id(2), 30, 'regia', 'x'), (pg_temp.id(3), 30, 'regia', 'x');
  update public.serata set anno = 1990; assert not exists (select 1 from public.palline), 'il primo anno non premia nessuno';
  update public.serata set anno = 1991; assert (select profilo_id = pg_temp.id(1) and motivo = 'Primo in classifica alla fine del 1990' and consegnata_il is null from public.palline), 'al primo in classifica';
  -- Avanti e indietro: una volta per anno. Un anno non giocato non vale.
  update public.serata set anno = 1990; update public.serata set anno = 1991; update public.serata set anno = 1997; update public.serata set anno = 1992;
  assert (select array_agg(riferimento order by id) = '{anno:1990,anno:1991}' from public.palline), 'una volta per anno';
  update public.palline set profilo_id = pg_temp.id(5) where riferimento = 'anno:1990';
  update public.serata set anno = 1993; update public.serata set anno = 1994;
  assert (select profilo_id <> pg_temp.id(1) from public.palline where riferimento = 'anno:1993') and (select profilo_id = pg_temp.id(1) from public.palline where riferimento = 'anno:1992'), 'al terzo basta, anche se uno l''ha dato via: tocca al successivo';
  update public.serata set anno = 1995; update public.serata set anno = 1996; update public.serata set anno = 2000;
  assert (select count(*) filter (where profilo_id in (pg_temp.id(2), pg_temp.id(3))) = 4 from public.palline), 'poi i successivi';
  -- A pari punti si tira a sorte.
  for i in 1..24 loop
    delete from public.palline; delete from private.anni_premiati; delete from public.punti where profilo_id = pg_temp.id(1);
    update public.serata set anno = 1990; update public.serata set anno = 1991; v := v || (select right(profilo_id::text, 1)::int from public.palline where riferimento = 'anno:1990');
    delete from public.palline; delete from private.anni_premiati;
  end loop;
  assert v @> '{2,3}' and v <@ '{2,3}', 'sorteggio a pari punti';
  -- Con la presentazione: il gacha arriva prima, e la presentazione aspetta la TV. La consegna automatica si accende da sola se la regia vuole.
  insert into bozze.anni_schede (anno, ordine, tipo, titolo) values (1992, 1, 'apertura', 'x');
  perform public.gacha_regia('subito', '{"gioco":"anno","attivo":true}');
  perform public.anni_regia('avvia', '{"anno":1992}');
  assert (select consegnata_il is not null from public.palline where riferimento = 'anno:1991') and (select inizia_il > clock_timestamp() + interval '8 s' from public.anni_stato), 'consegna automatica e presentazione dopo';
  perform public.gacha_regia('subito', '{"gioco":"anno","attivo":false}');
  assert (select subito = '{rota}' from public.gacha_stato), 'di base solo la Ruota';
  -- La prova parte e finisce senza premiare nessuno.
  update public.punti set punti = 40 where profilo_id = pg_temp.id(2) and gioco = 'regia';
  select count(*) into n from public.palline;
  perform public.prova_regia('accendi'); assert (select count(*) from public.palline) = 0 and (select count(*) from private.riserva) = 0, 'prova pulita';
  perform pg_temp.fatto(1993, 1, 'cultura', '{1}', '{10}'); update public.serata set anno = 1993; perform private.squizz_punti_anno(1993); update public.serata set anno = 1994;
  assert (select count(*) from public.palline where gioco = 'anno') = 1 and (select count(*) from private.riserva) = 6, 'in prova si prova tutto';
  perform public.prova_regia('spegni');
  assert (select count(*) from public.palline) = n and (select count(*) from private.riserva) = 6 and (select anno from public.serata) = 1992 and (select count(*) from private.anni_premiati) = 1, 'la festa torna com''era';
end $$;

-- ---------------------------------------------------------------- podio messo da parte e cerimonia
do $$
declare p public.palline; n int;
begin
  perform pg_temp.sono(0);
  perform public.gacha_regia('azzera'); assert (select count(*) from private.riserva) + (select count(*) from private.anni_premiati) = 0, 'azzera libera tutto';
  delete from public.squizz_round; delete from public.punti; delete from public.lire; update public.serata set anno = null;
  assert pg_temp.rifiuta('select public.gacha_regia(''finale'')'), 'cerimonia senza punti';
  perform public.gacha_regia('dai', jsonb_build_object('richiesta', 'a', 'chi', jsonb_build_array(pg_temp.id(4))));
  assert (select count(*) = 6 and count(*) filter (where oro) = 3 from private.riserva) and (select count(*) from private.urna) = 90 - 6, 'sei da parte, tre foil';
  -- Nessuna estrazione li tocca: né gacha, né asta. E un'altra estrazione non ne mette da parte altri.
  for i in 1..20 loop assert (select count(*) from private.urna u join private.riserva r using (gadget_id, oro) where u.oro) = 0, 'foil del podio nell''urna'; end loop;
  perform public.asta_regia('apri'); perform public.asta_regia('ritira'); assert (select count(*) from private.riserva) = 6, 'una volta sola';

  -- Classifica: 1, 2, 3. Re dello Squizz il 4, ogay al 2, musica al 3 (anche con i fuori serie), cultura al 4. Il 2000 è ancora aperto.
  insert into public.punti (profilo_id, punti, gioco, motivo) values (pg_temp.id(1), 500, 'regia', 'x'), (pg_temp.id(2), 400, 'regia', 'x'), (pg_temp.id(3), 300, 'regia', 'x');
  perform pg_temp.fatto(1990, 1, 'ogay', '{2,4}', '{10,6}'); perform pg_temp.fatto(1991, 1, 'musica', '{4,3}', '{9,8}'); perform pg_temp.fatto(0, 1, 'musica', '{3}', '{10}');
  perform pg_temp.fatto(2000, 1, 'cultura', '{4,2}', '{10,9}'); perform pg_temp.fatto(1989, 1, 'cultura', '{5}', '{100}');
  update public.serata set anno = 2000;
  -- Il limite di tre non vale: il primo ha già vinto tre cambi anno.
  insert into public.palline (profilo_id, gioco, motivo, riferimento) select pg_temp.id(1), 'anno', 'x', 'anno:' || a from generate_series(1995, 1997) a;
  insert into private.anni_premiati select a, pg_temp.id(1) from generate_series(1995, 1997) a;
  perform pg_temp.sono(1); assert pg_temp.rifiuta('select public.gacha_regia(''finale'')'), 'cerimonia da un ospite'; perform pg_temp.sono(0);
  perform public.gacha_regia('finale');
  assert (select profilo_id = pg_temp.id(1) from public.palline where riferimento = 'anno:2000'), 'l''anno ancora aperto';
  assert (select array_agg(right(profilo_id::text, 1) || riferimento order by id) = '{4cultura,3musica,2ogay,4squizz}' from public.palline where gioco = 're'), 'i re: ' || (select array_agg(right(profilo_id::text, 1) || riferimento order by id) from public.palline where gioco = 're')::text;
  assert (select array_agg(right(profilo_id::text, 1)::int order by id) = '{3,2,2,1,1,1}' from public.palline where gioco = 'podio'), 'podio: tre, due, uno';
  assert (select bool_and(consegnata_il is null) from public.palline where gioco in ('re', 'podio')) and pg_temp.rifiuta('select public.gacha_regia(''finale'')'), 'in coda, una volta sola';
  perform public.gacha_regia('consegna', (select jsonb_build_object('ids', jsonb_agg(id)) from public.palline where consegnata_il is null));
  for p in select * from public.palline where gioco in ('re', 'podio') loop perform set_config('app.uid', p.profilo_id::text, false); perform public.pallina_apri(p.id); end loop;
  assert (select bool_and(oro = (riferimento like '%:foil')) from public.palline where gioco = 'podio') and (select count(*) from private.riserva) = 0, 'un foil a testa';
  assert (select count(*) from private.urna) = 90 - 10, 'conti dell''urna';

  -- La TV dice di aver mostrato il pezzo: solo lei, e una volta.
  perform pg_temp.sono(1); select id into n from public.palline where gioco = 'podio' and profilo_id = pg_temp.id(1) limit 1;
  assert pg_temp.rifiuta(format('select public.pallina_vista(%s)', n)), 'visto da un ospite';
  perform pg_temp.sono(0); perform public.pallina_vista(n); assert (select vista_il is not null from public.palline where id = n), 'visto in TV';

  -- Regalo: cambia padrone, niente in cambio, le proposte su quel pezzo cadono.
  perform pg_temp.sono(2); perform public.scambio('proponi', jsonb_build_object('mia', (select min(id) from public.palline where profilo_id = pg_temp.id(2) and gioco = 'podio'), 'sua', n));
  perform pg_temp.sono(3); assert pg_temp.rifiuta(format('select public.scambio(''regala'', ''{"mia":%s,"a":"%s"}'')', n, pg_temp.id(3))), 'regala roba non sua';
  perform pg_temp.sono(1); assert pg_temp.rifiuta(format('select public.scambio(''regala'', ''{"mia":%s,"a":"%s"}'')', n, pg_temp.id(1))), 'regala a sé stesso';
  perform public.scambio('regala', jsonb_build_object('mia', n, 'a', pg_temp.id(5)));
  assert (select profilo_id = pg_temp.id(5) from public.palline where id = n) and (select count(*) from public.scambi where stato = 'proposto') = 0
    and (select da = pg_temp.id(1) and a = pg_temp.id(5) and a_pallina is null from public.scambi where stato = 'fatto'), 'regalato';
end $$;

-- ---------------------------------------------------------------- Fotten: 2-0 e torneo
do $$
declare x uuid; y uuid;
begin
  perform pg_temp.sono(0); delete from public.punti; delete from public.lire;
  insert into public.fotten_incontri (ordine, a, b) values (1, pg_temp.id(1), pg_temp.id(2)), (2, pg_temp.id(1), pg_temp.id(3));
  select id into x from public.fotten_incontri where ordine = 1; select id into y from public.fotten_incontri where ordine = 2;
  perform public.fotten_regia('risultato', jsonb_build_object('id', x, 'vincitore', pg_temp.id(1)));
  assert pg_temp.lire(1, 'fotten:%') = 10000 and pg_temp.punti(1, 'torneo') = 0, '2-0: diecimila lire, torneo ancora aperto';
  perform public.fotten_regia('risultato', jsonb_build_object('id', y, 'vincitore', pg_temp.id(3), 'stretta', true));
  assert pg_temp.lire(3, 'fotten:%') = 0 and pg_temp.punti(1, 'torneo') = 10 and pg_temp.punti(1, '%') = 15, '2-1: niente lire; torneo a chi ha più punti';
  perform public.fotten_regia('risultato', jsonb_build_object('id', x, 'vincitore', null));
  assert pg_temp.lire(1, 'fotten:%') = 0 and pg_temp.punti(1, 'torneo') = 0 and pg_temp.punti(3, 'torneo') = 10, 'corretto: lire e torneo seguono';
  perform public.fotten_regia('aggiungi', jsonb_build_object('a', pg_temp.id(2), 'b', pg_temp.id(3))); assert not exists (select 1 from public.punti where riferimento = 'torneo'), 'uno spareggio riapre il torneo';
  perform public.fotten_regia('risultato', jsonb_build_object('id', (select id from public.fotten_incontri where stato = 'da_fare'), 'vincitore', pg_temp.id(2), 'stretta', true));
  assert pg_temp.punti(2, 'torneo') = 10, 'due punti di pari e quattro di vittoria: ' || (select string_agg(right(profilo_id::text, 1) || '=' || punti, ',') from public.punti where riferimento = 'torneo');
  delete from public.fotten_incontri; perform private.fotten_punti(); assert not exists (select 1 from public.punti where gioco = 'fotten') and not exists (select 1 from public.lire where riferimento like 'fotten:%'), 'senza incontri niente';
end $$;

-- ---------------------------------------------------------------- Ruota senza limite, link personali
do $$
declare c text; d text;
begin
  perform pg_temp.sono(0);
  assert (select max_premi = 2 and not senza_limite from public.rota_stato), 'due a testa';
  update public.rota_stato set max_premi = 0; assert private.rota_pieno(pg_temp.id(1)), 'già al massimo';
  perform public.rota_regia('senza_limite', '{"attiva":true}'); assert not private.rota_pieno(pg_temp.id(1)), 'senza limite';
  update public.rota_stato set max_premi = 2, senza_limite = false;

  c := public.ingresso_crea(pg_temp.id(1)); d := public.ingresso_crea(pg_temp.id(1));
  assert length(d) = 64 and not exists (select 1 from private.ingressi where impronta = d), 'nel database solo l''impronta';
  assert public.ingresso_usa(c) is null and public.ingresso_usa(d) = pg_temp.id(1) and public.ingresso_usa(d) is null and public.ingresso_usa('') is null, 'vale l''ultimo, una volta sola';
  c := public.ingresso_crea(pg_temp.id(1)); update private.ingressi set scade_il = now() - interval '1 s'; assert public.ingresso_usa(c) is null, 'scaduto';
  perform pg_temp.sono(1); assert pg_temp.rifiuta(format('select public.ingresso_crea(%L)', pg_temp.id(2))), 'un link chiesto da un ospite';
  perform pg_temp.sono(0); perform public.avatar_salva(pg_temp.id(1), 'AAAA'); perform public.faccia_salva(pg_temp.id(1), 'data:image/jpeg;base64,AAAA');
  assert not exists (select 1 from public.avatar_modelli), 'foto nuova: via il modello vecchio';
end $$;

-- Cosa vede un invitato con il ruolo vero dei client.
select pg_temp.sono(1);
set role authenticated;
do $$ begin
  begin perform 1 from private.riserva; assert false, 'riserva leggibile'; exception when insufficient_privilege then null; end;
  begin perform 1 from private.ingressi; assert false, 'ingressi leggibili'; exception when insufficient_privilege then null; end;
  begin perform public.ingresso_usa('x'); assert false, 'ingresso_usa chiamabile'; exception when insufficient_privilege then null; end;
  begin perform private.cerimonia(); assert false, 'cerimonia chiamabile'; exception when insufficient_privilege then null; end;
  begin insert into public.avatar_modelli (profilo_id, modello) values ((select auth.uid()), 'x'); assert false, 'modello scrivibile'; exception when insufficient_privilege then null; end;
  perform 1 from public.avatar_modelli;
end $$;
-- Quando l'anno lo cambia direttamente il tablet, senza passare da una funzione.
select pg_temp.sono(0);
update public.serata set anno = 1995; update public.serata set anno = 1996;
reset role;
\echo SECONDO OK
