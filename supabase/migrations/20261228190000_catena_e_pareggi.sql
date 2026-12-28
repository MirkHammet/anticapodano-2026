-- Catena dell'anno (da un'attività all'altra senza buchi) e icone alla pari: si rivota. Nessun dato viene cancellato.

-- ================================================================== catena dell'anno

create table public.scaletta (
  id smallint primary key default 1 check (id = 1),
  anno smallint check (anno between 1989 and 2000),
  -- Id dei moduli, nell'ordine in cui vanno in onda.
  passi text[] not null default '{anni,squizz,icone,classifica}' check (cardinality(passi) between 1 and 10),
  passo smallint not null default 1,
  attiva boolean not null default false,
  -- Vero: finita un'attività parte la prossima. Falso: aspetta "Avanti".
  da_sola boolean not null default true,
  -- Quando si è vista la fine del passo in onda, e quando parte il prossimo.
  finito_il timestamptz,
  prossimo_il timestamptz
);
insert into public.scaletta (id) values (1);
alter table public.scaletta enable row level security;
revoke all on public.scaletta from public, anon, authenticated;
grant select on public.scaletta to authenticated;
create policy "la regia legge la catena" on public.scaletta for select to authenticated using ((select private.e_staff()));

-- Vero se l'attività di quell'anno è arrivata in fondo. Ruota, asta, missioni e classifica finiscono solo con "Avanti".
create function private.scaletta_finito(quale text, quando smallint) returns boolean
language sql stable set search_path = '' as $$
  select case quale
    when 'anni' then exists (select 1 from public.anni_stato a where a.anno = quando and not a.pausa
      and a.pagina = (select max(x.ordine) from bozze.anni_schede x where x.anno = quando)
      and clock_timestamp() > a.inizia_il + make_interval(secs => a.durata_s))
    when 'squizz' then exists (select 1 from public.squizz_stato s where s.anno = quando and not s.attivo and s.prossimo_il is null)
      and not exists (select 1 from public.squizz_round r where r.stato = 'aperto')
    when 'icone' then exists (select 1 from public.icone_stato i where i.anno = quando and not i.attivo)
      and exists (select 1 from public.icone_scontri c where c.anno = quando and c.stato = 'chiuso') and not exists (select 1 from public.icone_scontri c where c.stato = 'aperto')
    else false end;
$$;

-- Manda in onda il passo n; se quell'anno non ha materiale passa a quello dopo. Falso se non resta niente.
create function private.scaletta_vai(n int) returns boolean
language plpgsql set search_path = '' as $$
declare
  s public.scaletta;
  m text;
  dati jsonb;
begin
  select * into s from public.scaletta where id = 1;
  dati := jsonb_build_object('anno', s.anno);
  while n between 1 and cardinality(s.passi) loop
    m := s.passi[n];
    begin
      if m = 'anni' then
        -- Interrotta a metà riprende dalla pagina dov'era.
        if exists (select 1 from public.anni_stato a where a.anno = s.anno and a.pagina > 0) and not private.scaletta_finito('anni', s.anno) and s.passo = n and not s.attiva then
          update public.anni_stato set pausa = false, inizia_il = clock_timestamp() where id = 1;
        else perform private.anni_regia('avvia', dati); end if;
      elsif m = 'squizz' then perform private.squizz_regia('avvia', dati);
      elsif m = 'icone' then perform private.icone_regia('avvia', dati);
      end if;
      update public.serata set modulo = m, anno = s.anno where id = 1 and (modulo <> m or anno is distinct from s.anno);
      update public.scaletta set passo = n, attiva = true, finito_il = null, prossimo_il = null where id = 1;
      return true;
    exception when raise_exception then
      n := n + 1;
    end;
  end loop;
  return false;
end;
$$;

-- Guarda se l'attività in onda è finita e fa partire la prossima. La chiama la TV; se tace, la regia.
create function private.scaletta_avanza() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.scaletta;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.scaletta where id = 1 for update skip locked;
  if not found or not s.attiva then return; end if;
  -- La regia ha mandato in onda altro: la catena si mette da parte e si riprende quando si vuole.
  if (select modulo from public.serata where id = 1) <> s.passi[s.passo] then
    update public.scaletta set attiva = false, finito_il = null, prossimo_il = null where id = 1;
    return;
  end if;
  if not private.scaletta_finito(s.passi[s.passo], s.anno) then
    update public.scaletta set finito_il = null, prossimo_il = null where id = 1 and finito_il is not null;
  elsif s.finito_il is null then
    -- Il tempo di leggere: la classifica dell'anno dello Squizz ha più pagine.
    update public.scaletta set finito_il = clock_timestamp(),
      prossimo_il = clock_timestamp() + make_interval(secs => case s.passi[s.passo] when 'squizz' then 28 else 5 end) where id = 1;
  elsif s.da_sola and clock_timestamp() >= s.prossimo_il then
    if not private.scaletta_vai(s.passo + 1) then update public.scaletta set attiva = false where id = 1; end if;
  end if;
end;
$$;
create function public.scaletta_avanza() returns void language sql set search_path = '' as $$ select private.scaletta_avanza(); $$;

create function private.scaletta_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.scaletta;
  a smallint := (valori ->> 'anno')::smallint;
  ok boolean := true;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.scaletta where id = 1 for update;
  if azione = 'via' then
    update public.scaletta set anno = a, passo = 1, attiva = true where id = 1;
    ok := private.scaletta_vai(1);
  elsif azione = 'avanti' then
    ok := private.scaletta_vai(s.passo + 1);
  elsif azione = 'riprendi' then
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
create function public.scaletta_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.scaletta_regia(azione, valori); $$;

create function private.scaletta_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.scaletta set anno = null, passo = 1, attiva = false, finito_il = null, prossimo_il = null where id = 1;
  return null;
end;
$$;
create trigger scaletta_prova after update of prova on public.serata
for each row when (old.prova <> new.prova) execute function private.scaletta_prova();

revoke all on function private.scaletta_finito(text, smallint), private.scaletta_vai(int), private.scaletta_prova() from public, anon, authenticated;
revoke all on function private.scaletta_avanza(), private.scaletta_regia(text, jsonb), public.scaletta_avanza(), public.scaletta_regia(text, jsonb) from public, anon;
grant execute on function private.scaletta_avanza(), private.scaletta_regia(text, jsonb), public.scaletta_avanza(), public.scaletta_regia(text, jsonb) to authenticated;
alter publication supabase_realtime add table public.scaletta;

-- ================================================================== icone alla pari: si rivota (regola di Mirko)

alter table public.icone_scontri drop constraint icone_scontri_stato_check,
  add constraint icone_scontri_stato_check check (stato in ('aperto', 'chiuso', 'pari', 'annullato'));

-- Alla pari non vince nessuno: lo scontro resta 'pari' e icone_apri rimette sul ring le stesse due, perché guarda solo quelli chiusi.
create or replace function private.icone_chiudi(c public.icone_scontri) returns void
language plpgsql set search_path = '' as $$
declare
  uno int; due int; v int; prima int; serie int;
begin
  select count(*) filter (where scelta = 1), count(*) filter (where scelta = 2) into uno, due from private.icone_voti where scontro_id = c.id;
  if uno = due then
    update public.icone_scontri set stato = 'pari', voti_a = uno, voti_b = due, pari = true where id = c.id;
    update public.icone_stato set prossimo_il = clock_timestamp() + interval '6 seconds' where id = 1;
    return;
  end if;
  select campione, di_fila into prima, serie from public.icone_scontri where stato = 'chiuso' order by id desc limit 1;
  v := ((case when uno > due then c.a else c.b end) ->> 'id')::int;
  update public.icone_scontri set stato = 'chiuso', voti_a = uno, voti_b = due, pari = false, vince = v,
    campione = case when c.fase = 'campione' or prima is null then v else prima end,
    di_fila = case when prima is null then 1 when c.fase = 'sfidanti' then serie when v = prima then serie + 1 else 1 end
  where id = c.id;
  update public.icone_stato set prossimo_il = clock_timestamp() + make_interval(secs => esito_s) where id = 1;
end;
$$;

-- "Rifai lo scontro" dopo un pareggio: vale l'ultimo che si è visto, non quello chiuso prima.
create or replace function private.icone_ultimo() returns public.icone_scontri
language sql stable set search_path = '' as $$ select * from public.icone_scontri where stato in ('chiuso', 'pari') order by id desc limit 1; $$;
revoke all on function private.icone_ultimo() from public, anon, authenticated;
do $$
declare
  prima text := pg_get_functiondef('private.icone_regia(text, jsonb)'::regprocedure);
  dopo text := replace(prima, 'select * into c from public.icone_scontri where stato = ''chiuso'' order by id desc limit 1', 'c := private.icone_ultimo()');
begin
  if dopo = prima then raise exception 'icone_regia è cambiata: controllare rifai'; end if;
  execute dopo;
end $$;
