-- Comandi dei suoni della TV: chi può cambiarli e quali valori sono ammessi.
insert into auth.users select ('00000000-0000-0000-0000-00000000005' || g)::uuid from generate_series(0, 1) g;
insert into public.profili (id, nome, slug, ruolo)
select ('00000000-0000-0000-0000-00000000005' || g)::uuid, 'S' || g, 's' || g, case when g = 0 then 'staff' else 'ospite' end from generate_series(0, 1) g;
do $$ begin
  assert (select modo = 'auto' and effetti and generale = 100 and volume = 50 from public.musica_stato), 'chi aveva già i comandi li ritrova, con gli effetti accesi a volume pieno';
end $$;
set role authenticated;
select set_config('app.uid', '00000000-0000-0000-0000-000000000050', false);
do $$
declare m text;
begin
  foreach m in array '{ferma,soundtrack,auto,soundtrack}'::text[] loop
    update public.musica_stato set modo = m where id = 1; assert found and (select modo = m from public.musica_stato), 'la regia sceglie ' || m;
  end loop;
  update public.musica_stato set effetti = false, generale = 0 where id = 1; assert found, 'la regia comanda effetti e volume';
  begin update public.musica_stato set modo = 'altro' where id = 1; assert false, 'modo inventato'; exception when check_violation then null; end;
  begin update public.musica_stato set generale = 101 where id = 1; assert false, 'volume oltre 100'; exception when check_violation then null; end;
  begin update public.musica_stato set generale = -1 where id = 1; assert false, 'volume sotto zero'; exception when check_violation then null; end;
  begin update public.musica_stato set id = 1 where id = 1; assert false, 'colonna non concessa'; exception when insufficient_privilege then null; end;
end $$;
select set_config('app.uid', '00000000-0000-0000-0000-000000000051', false);
do $$ begin
  assert not exists (select 1 from public.musica_stato), 'un ospite non vede i comandi';
  update public.musica_stato set effetti = true, generale = 100, modo = 'ferma' where id = 1; assert not found, 'un ospite non li cambia';
end $$;
reset role;
set role anon;
do $$ begin perform 1 from public.musica_stato; assert false, 'anon legge'; exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin assert (select modo = 'soundtrack' and not effetti and generale = 0 from public.musica_stato), 'resta ciò che ha scelto la regia'; end $$;
\echo SUONI OK
