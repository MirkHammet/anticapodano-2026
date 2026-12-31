-- Avatar da donna: chi lo segna, cosa succede all'avatar vecchio, chi può farlo. Nomi inventati.
insert into auth.users select ('00000000-0000-0000-0000-00000000007' || g)::uuid from generate_series(0, 9) g;
create function pg_temp.id(g int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000007' || g)::uuid $$;
create function pg_temp.iscrivi(g int, nome text, slug text, ruolo text default 'ospite') returns void language sql as $$ insert into public.profili (id, nome, slug, ruolo) values (pg_temp.id(g), nome, slug, ruolo) $$;
create function pg_temp.sono(g int) returns void language sql as $$ select set_config('app.uid', pg_temp.id(g)::text, false) $$;
create function pg_temp.rifiuta(comando text) returns boolean language plpgsql as $$ begin execute comando; return false; exception when raise_exception then return true; end $$;
create function pg_temp.donna(g int) returns boolean language sql as $$ select donna from public.profili where id = pg_temp.id(g) $$;
create function pg_temp.modello(g int) returns boolean language sql as $$ select exists (select 1 from public.avatar_modelli where profilo_id = pg_temp.id(g)) $$;

do $$
declare prima timestamptz;
begin
  perform pg_temp.iscrivi(0, 'Regia', 'regia', 'staff'), pg_temp.iscrivi(1, 'Fiorella', 'fiorella'), pg_temp.iscrivi(2, 'Fiorello', 'fiorello'), pg_temp.iscrivi(3, 'Carlo (Zucca)', 'carlo-zucca'), pg_temp.iscrivi(4, 'Fiorella B', 'fiorella-b');
  assert pg_temp.donna(1) is null, 'senza elenco non si segna nessuno';
  perform pg_temp.sono(0);
  insert into public.facce (profilo_id, faccia, avatar) select pg_temp.id(g), 'data:image/png;base64,AAAA', 'data:image/png;base64,BBBB' from generate_series(1, 3) g;
  update public.profili set faccia_il = '2026-12-30' where id in (pg_temp.id(1), pg_temp.id(2), pg_temp.id(3));
  perform public.avatar_salva(pg_temp.id(g), '{}') from generate_series(1, 3) g;
  -- La regia decide prima dell'elenco: vince lei.
  perform public.avatar_donna(pg_temp.id(4), false);

  assert private.avatar_donne('fiorella, zucca,Ines%') = 2, 'segna chi c''è già, col nome o col soprannome';
  assert pg_temp.donna(1) and pg_temp.donna(3) and pg_temp.donna(2) is null and pg_temp.donna(4) is false, 'parole intere, e la regia resta';
  assert not pg_temp.modello(1) and pg_temp.modello(2), 'si rifà solo l''avatar di chi cambia';
  assert (select faccia_il <> '2026-12-30' from public.profili where id = pg_temp.id(1)) and (select faccia_il = '2026-12-30' from public.profili where id = pg_temp.id(2)), 'gli schermi lo sanno';
  assert (select avatar is not null from public.facce where profilo_id = pg_temp.id(1)), 'intanto resta l''immagine di prima';

  -- Chi arriva dopo, scritto in ogni modo.
  perform pg_temp.iscrivi(5, 'Inés', 'ines'), pg_temp.iscrivi(6, 'Inesita', 'inesita'), pg_temp.iscrivi(7, 'Zoe Inesse', 'zoe-inesse'), pg_temp.iscrivi(8, 'Martines', 'martines');
  assert pg_temp.donna(5) and pg_temp.donna(6) and pg_temp.donna(7) and pg_temp.donna(8) is null, 'il finale è libero, l''inizio no';

  -- La regia corregge; dire la stessa cosa due volte non butta l'avatar nuovo.
  perform public.avatar_donna(pg_temp.id(2), true); assert pg_temp.donna(2) and not pg_temp.modello(2), 'un tocco';
  perform public.avatar_salva(pg_temp.id(2), '{}'), public.avatar_donna(pg_temp.id(2), true); assert pg_temp.modello(2), 'due tocchi uguali';
  perform public.avatar_donna(pg_temp.id(2), false); assert not pg_temp.donna(2) and not pg_temp.modello(2), 'e si torna indietro';
  assert private.avatar_donne('fiorell%') = 0 and pg_temp.donna(2) is false, 'l''elenco non scavalca la regia';

  perform pg_temp.sono(1);
  assert pg_temp.rifiuta(format('select public.avatar_donna(%L, false)', pg_temp.id(1))), 'un ospite no';
  assert not has_function_privilege('authenticated', 'private.avatar_donne(text)', 'execute') and not has_function_privilege('authenticated', 'private.nome_da_donna(text)', 'execute') and not has_function_privilege('anon', 'public.avatar_donna(uuid, boolean)', 'execute'), 'permessi';
end $$;
