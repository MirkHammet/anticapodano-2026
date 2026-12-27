-- Note di Mirko sui wireframe: promemoria tra una domanda e l'altra, gacha già vinti all'Antinatale, copie fisse, facce e immagini.
-- Non cancella nessun dato. Le istruzioni "delete" qui sotto sono dentro le funzioni della regia, come prima.

-- ================================================================== promemoria della mezzanotte durante lo Squizz

alter table public.squizz_stato add column promemoria_il timestamptz;
comment on column public.squizz_stato.promemoria_il is 'Da quando la TV mostra il promemoria della mezzanotte: la domanda dopo aspetta che finisca.';

-- La TV chiede il posto per un promemoria. Null = c'è una domanda aperta, riprova. Altrimenti l'ora da cui mostrarlo:
-- quando finisce la pausa sull'esito, e la prossima domanda slitta di altrettanto.
create function private.squizz_promemoria(durata_s real) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s public.squizz_stato;
  da timestamptz;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  select * into s from public.squizz_stato where id = 1 for update;
  if exists (select 1 from public.squizz_round where stato = 'aperto') then return null; end if;
  -- Due TV aperte, o una chiamata ripetuta dalla rete: vale il promemoria già fissato.
  if s.promemoria_il + make_interval(secs => durata_s) > clock_timestamp() then return s.promemoria_il; end if;
  da := greatest(clock_timestamp(), case when s.attivo then s.prossimo_il end);
  update public.squizz_stato set promemoria_il = da,
    prossimo_il = case when s.attivo then da + make_interval(secs => durata_s) else prossimo_il end where id = 1;
  return da;
end;
$$;
create function public.squizz_promemoria(durata_s real) returns timestamptz
language sql set search_path = '' as $$ select private.squizz_promemoria(least(20, greatest(1, durata_s))); $$;

-- ================================================================== gacha già vinti all'Antinatale

-- Chi ha vinto cosa si carica a parte: i nomi degli invitati non stanno nel repository.
create table public.antinatale_gacha (
  gadget_id smallint primary key references public.gadget (id),
  di text not null,
  profilo_id uuid references public.profili (id) on delete set null
);
create index antinatale_gacha_profilo_idx on public.antinatale_gacha (profilo_id);
comment on table public.antinatale_gacha is 'Pezzi vinti all''Antinatale: "di" è il nome in forma slug, profilo_id il profilo di oggi. Stanno negli album ma non tra quelli in palio.';

create or replace view private.urna as
select g.id as gadget_id, v.oro
from public.gadget g
cross join lateral (values (false, g.copie), (true, g.copie_oro)) v(oro, copie)
cross join lateral generate_series(1, v.copie
  - (select count(*) from public.palline p where p.gadget_id = g.id and p.oro = v.oro and p.gioco <> 'antinatale')::int
  - (select count(*) from public.asta_lotti l where l.gadget_id = g.id and l.oro = v.oro and l.stato in ('aperto', 'sospeso'))::int);

-- Collega i pezzi di una persona al suo profilo, o li sposta se era quello sbagliato.
create function private.antinatale_collega(chi text, a uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.antinatale_gacha set profilo_id = a where di = chi;
  insert into public.palline as p (profilo_id, gioco, motivo, riferimento, gadget_id, oro, vinta_il, aperta_il)
  select a, 'antinatale', 'Vinto all''Antinatale', 'pezzo:' || x.gadget_id, x.gadget_id, false, '2026-12-19 23:00+01', '2026-12-19 23:00+01'
  from public.antinatale_gacha x where x.di = chi
  on conflict (gioco, riferimento) do update set profilo_id = excluded.profilo_id where p.profilo_id <> excluded.profilo_id;
end;
$$;

create function private.antinatale_ritorno() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.antinatale_gacha where di = new.slug and profilo_id is null) then
    perform private.antinatale_collega(new.slug, new.id);
  end if;
  return null;
end;
$$;
create trigger antinatale_ritorno after insert on public.profili for each row execute function private.antinatale_ritorno();

-- ================================================================== immagini dei gacha, facce e avatar

create table public.gadget_immagini (
  gadget_id smallint references public.gadget (id),
  oro boolean not null,
  immagine text not null check (immagine ~ '^data:image/(png|webp|jpeg);base64,' and char_length(immagine) <= 120000),
  primary key (gadget_id, oro)
);

-- Le foto restano qui, visibili solo agli invitati. Cambiano di rado: "faccia_il" dice agli schermi quando rileggerle.
create table public.facce (
  profilo_id uuid primary key references public.profili (id) on delete cascade,
  faccia text not null check (faccia ~ '^data:image/(png|webp|jpeg);base64,' and char_length(faccia) <= 150000),
  avatar text check (avatar ~ '^data:image/(png|webp|jpeg);base64,' and char_length(avatar) <= 200000),
  aggiornata_il timestamptz not null default clock_timestamp()
);
alter table public.profili add column faccia_il timestamptz;
comment on column public.profili.faccia_il is 'Ultimo cambio di faccia o avatar: la diretta avvisa con questa data, senza spedire le immagini a tutti.';

-- Ognuno la sua, la regia quella di chiunque. Una foto nuova butta l'avatar vecchio.
create function private.faccia_salva(chi uuid, foto text, avatar text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (private.e_staff() or (private.e_membro() and chi = (select auth.uid()))) then raise exception 'Questa faccia non è tua'; end if;
  if foto is not null then
    insert into public.facce as f (profilo_id, faccia, avatar) values (chi, foto, faccia_salva.avatar)
    on conflict (profilo_id) do update set faccia = excluded.faccia, avatar = excluded.avatar, aggiornata_il = clock_timestamp();
  else
    update public.facce f set avatar = faccia_salva.avatar, aggiornata_il = clock_timestamp() where f.profilo_id = chi;
    if not found then raise exception 'Prima serve la foto'; end if;
  end if;
  update public.profili set faccia_il = clock_timestamp() where id = chi;
end;
$$;
create function public.faccia_salva(chi uuid, foto text default null, avatar text default null) returns void
language sql set search_path = '' as $$ select private.faccia_salva(chi, foto, avatar); $$;

-- ================================================================== comandi e messaggi

create or replace function private.pallina_apri(pallina bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.palline;
  u record;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  select * into p from public.palline where id = pallina and profilo_id = (select auth.uid()) for update;
  if not found then raise exception 'Questo gacha non è tuo'; end if;
  if p.aperta_il is not null then return; end if;
  if clock_timestamp() < p.vinta_il then raise exception 'Un attimo di pazienza'; end if;
  select * into u from private.pesca(p.serie);
  if not found then raise exception 'I pezzi sono finiti, chiedi alla regia'; end if;
  update public.palline set gadget_id = u.gadget_id, oro = u.oro, aperta_il = clock_timestamp() where id = p.id;
end;
$$;

-- Le copie non si cambiano più da qui: sono quelle stampate, decise prima della serata.
create or replace function private.gacha_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  chi uuid;
  n bigint := (valori ->> 'pallina')::bigint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.gacha_stato where id = 1 for update;
  if azione = 'dai' then
    for chi in select x::uuid from jsonb_array_elements_text(valori -> 'chi') x loop
      if private.pallina_dai(chi, 'regia', coalesce(nullif(valori ->> 'motivo', ''), 'Regalo della regia'), (valori ->> 'richiesta') || ':' || chi) is null then
        raise exception 'I pezzi rimasti non bastano';
      end if;
    end loop;
  elsif azione = 'togli' then
    -- Il pezzo torna nell'urna.
    delete from public.palline where id = n and gioco <> 'antinatale';
  elsif azione = 'sposta' then
    update public.palline set profilo_id = (valori ->> 'a')::uuid where id = n;
    update public.scambi set stato = 'ritirato' where stato = 'proposto' and n in (da_pallina, a_pallina);
  elsif azione = 'anno' then
    perform private.palline_anno((valori ->> 'anno')::int, false);
  elsif azione = 'podio' then
    -- Una a testa ai primi tre della classifica generale.
    if exists (select 1 from public.palline where gioco = 'podio') then raise exception 'Il podio è già stato premiato'; end if;
    perform private.pallina_dai(c.profilo_id, 'podio', 'Podio finale', 'posto:' || c.o)
    from (select k.profilo_id, row_number() over (order by k.totale desc, k.nome) as o from public.classifica k where k.totale > 0) c where c.o <= 3;
  elsif azione = 'antinatale' then
    perform private.antinatale_collega(valori ->> 'di', (valori ->> 'a')::uuid);
  elsif azione = 'immagini' then
    -- Chiavi: "4" è il modello 4, "4f" la sua versione foil.
    insert into public.gadget_immagini (gadget_id, oro, immagine) select rtrim(k, 'f')::smallint, k like '%f', v from jsonb_each_text(valori) x(k, v)
    on conflict (gadget_id, oro) do update set immagine = excluded.immagine;
  elsif azione = 'automatico' then
    update public.gacha_stato set automatici = array_remove(automatici, valori ->> 'gioco')
      || case when (valori ->> 'attivo')::boolean then array[valori ->> 'gioco'] else '{}'::text[] end where id = 1;
  elsif azione = 'azzera' then
    -- I pezzi dell'Antinatale restano, e tornano a chi li aveva prima degli scambi.
    delete from public.palline where gioco <> 'antinatale';
    update public.scambi set stato = 'ritirato' where stato = 'proposto';
    update public.palline p set profilo_id = x.profilo_id from public.antinatale_gacha x
    where p.riferimento = 'pezzo:' || x.gadget_id and p.gioco = 'antinatale' and x.profilo_id is not null and p.profilo_id <> x.profilo_id;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Chi è al verde e poi perde punti non finisce sotto zero: ora le lire si vedono sempre sul telefono.
create or replace view public.portafogli with (security_invoker = true) as
select p.id as profilo_id, p.nome,
       greatest(0, s.lire_base
        + s.lire_per_punto * greatest(0, (select coalesce(sum(x.punti), 0) from public.punti x where x.profilo_id = p.id))
        + (select coalesce(sum(x.lire), 0) from public.lire x where x.profilo_id = p.id)
        - (select coalesce(sum(x.offerta), 0) from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto'))::int as lire,
       exists (select 1 from public.asta_lotti x where x.migliore = p.id and x.stato = 'venduto') as ha_vinto
from public.profili p cross join public.asta_stato s;

-- ================================================================== permessi

do $$
declare t text; f record;
begin
  foreach t in array array['antinatale_gacha', 'gadget_immagini', 'facce'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "membri leggono" on public.%I for select to authenticated using ((select private.e_membro()))', t);
  end loop;
  for f in select p.oid::regprocedure as firma, p.proname as nome from pg_catalog.pg_proc p
           join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname in ('squizz_promemoria', 'antinatale_collega', 'antinatale_ritorno', 'faccia_salva') loop
    execute format('revoke all on function %s from public, anon', f.firma);
    if f.nome in ('squizz_promemoria', 'faccia_salva') then execute format('grant execute on function %s to authenticated', f.firma); end if;
  end loop;
end $$;
