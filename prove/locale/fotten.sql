-- Torneo di Fotten: calendario, risultati, punti, permessi e modalità test.
insert into auth.users select ('00000000-0000-0000-0000-0000000000' || (50 + g))::uuid from generate_series(0, 11) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-0000000000' || (50 + g))::uuid, 'Fòtten ' || g, 'f' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 11) g;
insert into public.gadget (id, nome, etichetta, serie) select g, 'Gadget finto ' || g, 'Finto ' || g, 1 + g % 4 from generate_series(1, 18) g on conflict do nothing;
create function pg_temp.chi(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || (50 + g))::uuid $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.chi(g)::text, false) $$;
create function pg_temp.primi(n int, da int default 0) returns jsonb language sql as $$ select jsonb_agg(pg_temp.chi(g)) from generate_series(da, da + n - 1) g $$;
create function pg_temp.regia(azione text, valori jsonb default '{}') returns void language sql as $$ select pg_temp.sono(0); select public.fotten_regia(azione, valori) $$;
create function pg_temp.adesso() returns public.fotten_incontri language sql as $$ select i from public.fotten_incontri i join public.fotten_stato s on s.incontro_id = i.id $$;
create function pg_temp.sbaglia(comando text, perche text) returns void language plpgsql as $$
begin
  begin execute comando; exception when raise_exception then return; end;
  raise 'doveva fallire: %', perche using errcode = 'assert_failure';
end $$;
create function pg_temp.dati(i public.fotten_incontri, vince uuid, partita uuid default gen_random_uuid()) returns jsonb language sql as $$
  select jsonb_build_object('partita', partita, 'incontro', i.id, 'tentativo', i.tentativo, 'finita_il', now(), 'modo', 'versus', 'squadre', false, 'durata_s', 91.4, 'arena', 'finta',
    'partecipanti', (select jsonb_agg(jsonb_build_object('id', p, 'tipo', 'giocatore', 'lato', l, 'esito', case when vince is null then 'pari' when vince = p then 'vinto' else 'perso' end,
      'round', case when vince = p then 2 else 1 end, 'lottatore', 'tizio', 'lottatore_nome', 'Tizio')) from (values (i.a, 0), (i.b, 1)) x(p, l))) $$;
-- I gacha della prima vittoria, di chi sono.
create function pg_temp.prime() returns text language sql as $$ select string_agg(p.nome, ',' order by p.nome) from public.palline g join public.profili p on p.id = g.profilo_id where g.gioco = 'fotten' and g.riferimento = 'prima:' || p.id $$;
create function pg_temp.nome(chi uuid) returns text language sql as $$ select nome from public.profili where id = chi $$;

do $$
declare n int; k int; i public.fotten_incontri; v jsonb; attesi int; doppi int; fila int; libera uuid;
begin
  assert (select count(distinct sigla) = 12 and bool_and(sigla ~ '^[A-Z0-9]{2,8}$') from public.profili where slug like 'f%'), 'sigle';
  assert (select sigla from public.profili where slug = 'f1') = 'FOTTEN1', 'sigla senza accenti';
  perform pg_temp.sono(1); perform public.sigla_salva(pg_temp.chi(1), ' pippo ');
  assert (select sigla from public.profili where slug = 'f1') = 'PIPPO', 'sigla cambiata';
  perform pg_temp.sbaglia(format('select public.sigla_salva(%L, %L)', pg_temp.chi(1), 'FOTTEN2'), 'sigla presa');
  perform pg_temp.sbaglia(format('select public.sigla_salva(%L, %L)', pg_temp.chi(2), 'ZZZ'), 'sigla di un altro');
  perform pg_temp.sbaglia($q$select public.fotten_regia('tabellone')$q$, 'un ospite comanda');

  -- Ognuno fa i suoi incontri, senza coppie ripetute quando si può, e in fila nessuno gioca due volte se si è in tanti.
  for n in 2..12 loop
    delete from public.fotten_incontri;
    perform pg_temp.regia('calendario', jsonb_build_object('chi', pg_temp.primi(n), 'a_testa', 5));
    attesi := ceil(n * 5 / 2.0);
    assert (select count(*) from public.fotten_incontri) = attesi, format('%s persone: %s incontri', n, (select count(*) from public.fotten_incontri));
    assert (select min(q) = 5 and max(q) <= 5 + n % 2 from (select count(*) q from (select a x from public.fotten_incontri union all select b from public.fotten_incontri) z group by x) y), n || ': a testa';
    select count(*) - count(distinct (least(a, b), greatest(a, b))) into doppi from public.fotten_incontri;
    if n >= 7 then assert doppi = 0, n || ': coppie ripetute ' || doppi; end if;
    select count(*) into fila from (select a, b, lag(a) over w pa, lag(b) over w pb from public.fotten_incontri window w as (order by ordine)) z where a in (pa, pb) or b in (pa, pb);
    if n >= 8 then assert fila <= 1, n || ': di fila ' || fila; end if;
  end loop;

  -- Dieci persone, si gioca.
  delete from public.fotten_incontri;
  perform pg_temp.regia('calendario', jsonb_build_object('chi', pg_temp.primi(10), 'a_testa', 5));
  i := pg_temp.adesso();
  assert i.ordine = (select min(ordine) from public.fotten_incontri), 'chiama il primo';
  perform set_config('app.uid', i.a::text, false);
  perform pg_temp.sbaglia(format('select public.fotten_pronto(%L, %L)', i.id, 'telefono'), 'pronto fuori onda');
  update public.serata set modulo = 'fotten';
  perform public.fotten_pronto(i.id, 'telefono');
  assert (select fase from public.fotten_stato) = 'tabellone', 'uno solo non basta';
  perform set_config('app.uid', i.b::text, false); perform public.fotten_pronto(i.id, 'controller');
  assert (select fase from public.fotten_stato) = 'gioco', 'in due si parte';
  perform pg_temp.sono(11);
  perform pg_temp.sbaglia(format('select public.fotten_risultato(%L)', pg_temp.dati(i, i.a)), 'un ospite scrive il risultato');
  perform pg_temp.sono(0);
  perform pg_temp.sbaglia(format('select public.fotten_regia(%L, %L)', 'salta', jsonb_build_object('id', i.id)), 'salta in corsa');

  -- Lo stesso risultato due volte vale una.
  v := pg_temp.dati(i, i.a); perform public.fotten_risultato(v); perform public.fotten_risultato(v);
  assert (select stato = 'fatto' and vincitore = i.a and round_a = 2 and round_b = 1 and not a_mano from public.fotten_incontri x where x.id = i.id), 'risultato';
  assert (select count(*) from public.fotten_partite) = 1 and (select count(*) from public.fotten_partecipanti) = 2, 'una partita';
  assert (select sum(punti) = 4 and count(*) = 1 from public.punti where gioco = 'fotten'), 'vittoria 2-1, quattro punti';
  assert pg_temp.prime() = pg_temp.nome(i.a) and (select consegnata_il is null from public.palline where gioco = 'fotten'), 'prima vittoria, un gacha in coda';
  perform public.fotten_avanza(); assert (select fase = 'gioco' and torna_il is not null from public.fotten_stato), 'prima si guarda';
  update public.fotten_stato set torna_il = now() - interval '1 s'; perform public.fotten_avanza();
  assert (select fase = 'tabellone' and incontro_id <> i.id from public.fotten_stato), 'poi il prossimo';

  -- Correzioni: pareggio, l'altro, da rigiocare.
  perform pg_temp.regia('risultato', jsonb_build_object('id', i.id, 'vincitore', null));
  assert (select sum(punti) = 4 and count(*) = 2 from public.punti where gioco = 'fotten'), 'pareggio, due a testa';
  assert pg_temp.prime() is null, 'senza vittoria il gacha chiuso se ne va';
  perform pg_temp.regia('risultato', jsonb_build_object('id', i.id, 'vincitore', i.b));
  assert (select sum(punti) = 5 and max(profilo_id::text) = i.b::text from public.punti where gioco = 'fotten') and (select round_a = 0 and round_b = 2 from public.fotten_incontri x where x.id = i.id), 'a mano 2-0, cinque punti';
  perform pg_temp.regia('risultato', jsonb_build_object('id', i.id, 'vincitore', i.b, 'stretta', true));
  assert (select sum(punti) = 4 and max(profilo_id::text) = i.b::text from public.punti where gioco = 'fotten') and (select round_a = 1 and round_b = 2 from public.fotten_incontri x where x.id = i.id), 'a mano 2-1, quattro punti';
  assert pg_temp.prime() = pg_temp.nome(i.b), 'il gacha passa a chi ha vinto davvero';
  perform pg_temp.regia('rigioca', jsonb_build_object('id', i.id));
  assert pg_temp.prime() is null, 'annullato, il gacha sparisce';
  assert not exists (select 1 from public.punti where gioco = 'fotten') and (pg_temp.adesso()).id = i.id and (pg_temp.adesso()).tentativo = 2, 'da rigiocare';
  -- Un risultato del tentativo di prima non vale più per il torneo.
  perform public.fotten_risultato(pg_temp.dati(i, i.a));
  assert (pg_temp.adesso()).stato = 'da_fare' and (select count(*) from public.fotten_partite) = 2, 'tentativo vecchio';

  -- Se la regia manda in onda altro l'incontro resta da fare; il risultato arrivato tardi vale lo stesso.
  i := pg_temp.adesso();
  perform pg_temp.regia('via'); assert (select fase from public.fotten_stato) = 'gioco', 'via';
  update public.serata set modulo = 'classifica';
  assert (select fase = 'tabellone' and incontro_id = i.id and stanza is null from public.fotten_stato), 'pausa';
  perform public.fotten_risultato(pg_temp.dati(i, i.b));
  assert (select stato = 'fatto' and vincitore = i.b from public.fotten_incontri x where x.id = i.id) and (pg_temp.adesso()).id <> i.id, 'risultato in ritardo';

  -- Si salta, si rimette per primo, si cambia chi gioca, si aggiunge una finale.
  i := pg_temp.adesso(); perform pg_temp.regia('salta', jsonb_build_object('id', i.id));
  assert (pg_temp.adesso()).id <> i.id, 'saltato'; perform pg_temp.regia('primo', jsonb_build_object('id', i.id)); assert (pg_temp.adesso()).id = i.id, 'primo';
  perform pg_temp.regia('cambia', jsonb_build_object('id', i.id, 'a', pg_temp.chi(10), 'b', pg_temp.chi(11))); assert (pg_temp.adesso()).a = pg_temp.chi(10), 'cambia';
  perform pg_temp.regia('aggiungi', jsonb_build_object('a', pg_temp.chi(0), 'b', pg_temp.chi(1))); assert (select count(*) from public.fotten_incontri) = 26, 'finale';

  -- Rifare il calendario tiene i fatti: uno se ne va, due arrivano tardi.
  perform pg_temp.regia('calendario', jsonb_build_object('chi', pg_temp.primi(11, 1), 'a_testa', 4));
  assert (select count(*) from public.fotten_incontri where stato = 'fatto') = 1, 'i fatti restano';
  assert not exists (select 1 from public.fotten_incontri where stato = 'da_fare' and pg_temp.chi(0) in (a, b)), 'chi è uscito non gioca';
  assert (select min(q) >= 4 and max(q) <= 5 from (select x, count(*) q from (select a x from public.fotten_incontri union all select b from public.fotten_incontri) z where x <> pg_temp.chi(0) group by x) y), 'pari dopo il rifacimento';

  -- Partita libera e caciara: si contano le statistiche, mai i punti. Chi non è iscritto resta ospite.
  select count(*) into k from public.punti where gioco = 'fotten';
  perform pg_temp.regia('libera'); assert (select s.libera and fase = 'gioco' from public.fotten_stato s) and (select modulo from public.serata) = 'fotten', 'libera';
  libera := gen_random_uuid();
  perform public.fotten_risultato(jsonb_build_object('partita', libera, 'incontro', null, 'tentativo', null, 'modo', 'caciara', 'squadre', true, 'partecipanti', jsonb_build_array(
    jsonb_build_object('id', pg_temp.chi(3), 'tipo', 'giocatore', 'lato', 0, 'esito', 'vinto', 'round', 1, 'lottatore', 'x', 'lottatore_nome', 'X'),
    jsonb_build_object('id', gen_random_uuid(), 'tipo', 'giocatore', 'lato', 1, 'esito', 'perso', 'round', 0, 'lottatore', 'y'),
    jsonb_build_object('id', null, 'tipo', 'bot', 'lato', 2, 'esito', 'perso', 'round', 0, 'lottatore', 'z'))));
  assert (select count(*) from public.punti where gioco = 'fotten') = k and (select count(*) from public.fotten_partecipanti where partita_id = libera and profilo_id is null) = 2, 'libera senza punti';
  perform pg_temp.regia('tabellone'); assert (select not s.libera and incontro_id is not null from public.fotten_stato s), 'di nuovo torneo';

  -- Punti cambiati a torneo iniziato: si rifanno.
  perform pg_temp.regia('imposta', '{"punti_vittoria_stretta": 7, "volume": 55}'); assert (select max(punti) from public.punti where gioco = 'fotten') = 7, 'punti rifatti';
  assert (select volume from public.fotten_stato) = 55, 'volume'; perform pg_temp.regia('imposta', '{"punti_vittoria_stretta": 4}');

  -- Uno a persona anche con più vittorie; già aperto resta; quello del torneo è un altro.
  i := pg_temp.adesso(); select vincitore into libera from public.fotten_incontri where stato = 'fatto' limit 1;
  perform pg_temp.regia('aggiungi', jsonb_build_object('a', libera, 'b', pg_temp.chi(case when libera = pg_temp.chi(1) then 2 else 1 end)));
  perform pg_temp.regia('risultato', jsonb_build_object('id', (select id from public.fotten_incontri order by ordine desc limit 1), 'vincitore', libera));
  assert (select count(*) = 1 from public.palline where gioco = 'fotten') and pg_temp.prime() = pg_temp.nome(libera), 'uno solo a persona';
  perform pg_temp.regia('gacha', jsonb_build_object('chi', libera)); perform pg_temp.sbaglia(format('select pg_temp.regia(%L, %L)', 'gacha', jsonb_build_object('chi', libera)), 'gacha del torneo due volte');
  assert (select count(*) = 2 from public.palline where gioco = 'fotten' and profilo_id = libera), 'più quello del torneo';
  update public.palline set consegnata_il = now() where gioco = 'fotten';
  perform set_config('app.uid', libera::text, false); perform public.pallina_apri((select id from public.palline where riferimento = 'prima:' || libera));
  for n in 1..2 loop perform pg_temp.regia('rigioca', jsonb_build_object('id', (select id from public.fotten_incontri where stato = 'fatto' limit 1))); end loop;
  assert not exists (select 1 from public.fotten_incontri where stato = 'fatto') and pg_temp.prime() = pg_temp.nome(libera), 'già aperto, resta';

  -- Controller: ognuno vede il suo, la regia tutti.
  perform pg_temp.sono(3); v := public.fotten_accesso(); assert v ->> 'pad' ~ '^[0-9a-f]{16}$' and v -> 'giocatori' = 'null', 'il mio controller';
  perform pg_temp.sono(0); assert jsonb_array_length(public.fotten_accesso() -> 'giocatori') = (select count(*) from public.profili), 'tutti i controller';
  perform public.fotten_tv_dice('ABCD', 'lotta', true, false); assert (select stanza from public.fotten_stato) = 'ABCD' and (select not suono from public.fotten_tv), 'la TV parla';

  perform pg_temp.regia('indirizzo', '{"url": " https://esempio.test/gioco?x=1 "}');
  assert public.fotten_accesso() ->> 'indirizzo' = 'https://esempio.test/gioco/' and (select ricarica = 1 and stanza is null from public.fotten_stato), 'indirizzo';
  perform pg_temp.sbaglia($q$select public.fotten_regia('indirizzo', '{"url": "javascript:alert(1)"}')$q$, 'indirizzo strano');
  perform pg_temp.regia('indirizzo', '{"url": ""}'); assert public.fotten_accesso() -> 'indirizzo' = 'null', 'indirizzo tolto';

  -- Modalità test: il torneo della festa torna com'era, e si riparte dal suo prossimo incontro.
  i := pg_temp.adesso(); select count(*) into k from public.fotten_incontri;
  perform public.prova_regia('accendi');
  assert not exists (select 1 from public.fotten_incontri) and (select incontro_id is null from public.fotten_stato), 'test pulito';
  perform pg_temp.regia('calendario', jsonb_build_object('chi', pg_temp.primi(4), 'a_testa', 3)); assert (select count(*) from public.fotten_incontri) = 6, 'girone di test';
  perform public.prova_regia('azzera'); assert not exists (select 1 from public.fotten_incontri), 'azzera';
  perform public.prova_regia('spegni');
  assert (select count(*) from public.fotten_incontri) = k and (pg_temp.adesso()).id = i.id, 'torneo della festa tornato';
end $$;

-- Permessi veri, con il ruolo dei telefoni.
select pg_temp.sono(2);
set role authenticated;
do $$
begin
  assert (select count(*) from public.fotten_incontri) > 0 and (select count(*) from public.fotten_tv) = 0, 'cosa legge un ospite';
  begin update public.fotten_stato set volume = 1; assert false, 'un ospite scrive'; exception when insufficient_privilege then null; end;
  begin perform 1 from private.fotten_pad; assert false, 'un ospite legge i controller'; exception when insufficient_privilege then null; end;
  begin perform private.fotten_tabellone(); assert false, 'funzione interna'; exception when insufficient_privilege then null; end;
end $$;
reset role;
