-- Medico dello Squizz: chi scrive nel registro, chi lo legge, i rimedi e il tempo per leggere la domanda. Materiale finto.
insert into auth.users select ('00000000-0000-0000-0000-00000000008' || g)::uuid from generate_series(0, 2) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000008' || g)::uuid, 'D' || g, 'd' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 2) g;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', '00000000-0000-0000-0000-00000000008' || g, false) $$;
create function pg_temp.rifiuta(comando text) returns boolean language plpgsql as $$ begin execute comando; return false; exception when raise_exception then return true; end $$;
create function pg_temp.scrive(dove text default 'telefono', round int default 1) returns int language plpgsql as $$
declare prima int;
begin
  select count(*) into prima from private.diagnosi_righe;
  perform public.diagnosi_scrivi(dove, jsonb_build_array(jsonb_build_object('tipo', 'domanda', 'round', round, 'dati', '{"arriva": 200}'::jsonb)));
  return (select count(*) from private.diagnosi_righe) - prima;
end $$;

do $$
declare
  s public.diagnosi_stato;
  j jsonb;
  da text;
  quale bigint;
begin
  -- ---------- acceso e spento
  perform pg_temp.sono(1);
  assert pg_temp.scrive() = 0, 'col registro spento non si scrive';
  assert pg_temp.rifiuta($q$select public.diagnosi_regia('accendi')$q$) and pg_temp.rifiuta($q$select public.diagnosi_vedi(5)$q$) and pg_temp.rifiuta($q$select public.diagnosi_referto('{}')$q$), 'un ospite comanda';
  perform public.diagnosi_io(true); perform public.diagnosi_io(true);
  assert (select persone = array['00000000-0000-0000-0000-000000000081'::uuid] and not acceso from public.diagnosi_stato), 'acceso solo per sé, una volta';
  assert pg_temp.scrive() = 1, 'chi l''ha acceso scrive';
  perform pg_temp.sono(2);
  assert pg_temp.scrive() = 0, 'gli altri no';
  perform pg_temp.sono(0);
  assert pg_temp.scrive('tv') = 1, 'la TV sì, i suoi tempi servono';
  assert (select schermo = 'tv' from private.diagnosi_righe order by id desc limit 1), 'e si riconosce';
  perform public.diagnosi_regia('accendi');
  perform pg_temp.sono(2);
  assert pg_temp.scrive('tv', 2) = 1, 'acceso per tutti';
  assert (select schermo = 'telefono' from private.diagnosi_righe order by id desc limit 1), 'un ospite non si spaccia per la TV';
  perform public.diagnosi_scrivi('telefono', (select jsonb_agg(jsonb_build_object('tipo', 'errore', 'dati', '{"dice": "x"}'::jsonb)) from generate_series(1, 60)));
  assert (select count(*) = 40 from private.diagnosi_righe where tipo = 'errore'), 'al massimo 40 righe per volta';
  begin perform public.diagnosi_scrivi('telefono', jsonb_build_array(jsonb_build_object('tipo', 'errore', 'dati', jsonb_build_object('dice', (select string_agg(md5(g::text), '') from generate_series(1, 200) g))))); assert false, 'riga troppo grande';
  exception when check_violation then null; end;

  -- ---------- cosa vede la regia
  perform pg_temp.sono(0);
  j := public.diagnosi_vedi(10);
  assert jsonb_array_length(j -> 'domande') = 2 and jsonb_array_length(j -> 'righe') = 3 and jsonb_array_length(j -> 'errori') = 20, 'righe, domande ed errori';
  assert jsonb_array_length(public.diagnosi_vedi(1) -> 'righe') = 1, 'solo le ultime domande';

  -- ---------- rimedi
  perform public.diagnosi_regia('rimedio', '{"nome": "fitto", "chi": ["*"]}');
  select rimedi #>> '{fitto,*}' into da from public.diagnosi_stato;
  assert da::timestamptz between clock_timestamp() - interval '5 seconds' and clock_timestamp(), 'da quando';
  perform pg_sleep(0.01);
  perform public.diagnosi_regia('rimedio', '{"nome": "fitto", "chi": ["*", "00000000-0000-0000-0000-000000000081"]}');
  assert (select rimedi #>> '{fitto,*}' = da and rimedi -> 'fitto' ? '00000000-0000-0000-0000-000000000081' from public.diagnosi_stato), 'riacceso tiene l''ora di prima';
  perform public.diagnosi_regia('rimedio', '{"nome": "ricollega", "chi": ["*"]}');
  select rimedi #>> '{ricollega,*}' into da from public.diagnosi_stato; perform pg_sleep(0.01);
  perform public.diagnosi_regia('rimedio', '{"nome": "ricollega", "chi": ["*"]}');
  assert (select rimedi #>> '{ricollega,*}' > da from public.diagnosi_stato), 'ricollega si può ripetere';
  assert pg_temp.rifiuta($q$select public.diagnosi_regia('rimedio', '{"nome": "spegni_tutto", "chi": ["*"]}')$q$), 'solo i rimedi conosciuti';
  perform public.diagnosi_regia('togli', '{"nome": "fitto"}');
  assert (select not rimedi ? 'fitto' and rimedi ? 'ricollega' from public.diagnosi_stato), 'se ne toglie uno';
  perform public.diagnosi_regia('lettura', '{"secondi": 4}');
  begin perform public.diagnosi_regia('lettura', '{"secondi": 9}'); assert false, 'troppo tempo'; exception when check_violation then null; end;

  -- ---------- la domanda si apre col tempo nuovo, e "togli" lo rimette com'era
  insert into bozze.squizz_domande (anno, posizione, domanda, giusta, plausibile, ignorante, goliardica) select 1993, p, 'FINTA ' || p, 'A', 'B', 'C', 'D' from generate_series(1, 3) p on conflict do nothing;
  perform public.squizz_regia('avvia', '{"anno": 1993}'); perform public.squizz_avanza();
  assert (select extract(epoch from inizia_il - clock_timestamp()) between 3.5 and 4.05 from public.squizz_round order by id desc limit 1), 'quattro secondi per leggere';
  perform public.squizz_regia('azzera', '{"anno": 1993}');
  perform public.diagnosi_regia('togli');
  assert (select rimedi = '{}' from public.diagnosi_stato) and (select lettura_s = 2.5 from public.squizz_stato), 'tolto tutto';
  perform public.squizz_regia('avvia', '{"anno": 1993}'); perform public.squizz_avanza();
  assert (select extract(epoch from inizia_il - clock_timestamp()) between 2 and 2.55 from public.squizz_round order by id desc limit 1), 'come prima';
  perform public.squizz_regia('azzera', '{"anno": 1993}');

  -- ---------- referti
  quale := public.diagnosi_referto('{"causa": "rete", "frase": "Prova", "numeri": {"a": 1}}');
  perform public.diagnosi_referto(jsonb_build_object('id', quale, 'spiegazione', 'Detto dal modello', 'modello', 'finto'));
  assert (select causa = 'rete' and spiegazione = 'Detto dal modello' and numeri = '{"a": 1}' from public.diagnosi_referti where id = quale), 'il modello aggiunge, non cancella';

  -- ---------- spento da tutti, anche da chi l'aveva acceso da sé; e la modalità test non lo tocca
  perform public.diagnosi_regia('spegni');
  select * into s from public.diagnosi_stato;
  assert not s.acceso and s.persone = '{}', 'spento per tutti';
  perform pg_temp.sono(1); assert pg_temp.scrive() = 0, 'spento vuol dire spento';
  perform pg_temp.sono(0);
  perform public.diagnosi_regia('accendi'); perform public.prova_regia('accendi');
  perform public.orologio_regia('imposta', '{"quando": "2026-12-31T23:00"}');
  assert (select acceso from public.diagnosi_stato) and (select max(creato_il) between clock_timestamp() - interval '1 minute' and clock_timestamp() from private.diagnosi_righe), 'il registro resta, con l''ora vera';
  perform public.prova_regia('spegni');
  assert (select acceso from public.diagnosi_stato) and (select count(*) > 0 from public.diagnosi_referti), 'e resta anche dopo';
  perform public.diagnosi_regia('pulisci');
  assert not exists (select 1 from private.diagnosi_righe) and not exists (select 1 from public.diagnosi_referti), 'pulito';
end $$;

-- Dalla rete: niente ad anon, il registro non si legge direttamente.
do $$ begin
  assert not has_function_privilege('anon', 'public.diagnosi_scrivi(text, jsonb)', 'execute') and not has_table_privilege('anon', 'public.diagnosi_stato', 'select'), 'anon fuori';
  assert not has_table_privilege('authenticated', 'private.diagnosi_righe', 'select') and not has_table_privilege('authenticated', 'public.diagnosi_stato', 'update'), 'solo dalle funzioni';
end $$;
