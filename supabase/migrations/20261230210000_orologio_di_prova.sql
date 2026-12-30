-- Orologio di prova: in modalità test la regia sceglie data e ora, e tutta la festa (schermi e database) le segue da lì.
-- E gli eventi del cambio anno reggono doppi tocchi, ricariche, salti indietro e la mezzanotte. Nessun dato viene cancellato.

-- ================================================================== l'ora della festa

alter table public.serata add column ora_scarto_ms bigint not null default 0,
  add constraint serata_orologio_solo_in_prova check (prova or ora_scarto_ms = 0);
comment on column public.serata.ora_scarto_ms is 'Millisecondi tra l''ora simulata e quella vera. Zero fuori dalla modalità test. Si cambia solo con orologio_regia().';

-- L'ora che vedono i giochi. Fuori dalla modalità test è clock_timestamp() e basta. public.ora() resta quella vera: gli schermi ci misurano il proprio orologio.
create function private.adesso() returns timestamptz
language sql volatile security definer set search_path = '' as $$
  select clock_timestamp() + coalesce((select s.ora_scarto_ms from public.serata s where s.id = 1 and s.prova), 0) * interval '1 millisecond';
$$;
revoke all on function private.adesso() from public, anon;
grant execute on function private.adesso() to authenticated, service_role;

-- Qui l'ora resta vera: accessi, facce, avatar, copia della festa, e "aggiornato_il", con cui gli schermi scartano i messaggi vecchi.
create function private.tabelle_ora_vera() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.profili', 'public.serata', 'public.facce', 'public.avatar_modelli', 'private.festa_salvata', 'private.ingressi'];
$$;
revoke all on function private.tabelle_ora_vera() from public, anon, authenticated;

do $$
declare
  f oid;
  d record;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.prosrc like '%clock_timestamp()%'
             and p.proname not in ('adesso', 'tocca_aggiornato_il', 'faccia_salva', 'avatar_salva', 'ingresso_usa') loop
    execute replace(pg_get_functiondef(f), 'clock_timestamp()', 'private.adesso()');
  end loop;
  for d in select a.attrelid::regclass as tabella, a.attname as colonna, pg_get_expr(x.adbin, x.adrelid) as valore
           from pg_attrdef x join pg_attribute a on a.attrelid = x.adrelid and a.attnum = x.adnum
           join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private') and pg_get_expr(x.adbin, x.adrelid) ~ '\m(now|clock_timestamp)\(\)'
             and not n.nspname || '.' || c.relname = any (private.tabelle_ora_vera()) loop
    execute format('alter table %s alter column %I set default %s', d.tabella, d.colonna, regexp_replace(d.valore, '\m(now|clock_timestamp)\(\)', 'private.adesso()'));
  end loop;
end $$;

-- ================================================================== spostare l'orologio

-- Gli orari già scritti si spostano insieme all'orologio: una domanda aperta ha gli stessi secondi di prima, un gacha vinto tre minuti fa resta di tre minuti fa.
-- Cambia solo la distanza dalla mezzanotte. Così un salto non fa scadere tutto insieme e, all'indietro, non lascia niente bloccato nel futuro.
create function private.orologio_sposta(nuovo bigint) returns void
language plpgsql set search_path = '' as $$
declare
  vecchio bigint;
  d interval;
  t record;
begin
  select ora_scarto_ms into vecchio from public.serata where id = 1 for update;
  if vecchio = nuovo then return; end if;
  d := (nuovo - vecchio) * interval '1 millisecond';
  for t in select c.oid::regclass as nome, string_agg(format('%1$I = %1$I + $1', a.attname), ', ') as cambi
           from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace join pg_catalog.pg_attribute a on a.attrelid = c.oid
           where n.nspname in ('public', 'private') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.atttypid = 'timestamptz'::regtype
             and not n.nspname || '.' || c.relname = any (private.tabelle_ora_vera())
           group by c.oid loop
    execute format('update %s set %s where true', t.nome, t.cambi) using d;
  end loop;
  -- Tornando indietro un promemoria già visto deve ricomparire.
  update public.squizz_stato set promemoria_il = null, promemoria_min = null where id = 1;
  update public.serata set ora_scarto_ms = nuovo, annuncio_scade_il = annuncio_scade_il + d where id = 1;
end;
$$;

create function private.orologio_regia(azione text, valori jsonb) returns public.serata
language plpgsql security definer set search_path = '' as $$
declare
  s public.serata;
  verso timestamptz;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  -- Stesso ordine della catena, così un passo che parte adesso e il salto non si bloccano a vicenda.
  perform 1 from public.scaletta where id = 1 for update;
  perform 1 from public.anni_stato where id = 1 for update;
  perform 1 from public.squizz_stato where id = 1 for update;
  select * into s from public.serata where id = 1 for update;
  if not s.prova then raise exception 'L''orologio si cambia solo in modalità test'; end if;
  if azione = 'imposta' then
    -- Data e ora come si leggono sul tablet, sempre italiane.
    verso := (valori ->> 'quando')::timestamp at time zone 'Europe/Rome';
  elsif azione = 'salta' then
    -- Secondi dalla mezzanotte della festa: negativi prima, positivi dopo.
    verso := s.mezzanotte + make_interval(secs => (valori ->> 'secondi')::int);
  elsif azione <> 'vera' then
    raise exception 'Comando sconosciuto';
  end if;
  if azione <> 'vera' and (verso is null or verso not between '1990-01-01' and '2100-01-01') then raise exception 'Scegli data e ora'; end if;
  perform private.orologio_sposta(case when azione = 'vera' then 0 else (extract(epoch from verso - clock_timestamp()) * 1000)::bigint end);
  select * into s from public.serata where id = 1;
  return s;
end;
$$;
comment on function private.orologio_regia is 'imposta {quando} | salta {secondi} dalla mezzanotte | vera. Solo in modalità test.';
create function public.orologio_regia(azione text, valori jsonb default '{}') returns public.serata
language sql set search_path = '' as $$ select private.orologio_regia(azione, valori); $$;
revoke all on function private.orologio_sposta(bigint) from public, anon, authenticated;
revoke all on function private.orologio_regia(text, jsonb), public.orologio_regia(text, jsonb) from public, anon;
grant execute on function private.orologio_regia(text, jsonb), public.orologio_regia(text, jsonb) to authenticated;

-- Spegnere o ricominciare la prova rimette l'ora vera, prima di toccare qualsiasi dato.
do $$
declare
  prima text := pg_get_functiondef('private.prova_regia(text)'::regprocedure);
  dopo text := replace(prima, 'annuncio = null, annuncio_scade_il = null where id = 1;', 'annuncio = null, annuncio_scade_il = null where id = 1;
  perform private.orologio_sposta(0);');
begin
  if dopo = prima then raise exception 'prova_regia è cambiata: controllare l''orologio'; end if;
  execute dopo;
end $$;

-- ================================================================== mezzanotte: niente parte sotto il gran finale

-- L'ultimo minuto e i primi tre dell'anno nuovo prendono tutti gli schermi (inFinale() nei client, stessi tempi). `margine_s` guarda più avanti.
create function private.in_finale(margine_s int default 0) returns boolean
language sql volatile set search_path = '' as $$
  select s.finale_attivo and x.ora >= s.mezzanotte - make_interval(secs => 60 + margine_s) and x.ora < s.mezzanotte + interval '3 minutes'
  from public.serata s, (select private.adesso() as ora) x where s.id = 1;
$$;
-- La TV sta dicendo chi ha vinto l'anno appena lasciato: dieci secondi, come in CambioAnno.tsx.
create function private.premio_in_scena() returns boolean
language sql volatile set search_path = '' as $$
  select exists (select 1 from public.palline p, (select private.adesso() as ora) x where p.gioco = 'anno' and p.vinta_il <= x.ora and p.vinta_il > x.ora - interval '10 seconds');
$$;
revoke all on function private.in_finale(int), private.premio_in_scena() from public, anon, authenticated;

do $$
declare
  prima text;
  dopo text;
begin
  -- Una domanda si apre solo se finisce prima dell'ultimo minuto (lettura, tempo, 5 secondi in più dei prezzi, tolleranza), e mai sotto il premio dell'anno.
  prima := pg_get_functiondef('private.squizz_avanza()'::regprocedure);
  dopo := replace(prima, 'elsif s.attivo and s.anno is not null and ora >= coalesce(s.prossimo_il, ora) then',
    'elsif s.attivo and s.anno is not null and ora >= coalesce(s.prossimo_il, ora) and not private.in_finale(s.tempo_s + 9) and not private.premio_in_scena() then');
  if dopo = prima then raise exception 'squizz_avanza è cambiata: controllare il finale'; end if;
  execute dopo;
  -- La catena aspetta che il finale lasci gli schermi.
  prima := pg_get_functiondef('private.scaletta_avanza()'::regprocedure);
  dopo := replace(prima, 'if not found or not s.attiva then return; end if;', 'if not found or not s.attiva or private.in_finale() then return; end if;');
  if dopo = prima then raise exception 'scaletta_avanza è cambiata: controllare il finale'; end if;
  execute dopo;
end $$;

-- ================================================================== doppi avvii

create or replace function private.scaletta_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.scaletta;
  a smallint := (valori ->> 'anno')::smallint;
  ok boolean := true;
  viva boolean;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.scaletta where id = 1 for update;
  -- In onda c'è davvero l'attività della catena.
  viva := s.attiva and (select modulo from public.serata where id = 1) = s.passi[s.passo];
  if azione = 'via' then
    -- Doppio tocco, o due tablet: quell'anno sta già andando.
    if viva and s.anno = a then return; end if;
    update public.scaletta set anno = a, passo = 1, attiva = true where id = 1;
    ok := private.scaletta_vai(1);
  elsif azione = 'avanti' then
    -- "da" è il passo che si stava guardando: se intanto la catena è andata avanti da sola non se ne salta un altro.
    if valori ? 'da' and ((valori ->> 'da')::int, a) is distinct from (s.passo::int, s.anno) then return; end if;
    ok := private.scaletta_vai(s.passo + 1);
  elsif azione = 'riprendi' then
    if viva then return; end if;
    -- Ripresa prima che la catena si accorga dell'interruzione: vale come interrotta, se no la presentazione ripartirebbe da capo.
    update public.scaletta set attiva = false where id = 1;
    -- Se quella interrotta era già finita si va alla prossima.
    ok := private.scaletta_vai(s.passo + private.scaletta_finito(s.passi[s.passo], s.anno)::int);
  elsif azione = 'vai' then
    ok := private.scaletta_vai((valori ->> 'passo')::int);
  elsif azione = 'ferma' then
    update public.scaletta set attiva = false, finito_il = null, prossimo_il = null where id = 1;
  elsif azione = 'da_sola' then
    -- Riaccesa quando l'attività è già finita: si riparte subito.
    update public.scaletta set da_sola = (valori ->> 'si')::boolean where id = 1;
  elsif azione = 'passi' then
    -- L'attività in onda resta quella, anche se cambia di posto.
    update public.scaletta x set passi = n.passi, passo = coalesce(array_position(n.passi, s.passi[s.passo]), 1),
      attiva = s.attiva and s.passi[s.passo] = any (n.passi), finito_il = null, prossimo_il = null
    from (select array(select jsonb_array_elements_text(valori -> 'passi')) as passi) n where x.id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
  if not ok then raise exception 'Per quest''anno non resta altro'; end if;
end;
$$;

create or replace function private.anni_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.anni_stato;
  quale smallint := (valori ->> 'anno')::smallint;
  prima smallint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into a from public.anni_stato where id = 1 for update;
  if azione = 'avvia' then
    select min(ordine) into prima from bozze.anni_schede where anno = quale;
    if prima is null then raise exception 'Questo anno non ha ancora pagine'; end if;
    -- Doppio tocco: è appena partito, o aspetta che la TV dica chi ha vinto l'anno prima. Ripartire farebbe perdere l'apertura.
    if a.anno = quale and a.pagina = prima and not a.pausa and a.inizia_il > private.adesso() - interval '3 seconds'
       and exists (select 1 from public.serata where id = 1 and modulo = 'anni' and anno = quale) then return; end if;
    update public.anni_stato set anno = quale, pausa = false, inizia_il = private.adesso(), pagina = prima where id = 1;
    update public.serata set modulo = 'anni', anno = quale where id = 1;
  elsif azione = 'vai' then
    -- "da" è la pagina che si stava guardando: TV e tablet insieme non saltano due pagine.
    if quale is distinct from a.anno and quale is not null then return; end if;
    -- "auto" = la TV, a tempo scaduto: l'ora la guarda anche il server, perché la TV può avere dati di un attimo prima. L'apertura dura 7 secondi (APERTURA_S).
    if coalesce((valori ->> 'auto')::boolean, false)
       and (a.pausa or private.adesso() < a.inizia_il + make_interval(secs => case a.pagina when 0 then 7 else a.durata_s end) - interval '0.5 seconds') then return; end if;
    update public.anni_stato set pagina = (valori ->> 'a')::smallint, inizia_il = private.adesso()
    where id = 1 and pagina = (valori ->> 'da')::smallint
      and exists (select 1 from bozze.anni_schede s where s.anno = anni_stato.anno and s.ordine = (valori ->> 'a')::smallint);
  elsif azione = 'pausa' then
    update public.anni_stato set pausa = (valori ->> 'pausa')::boolean, inizia_il = private.adesso() where id = 1;
  elsif azione = 'durata' then
    update public.anni_stato set durata_s = (valori ->> 'secondi')::smallint where id = 1;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Entrando e uscendo dal test anche la presentazione degli anni riparte da vuota: prima restava quella della prova.
create or replace function private.scaletta_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.scaletta set anno = null, passo = 1, attiva = false, finito_il = null, prossimo_il = null where id = 1;
  update public.anni_stato set anno = null, pagina = 0, pausa = false where id = 1;
  return null;
end;
$$;

-- ================================================================== promemoria durante lo Squizz

-- Il server ricorda quale ha già messo in scena: una TV ricaricata in quel momento non lo ripete.
alter table public.squizz_stato add column promemoria_min smallint;
drop function public.squizz_promemoria(real);
drop function private.squizz_promemoria(real);
create function private.squizz_promemoria(durata_s real, minuti int) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s public.squizz_stato;
  da timestamptz;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.squizz_stato where id = 1 for update;
  if exists (select 1 from public.squizz_round where stato = 'aperto') then return null; end if;
  -- Due TV aperte, o una chiamata ripetuta dalla rete: vale il promemoria già fissato. Tra uno e l'altro passano almeno cinque minuti.
  if s.promemoria_il + make_interval(secs => durata_s) > private.adesso()
     or (s.promemoria_min = minuti and s.promemoria_il > private.adesso() - interval '4 minutes') then return s.promemoria_il; end if;
  da := greatest(private.adesso(), case when s.attivo then s.prossimo_il end);
  update public.squizz_stato set promemoria_il = da, promemoria_min = minuti,
    prossimo_il = case when s.attivo then da + make_interval(secs => durata_s) else prossimo_il end where id = 1;
  return da;
end;
$$;
create function public.squizz_promemoria(durata_s real, minuti int default null) returns timestamptz
language sql set search_path = '' as $$ select private.squizz_promemoria(least(20, greatest(1, durata_s)), minuti); $$;
revoke all on function private.squizz_promemoria(real, int), public.squizz_promemoria(real, int) from public, anon;
grant execute on function private.squizz_promemoria(real, int), public.squizz_promemoria(real, int) to authenticated;
