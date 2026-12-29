-- Tombola segreta: cartelle, segreto, segnalazioni, premi, annulli, chi arriva tardi, consolazione e modalità test.
insert into auth.users select ('00000000-0000-0000-0000-0000000000' || (70 + g))::uuid from generate_series(0, 9) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-0000000000' || (70 + g))::uuid, 'T' || g, 't' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 9) g;
insert into public.gadget (id, nome, etichetta, serie) select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4 from generate_series(1, 18) g on conflict do nothing;
create function pg_temp.chi(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || (70 + g))::uuid $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.chi(g)::text, false) $$;
create function pg_temp.regia(azione text, valori jsonb default '{}') returns void language sql as $$ select pg_temp.sono(0); select public.tombola_regia(azione, valori) $$;
create function pg_temp.sbaglia(comando text, perche text) returns void language plpgsql as $$
begin
  begin execute comando; exception when raise_exception then return; end;
  raise 'doveva fallire: %', perche using errcode = 'assert_failure';
end $$;
create function pg_temp.presenti(da int, a int) returns void language sql as $$
  insert into public.presenze (profilo_id) select pg_temp.chi(g) from generate_series(da, a) g on conflict (profilo_id) do update set visto_il = clock_timestamp() $$;
-- La casella numero x della cartella di g, e una chiamata diretta.
create function pg_temp.casella(g int, x int) returns int language sql as $$ select eventi[x]::int from private.tombola_cartelle where profilo_id = pg_temp.chi(g) $$;
create function pg_temp.chiama(e int) returns void language sql as $$ select pg_temp.regia('chiama', jsonb_build_object('evento', e)) $$;
create function pg_temp.punti(g int) returns int language sql as $$ select coalesce(sum(punti), 0)::int from public.punti where gioco = 'tombola' and profilo_id = pg_temp.chi(g) $$;
create function pg_temp.lire(g int) returns int language sql as $$ select coalesce(sum(lire), 0)::int from public.lire where riferimento like 'tombola:%' and profilo_id = pg_temp.chi(g) $$;
create function pg_temp.vince(l int) returns text language sql as $$ select string_agg(p.nome, ',' order by p.nome) from public.tombola_premi q join public.profili p on p.id = q.profilo_id where q.livello = l and q.primo $$;
-- Chi ci è arrivato dopo il primo.
create function pg_temp.dopo(l int) returns text language sql as $$ select string_agg(p.nome, ',' order by p.nome) from public.tombola_premi q join public.profili p on p.id = q.profilo_id where q.livello = l and not q.primo $$;
create function pg_temp.gacha(g int) returns int language sql as $$ select count(*)::int from public.palline where gioco = 'tombola' and profilo_id = pg_temp.chi(g) $$;
-- Cartelle scelte a mano: T1 ha 1-15, T2 16-30, T3 1-5 e 31-40, gli altri niente che si tocchi.
create function pg_temp.sistema() returns void language sql as $$
  update private.tombola_cartelle set eventi = array(select generate_series(1, 15)) where profilo_id = pg_temp.chi(1);
  update private.tombola_cartelle set eventi = array(select generate_series(16, 30)) where profilo_id = pg_temp.chi(2);
  update private.tombola_cartelle set eventi = array(select generate_series(1, 5)) || array(select generate_series(31, 40)) where profilo_id = pg_temp.chi(3);
  delete from private.tombola_cartelle where profilo_id not in (pg_temp.chi(1), pg_temp.chi(2), pg_temp.chi(3)) $$;

do $$
declare v jsonb; n int; b bigint; prima text;
begin
  -- Materiale: si carica, non si legge.
  perform pg_temp.sono(1); perform pg_temp.sbaglia($q$select public.bozze_carica(false, 'tombola_voci', '[]')$q$, 'un ospite carica');
  perform pg_temp.sbaglia($q$select public.tombola_regia('consegna')$q$, 'un ospite consegna');
  perform pg_temp.presenti(0, 7);
  perform pg_temp.sbaglia($q$select pg_temp.regia('consegna')$q$, 'consegna senza eventi');
  perform pg_temp.sono(0);
  assert public.bozze_carica(false, 'tombola_voci', (select jsonb_agg(jsonb_build_object('posizione', g, 'testo', 'Segreto ' || g, 'provocabile', g % 5 < 2)) from generate_series(1, 80) g)) = 80, 'caricati';
  assert public.bozze_carica(false, 'tombola_voci', '[{"posizione":1,"testo":"Segreto 1","provocabile":true}]') = 1 and (select count(*) = 80 from bozze.tombola_voci), 'due volte vale una';
  assert (select vere = 80 and finte = 60 from public.prova_materiale() where cosa = 'Tombola'), 'conteggi';
  assert (select vede -> 'partita' = 'null' and vede -> 'cartella' = 'null' and (vede -> 'materiale' ->> 'provocabili')::int = 32 from public.tombola_vedi() vede), 'prima della consegna';

  -- Consegna: solo a chi è collegato, 40 eventi, stessa parte di coperte per tutti.
  update public.presenze set visto_il = now() - interval '5 minutes' where profilo_id = pg_temp.chi(7);
  perform pg_temp.regia('consegna');
  perform pg_temp.sbaglia($q$select pg_temp.regia('consegna')$q$, 'due consegne');
  perform pg_temp.sbaglia($q$select pg_temp.regia('imposta', '{"coperte":"tutte"}')$q$, 'coperte cambiate in corsa');
  assert (select count(*) = 40 and count(*) filter (where coperto) = 16 and bool_and(coperto = provocabile) from private.tombola_eventi), 'eventi in gioco';
  assert (select count(*) = 7 from private.tombola_cartelle) and not exists (select 1 from private.tombola_cartelle where profilo_id = pg_temp.chi(7)), 'solo ai presenti';
  assert (select bool_and((select count(distinct x) = 15 from unnest(eventi) x)) from private.tombola_cartelle), 'quindici eventi diversi';
  assert (select min(c) = 6 and max(c) = 6 from (select count(*) filter (where e.coperto) c from private.tombola_cartelle k, unnest(k.eventi) x join private.tombola_eventi e on e.id = x group by k.id) y), 'coperte uguali per tutti';

  -- Il segreto: di una coperta si sa solo che c'è, e la cartella è solo la propria.
  for g in 0..6 loop
    perform pg_temp.sono(g); v := public.tombola_vedi();
    assert (select count(*) = 15 and count(*) filter (where c = '{"coperta": true}') = 6 from jsonb_array_elements(v -> 'cartella' -> 'caselle') c), 'coperte senza testo né numero';
    assert not exists (select 1 from private.tombola_eventi e where e.coperto and strpos(v::text, '"' || e.testo || '"') > 0), 'testo coperto a schermo';
  end loop;
  assert v -> 'materiale' = 'null', 'materiale a un ospite';
  assert (select count(*) = 40 from public.tombola_elenco()), 'elenco comune';

  -- Segnalazioni: restano in attesa, le vede chi le manda e la regia.
  perform pg_temp.sistema();
  update private.tombola_eventi set coperto = id in (3, 17);
  perform pg_temp.sono(1);
  perform public.tombola_azione('segnala', '{"evento":1}'); perform public.tombola_azione('segnala', '{"evento":1}');
  perform pg_temp.sono(2); perform public.tombola_azione('segnala', '{"evento":1}'); perform public.tombola_azione('segnala', '{"evento":40}');
  perform pg_temp.sbaglia($q$select public.tombola_azione('segnala', '{"evento":99}')$q$, 'evento inventato');
  assert (select count(*) = 3 from public.tombola_segnalazioni) and not exists (select 1 from public.tombola_chiamate), 'in attesa';
  assert jsonb_array_length(public.tombola_vedi() -> 'segnalazioni') = 2, 'ognuno vede le sue';
  perform pg_temp.sono(0); assert jsonb_array_length(public.tombola_vedi() -> 'segnalazioni') = 3, 'la regia le vede tutte';
  perform pg_temp.regia('conferma', '{"evento":1}'); perform pg_temp.regia('rifiuta', '{"evento":40}');
  assert (select da = pg_temp.chi(1) and quante = 2 from public.tombola_chiamate), 'vale chi l''ha detto per primo';
  assert not exists (select 1 from public.tombola_segnalazioni where stato = 'attesa'), 'tutte chiuse';
  perform pg_temp.sbaglia($q$select pg_temp.chiama(1)$q$, 'chiamato due volte');
  perform pg_temp.sbaglia($q$select pg_temp.regia('conferma', '{"evento":2}')$q$, 'conferma senza segnalazione');
  perform pg_temp.sono(2); v := public.tombola_vedi();
  assert v -> 'segnalazioni' -> 0 ->> 'stato' = 'rifiutata', 'legge il rifiuto';
  perform public.tombola_azione('letta', jsonb_build_object('segnalazione', v -> 'segnalazioni' -> 0 -> 'id'));
  assert public.tombola_vedi() -> 'segnalazioni' = '[]', 'letto';
  for i in 5..9 loop perform public.tombola_azione('segnala', jsonb_build_object('evento', i)); end loop;
  perform pg_temp.sbaglia($q$select public.tombola_azione('segnala', '{"evento":10}')$q$, 'sei in attesa');
  update public.tombola_segnalazioni set stato = 'ritirata' where stato = 'attesa';

  -- Ambo a pari merito, con punti e lire a testa. Niente gacha: arriva col terno.
  perform pg_temp.sono(1); assert public.tombola_vedi() -> 'cartella' -> 'caselle' -> 2 = '{"coperta": true}', 'coperta';
  perform pg_temp.chiama(3);
  assert pg_temp.vince(1) = 'T1,T3' and pg_temp.punti(1) = 1 and pg_temp.lire(3) = 5000 and pg_temp.vince(2) is null, 'ambo in due';
  perform pg_temp.sono(1); assert public.tombola_vedi() -> 'cartella' -> 'caselle' -> 2 ->> 'testo' is not null, 'chiamata, si scopre';
  assert not exists (select 1 from public.palline where gioco = 'tombola'), 'gacha con l''ambo';
  -- T3 perde la 2: terno a T1 da solo, col suo gacha in coda.
  update private.tombola_cartelle set eventi[2] = 29 where profilo_id = pg_temp.chi(3);
  perform pg_temp.chiama(2);
  assert pg_temp.vince(2) = 'T1' and pg_temp.dopo(2) is null and pg_temp.punti(1) = 3 and pg_temp.lire(1) = 15000, 'terno';
  assert (select count(*) = 1 and bool_and(profilo_id = pg_temp.chi(1) and consegnata_il is null and motivo = 'Terno alla tombola segreta') from public.palline where gioco = 'tombola'), 'gacha in coda';
  perform pg_temp.regia('imposta', '{"gacha":false}');
  assert not exists (select 1 from public.palline where gioco = 'tombola') and not exists (select 1 from public.tombola_premi where gacha), 'gacha spenti';
  perform pg_temp.regia('imposta', '{"gacha":true}');
  -- Terno dopo il primo: metà premio di consolazione, e il gacha. A T1 non ne tocca un altro.
  perform pg_temp.chiama(4);
  assert pg_temp.vince(2) = 'T1' and pg_temp.dopo(2) = 'T3' and pg_temp.punti(3) = 2 and pg_temp.lire(3) = 10000, 'terno dopo il primo';
  assert pg_temp.vince(3) = 'T1' and pg_temp.gacha(1) = 1 and pg_temp.gacha(3) = 1 and (select array_agg(p.nome || q.livello order by p.nome) filter (where q.gacha) = '{T12,T32}' from public.tombola_premi q join public.profili p on p.id = q.profilo_id), 'un gacha a cartella';
  assert (select count(*) = 1 from jsonb_array_elements(public.tombola_vedi() -> 'premi') q where q ->> 'primo' = 'false' and q ->> 'gacha' = 'true'), 'gli schermi sanno chi è arrivato dopo';
  assert exists (select 1 from public.punti where profilo_id = pg_temp.chi(3) and motivo = 'Terno alla tombola segreta, consolazione'), 'la consolazione si legge';
  -- Col premio del terno spento il gacha resta, la consolazione no.
  perform pg_temp.regia('imposta', '{"attivi":[true,false,true,true,true]}');
  assert pg_temp.vince(2) is null and pg_temp.dopo(2) = 'T1,T3' and pg_temp.punti(1) = 4 and pg_temp.punti(3) = 1 and pg_temp.lire(3) = 5000 and pg_temp.gacha(1) + pg_temp.gacha(3) = 2, 'terno spento';
  perform pg_temp.regia('imposta', '{"attivi":[true,true,true,true,true]}');
  select id into b from public.tombola_chiamate where evento_id = 4;
  perform pg_temp.regia('annulla', jsonb_build_object('chiamata', b));
  assert pg_temp.dopo(2) is null and pg_temp.gacha(3) = 0 and pg_temp.gacha(1) = 1 and pg_temp.vince(3) is null, 'annullato il terno di T3';

  -- Annullo: tornano indietro segni, punti, lire e il gacha non consegnato. Quello consegnato resta.
  update public.palline set consegnata_il = now() where gioco = 'tombola' and profilo_id = pg_temp.chi(1);
  select id into b from public.tombola_chiamate where evento_id = 3;
  perform pg_temp.regia('annulla', jsonb_build_object('chiamata', b));
  assert pg_temp.vince(1) = 'T1' and pg_temp.vince(2) is null and pg_temp.punti(1) = 1 and pg_temp.punti(3) = 0 and pg_temp.lire(3) = 0, 'annullata: conti rifatti';
  assert (select count(*) = 1 and bool_and(profilo_id = pg_temp.chi(1)) from public.palline where gioco = 'tombola'), 'gacha tolto solo se in coda';
  perform pg_temp.sono(1); assert public.tombola_vedi() -> 'cartella' -> 'caselle' -> 2 = '{"coperta": true}', 'torna coperta';
  perform pg_temp.chiama(3);
  assert pg_temp.vince(1) = 'T1' and pg_temp.vince(2) = 'T1', 'richiamata';

  -- Chi arriva tardi: chiamate già segnate, nessun premio già fatto e niente premi degli altri.
  for i in 1..25 loop
    delete from private.tombola_cartelle where profilo_id = pg_temp.chi(8);
    perform pg_temp.sono(8); perform public.tombola_azione('avanza');
    assert (select fila < 3 from private.tombola_segni() where profilo_id = pg_temp.chi(8)), 'arriva col terno in mano';
  end loop;
  update private.tombola_cartelle set eventi = '{1,2,3,31,32,33,34,35,36,37,38,39,40,4,5}' where profilo_id = pg_temp.chi(8);
  -- Un orologio che conta solo i millisecondi non distinguerebbe la consegna dalla chiamata.
  perform pg_sleep(0.01);
  perform pg_temp.chiama(31);
  assert pg_temp.vince(2) = 'T1' and pg_temp.vince(1) = 'T1' and pg_temp.vince(3) = 'T8' and pg_temp.dopo(2) = 'T8' and pg_temp.gacha(8) = 1, 'chi arriva tardi vince solo da lì in poi';
  delete from private.tombola_cartelle where profilo_id = pg_temp.chi(8); delete from public.tombola_premi where profilo_id = pg_temp.chi(8);

  -- Cinquina e tombola.
  for i in 4..15 loop perform pg_temp.chiama(i); end loop;
  assert pg_temp.vince(4) = 'T1' and pg_temp.vince(5) = 'T1' and pg_temp.punti(1) = 16 and pg_temp.lire(1) = 80000, 'tombola';
  assert (select chiamata_id = (select id from public.tombola_chiamate where evento_id = 15) from public.tombola_premi where livello = 5), 'con l''ultima';
  -- Tutti i premi dopo il primo: metà ciascuno, punti per eccesso (1, 1, 2, 2, 3), una volta per livello.
  for i in 16..30 loop perform pg_temp.chiama(i); end loop;
  assert pg_temp.vince(5) = 'T1' and pg_temp.dopo(5) = 'T2' and pg_temp.punti(2) = 9 and pg_temp.lire(2) = 40000
    and (select array_agg(punti order by riferimento) = '{1,1,2,2,3}' from public.punti where gioco = 'tombola' and profilo_id = pg_temp.chi(2)) and pg_temp.gacha(2) = 1 and pg_temp.punti(1) = 16, 'consolazione';
  perform pg_temp.regia('imposta', '{"punti":[0,2,3,4,10]}'); assert pg_temp.punti(2) = 10 and pg_temp.dopo(5) = 'T2', 'la metà segue i valori impostati';
  perform pg_temp.regia('imposta', '{"punti":[1,2,3,4,6]}');
  -- Annullata l'ultima del primo, la tombola passa a chi l'aveva fatta dopo.
  select id into b from public.tombola_chiamate where evento_id = 15 and annullata_il is null;
  perform pg_temp.regia('annulla', jsonb_build_object('chiamata', b));
  assert pg_temp.vince(5) = 'T2' and pg_temp.dopo(5) is null and pg_temp.punti(2) = 12 and pg_temp.lire(2) = 55000, 'passa al secondo';
  perform pg_temp.chiama(15);
  assert pg_temp.vince(5) = 'T2' and pg_temp.dopo(5) = 'T1' and pg_temp.punti(1) = 13 and pg_temp.lire(1) = 65000, 'e il primo diventa secondo';
  for i in 16..30 loop perform pg_temp.regia('annulla', (select jsonb_build_object('chiamata', c.id) from public.tombola_chiamate c where c.evento_id = i and c.annullata_il is null)); end loop;
  assert pg_temp.vince(5) = 'T1' and pg_temp.punti(1) = 16 and pg_temp.punti(2) = 0 and pg_temp.gacha(2) = 0, 'come prima';
  -- Punti cambiati e livello spento: si rifanno anche quelli già dati.
  perform pg_temp.regia('imposta', '{"punti":[0,2,3,4,10],"attivi":[true,true,false,true,true],"lire":[5000,10000,15000,0,30000]}');
  assert pg_temp.punti(1) = 16 and pg_temp.lire(1) = 45000 and pg_temp.vince(3) is null, 'regole cambiate';
  perform pg_temp.regia('imposta', '{"punti":[1,2,3,4,6],"attivi":[true,true,true,true,true],"lire":[5000,10000,15000,20000,30000]}');

  -- Azzera: via tutto, meno il gacha già consegnato.
  perform pg_temp.regia('azzera');
  assert (select count(*) from private.tombola_cartelle) + (select count(*) from public.tombola_chiamate) + (select count(*) from public.tombola_segnalazioni) + (select count(*) from public.tombola_premi)
    + (select count(*) from public.punti where gioco = 'tombola') + (select count(*) from public.lire where riferimento like 'tombola:%') = 0 and not exists (select 1 from public.tombola_partita), 'azzerata';

  -- Senza cartella piena niente tombola: vicino alla mezzanotte e dopo si va avanti, chiude solo la regia.
  perform pg_temp.presenti(1, 3); perform pg_temp.regia('consegna'); perform pg_temp.sistema();
  for i in 1..14 loop perform pg_temp.chiama(i); end loop;
  foreach v in array array['"10 minutes"', '"3 minutes"', '"-1 hours"']::jsonb[] loop
    update public.serata set mezzanotte = now() + (v #>> '{}')::interval; perform pg_temp.sono(1); perform public.tombola_azione('avanza');
    assert (select chiusa_il is null from public.tombola_partita) and pg_temp.vince(5) is null, 'chiusa da sola';
  end loop;
  perform pg_temp.regia('chiudi'); assert pg_temp.vince(5) is null and pg_temp.dopo(5) is null and pg_temp.punti(1) = 10, 'chiusa con 14 caselle su 15: niente tombola';
  perform pg_temp.sbaglia($q$select pg_temp.chiama(15)$q$, 'chiama a tombola chiusa');
  perform pg_temp.regia('riapri'); perform pg_temp.chiama(15); assert pg_temp.vince(5) = 'T1', 'riaperta, si fa davvero';
  update public.serata set mezzanotte = now() + interval '5 hours';

  -- Tutte coperte, o nessuna.
  perform pg_temp.regia('azzera'); perform pg_temp.regia('imposta', '{"coperte":"tutte","eventi":20}'); perform pg_temp.regia('consegna');
  assert (select count(*) = 20 and bool_and(coperto) from private.tombola_eventi), 'tutte coperte';
  perform pg_temp.regia('azzera'); perform pg_temp.regia('imposta', '{"coperte":"provocabili","eventi":40}');

  -- Modalità test: eventi finti, poi la festa torna identica.
  perform pg_temp.regia('consegna'); perform pg_temp.sistema(); perform pg_temp.chiama(1); perform pg_temp.chiama(2);
  perform pg_temp.sono(2); perform public.tombola_azione('segnala', '{"evento":20}');
  select string_agg(md5(t::text), ',') into prima from (select jsonb_agg(x order by x.id) t from public.tombola_chiamate x union all select jsonb_agg(x order by x.id) from private.tombola_cartelle x
    union all select jsonb_agg(x order by x.id) from public.tombola_premi x union all select jsonb_agg(x order by x.id) from public.tombola_segnalazioni x union all select jsonb_agg(x order by x.id) from private.tombola_eventi x
    union all select jsonb_agg(x) from public.tombola_partita x union all select jsonb_agg(x order by x.id) from public.punti x) y;
  perform pg_temp.sono(0); perform public.prova_regia('accendi');
  assert public.tombola_vedi() -> 'partita' = 'null' and (public.tombola_vedi() -> 'materiale' ->> 'eventi')::int = 60, 'in prova si riparte';
  perform pg_temp.regia('consegna');
  assert (select bool_and(testo like 'Evento di prova%') from public.tombola_elenco()), 'eventi veri in prova';
  perform public.prova_regia('azzera'); assert not exists (select 1 from public.tombola_partita), 'azzera';
  perform public.prova_regia('spegni');
  assert prima = (select string_agg(md5(t::text), ',') from (select jsonb_agg(x order by x.id) t from public.tombola_chiamate x union all select jsonb_agg(x order by x.id) from private.tombola_cartelle x
    union all select jsonb_agg(x order by x.id) from public.tombola_premi x union all select jsonb_agg(x order by x.id) from public.tombola_segnalazioni x union all select jsonb_agg(x order by x.id) from private.tombola_eventi x
    union all select jsonb_agg(x) from public.tombola_partita x union all select jsonb_agg(x order by x.id) from public.punti x) y), 'la festa torna com''era';
  perform pg_temp.chiama(4); assert (select count(*) = 3 from public.tombola_chiamate), 'e si continua';
end $$;

-- Permessi: dal telefono si passa solo dalle porte pubbliche.
select pg_temp.sono(2);
set role authenticated;
do $$
declare t text;
begin
  foreach t in array array['private.tombola_eventi', 'private.tombola_cartelle', 'bozze.tombola_voci', 'bozze_test.tombola_voci', 'materiale.tombola_voci'] loop
    begin execute 'select 1 from ' || t; raise 'leggibile: %', t using errcode = 'assert_failure'; exception when insufficient_privilege then null; end;
  end loop;
  begin perform private.tombola_chiama(5, null); assert false, 'chiama chiamabile'; exception when insufficient_privilege then null; end;
  begin insert into public.tombola_chiamate (evento_id, testo, quante) values (5, 'x', 1); assert false, 'chiamate scrivibili'; exception when insufficient_privilege then null; end;
  assert (select bool_and(profilo_id = (select auth.uid())) and count(*) > 0 from public.tombola_segnalazioni), 'solo le proprie segnalazioni';
end $$;
reset role;
set role anon;
do $$ begin
  begin perform public.tombola_vedi(); assert false, 'anon legge'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('app.uid', '00000000-0000-0000-0000-0000000000ff', false);
do $$ begin assert public.tombola_vedi() is null and not exists (select 1 from public.tombola_elenco()), 'un estraneo vede qualcosa'; end $$;
\echo TOMBOLA OK
