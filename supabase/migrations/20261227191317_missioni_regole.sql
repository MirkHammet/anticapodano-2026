-- Missioni, regole votate da Mirko: due sgamate in tutto, chiusura solo a mano, recap in TV, cambi e missioni extra pagati in lire.
-- Non cancella nessun dato: i "delete" stanno nelle funzioni e servono ai comandi di annullo della regia. Nessuno spoiler.

alter table public.missioni_stato drop column chiusura_il;
alter table public.missioni_stato
  add column sgamate smallint not null default 2,
  add column cambio_lire int not null default 10000 check (cambio_lire >= 0),
  add column missione_lire int not null default 20000 check (missione_lire >= 0);
comment on column public.missioni_stato.sgamate is 'Tentativi a testa in tutta la sera, giusti o sbagliati.';
comment on column public.missioni_stato.penali is 'Punti tolti al primo, secondo... errore.';
comment on column public.missioni_stato.cambio_lire is 'Primo cambio a pagamento, dopo quelli gratis (cambi). Ogni volta raddoppia.';
comment on column public.missioni_stato.missione_lire is 'Prima missione oltre quelle a testa. Ogni volta raddoppia.';
alter table public.missioni add column cambio boolean not null default false;
comment on column public.missioni.cambio is 'Cambiata da chi la aveva: conta per il prezzo del prossimo cambio. Quelle cambiate dalla regia no.';

-- Toglie le lire di un acquisto. Quelle impegnate nell'offerta in testa all'asta non si possono spendere.
create function private.missioni_paga(chi uuid, quante bigint, perche text, rif text) returns void
language plpgsql set search_path = '' as $$
declare
  impegnate int;
begin
  -- Si blocca il lotto: un'offerta che arriva adesso aspetta e trova già il conto aggiornato.
  select case when l.migliore = chi then l.offerta end into impegnate from public.asta_lotti l where l.stato in ('aperto', 'sospeso') for update;
  if quante > (select p.lire from public.portafogli p where p.profilo_id = chi) - coalesce(impegnate, 0) then raise exception 'Non hai abbastanza lire'; end if;
  insert into public.lire (profilo_id, lire, motivo, riferimento) values (chi, -quante, perche, rif);
end;
$$;
revoke all on function private.missioni_paga(uuid, bigint, text, text) from public, anon, authenticated;

create or replace function private.missioni_assegna(chi uuid, gratis boolean default false) returns void
language plpgsql set search_path = '' as $$
declare
  s public.missioni_stato;
  fatte int;
  lettore boolean;
begin
  select * into s from public.missioni_stato where id = 1;
  if exists (select 1 from public.missioni where profilo_id = chi and stato in ('in_corso', 'da_confermare')) then return; end if;
  select count(*) into fatte from public.missioni where profilo_id = chi and stato in ('riuscita', 'bruciata', 'fallita');
  if not gratis and (not s.attive or fatte >= s.a_testa) then return; end if;
  -- Chi ha preparato la festa ha già letto alcune missioni: quelle toccano solo a lui, le altre mai.
  select p.slug = coalesce((select valore from public.impostazioni where chiave = 'lettore_missioni'), 'mirko') into lettore from public.profili p where p.id = chi;
  insert into public.missioni (profilo_id, origine, difficolta, titolo, testo, riuscita)
  select chi, b.id, b.difficolta, b.titolo, b.testo, b.riuscita from bozze.missioni b
  where b.attiva and b.vista_da_mirko = lettore and not exists (select 1 from public.missioni m where m.origine = b.id)
  order by abs(b.difficolta - least(2, fatte + 1)), random() limit 1;
end;
$$;

create or replace function private.missioni_azione(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.missioni_stato;
  io uuid := (select auth.uid());
  altro uuid := (valori ->> 'chi')::uuid;
  m public.missioni;
  a public.missioni_accuse;
  c public.missioni_contestazioni;
  usati int;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  select * into s from public.missioni_stato where id = 1 for update;
  if azione in ('fatta', 'cambia', 'compra', 'accusa') then
    if not s.attive or s.pausa then raise exception 'Le missioni sono ferme'; end if;
  end if;
  if azione = 'avanza' then
    null;
  elsif azione = 'fatta' then
    if altro = io or not exists (select 1 from public.profili where id = altro) then raise exception 'Scegli un testimone'; end if;
    update public.missioni set stato = 'da_confermare', testimone_id = altro where profilo_id = io and stato in ('in_corso', 'da_confermare');
  elsif azione = 'ripensaci' then
    update public.missioni set stato = 'in_corso', testimone_id = null where profilo_id = io and stato = 'da_confermare';
  elsif azione = 'conferma' then
    update public.missioni set stato = case when (valori ->> 'vero')::boolean then 'riuscita' else 'in_corso' end,
      chiusa_il = case when (valori ->> 'vero')::boolean then clock_timestamp() end,
      svelata_il = case when (valori ->> 'vero')::boolean then clock_timestamp() end
    where id = (valori ->> 'missione')::bigint and testimone_id = io and stato = 'da_confermare';
  elsif azione = 'cambia' then
    -- Il telefono dice quale missione cambia: la stessa richiesta mandata due volte dalla rete si paga una volta sola.
    update public.missioni set stato = 'cambiata', cambio = true, chiusa_il = clock_timestamp()
    where id = (valori ->> 'missione')::bigint and profilo_id = io and stato = 'in_corso' returning * into m;
    if not found then return; end if;
    select count(*) - 1 into usati from public.missioni where profilo_id = io and cambio;
    if usati >= s.cambi then
      perform private.missioni_paga(io, (s.cambio_lire * 2 ^ (usati - s.cambi))::bigint, 'Cambio di missione', 'cambio:' || m.id);
    end if;
    perform private.missioni_assegna(io, true);
    if not exists (select 1 from public.missioni where profilo_id = io and stato = 'in_corso') then raise exception 'Le missioni sono finite'; end if;
  elsif azione = 'compra' then
    if exists (select 1 from public.missioni where profilo_id = io and stato in ('in_corso', 'da_confermare')) then return; end if;
    if (select count(*) from public.missioni where profilo_id = io and stato in ('riuscita', 'bruciata', 'fallita')) < s.a_testa then raise exception 'Prima fai quelle gratis'; end if;
    perform private.missioni_assegna(io, true);
    select * into m from public.missioni where profilo_id = io and stato = 'in_corso';
    if not found then raise exception 'Le missioni sono finite'; end if;
    select count(*) into usati from public.lire where profilo_id = io and riferimento like 'missione:%';
    perform private.missioni_paga(io, (s.missione_lire * 2 ^ usati)::bigint, 'Missione extra', 'missione:' || m.id);
  elsif azione = 'accusa' then
    if (select count(*) from public.missioni_accuse where da = io) >= s.sgamate then raise exception 'Hai finito le sgamate'; end if;
    select * into m from public.missioni where profilo_id = altro and stato in ('in_corso', 'da_confermare');
    if not found or altro = io then raise exception 'In questo momento non ha una missione'; end if;
    if exists (select 1 from public.missioni_accuse where missione_id = m.id and da = io and stato = 'in_attesa') then raise exception 'Aspetta che risponda'; end if;
    insert into public.missioni_accuse (missione_id, da, a, frase) values (m.id, io, altro, btrim(valori ->> 'frase'));
  elsif azione = 'rispondi' then
    update public.missioni_accuse set stato = case when (valori ->> 'vero')::boolean then 'giusta' else 'sbagliata' end
    where id = (valori ->> 'accusa')::bigint and missioni_accuse.a = io and stato = 'in_attesa' returning * into a;
    if a.stato = 'giusta' then perform private.missioni_brucia(a.missione_id); end if;
  elsif azione = 'contesta' then
    select * into m from public.missioni where id = (valori ->> 'missione')::bigint;
    if m.svelata_il is null or clock_timestamp() > m.svelata_il + make_interval(mins => s.contesta_min) then raise exception 'Non si può più contestare'; end if;
    if exists (select 1 from public.missioni_contestazioni x where x.missione_id = m.id and x.stato in ('aperta', 'al_voto')) then raise exception 'C''è già una contestazione aperta'; end if;
    insert into public.missioni_contestazioni (missione_id, accusa_id, da, frase)
    values (m.id, (select x.id from public.missioni_accuse x where x.missione_id = m.id and x.da = io and x.stato = 'sbagliata' order by x.id desc limit 1),
            io, btrim(valori ->> 'frase'));
  elsif azione = 'vota' then
    select * into c from public.missioni_contestazioni where id = (valori ->> 'contestazione')::bigint and stato = 'al_voto' for update;
    select * into m from public.missioni where id = c.missione_id;
    if c.id is null or io in (c.da, m.profilo_id, coalesce(m.testimone_id, c.da)) then return; end if;
    update public.missioni_contestazioni set voti = voti || jsonb_build_object(io, (valori ->> 'vale')::boolean) where id = c.id;
  else
    raise exception 'Comando sconosciuto';
  end if;
  perform private.missioni_punti();
  perform private.missioni_sistema();
end;
$$;

create or replace function private.missioni_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
  m public.missioni;
  a public.missioni_accuse;
  c public.missioni_contestazioni;
  d public.missioni_decisioni;
  nome text;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  perform 1 from public.missioni_stato where id = 1 for update;
  if azione = 'imposta' then
    update public.missioni_stato set
      attive = coalesce((valori ->> 'attive')::boolean, attive), pausa = coalesce((valori ->> 'pausa')::boolean, pausa),
      cambio_lire = coalesce((valori ->> 'cambio_lire')::int, cambio_lire), missione_lire = coalesce((valori ->> 'missione_lire')::int, missione_lire) where id = 1;
  elsif azione = 'recap' then
    -- Solo la situazione in TV: non chiude e non svela niente.
    update public.serata set modulo = 'missioni' where id = 1;
  elsif azione = 'rimborsa' then
    delete from public.lire where id = (valori ->> 'spesa')::bigint and lire < 0;
  elsif azione in ('giudica', 'al_voto') then
    select * into c from public.missioni_contestazioni where id = (valori ->> 'contestazione')::bigint and stato in ('aperta', 'al_voto') for update;
    if not found then return; end if;
    select * into m from public.missioni where id = c.missione_id;
    if azione = 'giudica' and io in (c.da, m.profilo_id, coalesce(m.testimone_id, c.da)) then raise exception 'Ci sei di mezzo tu: si va al voto'; end if;
    select p.nome into nome from public.profili p where p.id = m.profilo_id;
    perform private.missioni_fotografa(m.id, 'Contestazione sulla missione di ' || nome || case when azione = 'al_voto' then ': al voto' when (valori ->> 'vale')::boolean then ': vale' else ': non vale' end);
    if azione = 'giudica' then
      perform private.missioni_decidi(c, not (valori ->> 'vale')::boolean);
    else
      update public.missioni_contestazioni set stato = 'al_voto', voti = '{}',
        voto_scade_il = clock_timestamp() + make_interval(secs => (select voto_s from public.missioni_stato)) where id = c.id;
    end if;
  elsif azione = 'riapri' then
    -- Chiusa per sbaglio: torna segreta e in corso.
    select * into m from public.missioni where id = (valori ->> 'missione')::bigint and stato in ('riuscita', 'bruciata', 'fallita') for update;
    if not found then return; end if;
    select p.nome into nome from public.profili p where p.id = m.profilo_id;
    perform private.missioni_fotografa(m.id, 'Riaperta la missione di ' || nome);
    update public.missioni_accuse set stato = 'sbagliata' where missione_id = m.id and stato = 'giusta';
    update public.missioni set stato = 'in_corso', prima = null, valida = true, testimone_id = null, chiusa_il = null, svelata_il = null where id = m.id;
    -- Se intanto gliene era toccata un'altra, quella torna da parte, e se l'aveva pagata riprende le lire.
    delete from public.lire l using public.missioni x where x.profilo_id = m.profilo_id and x.stato in ('in_corso', 'da_confermare') and x.id <> m.id and l.riferimento = 'missione:' || x.id;
    update public.missioni set stato = 'cambiata', chiusa_il = clock_timestamp() where profilo_id = m.profilo_id and stato in ('in_corso', 'da_confermare') and id <> m.id;
  elsif azione = 'testimone' then
    update public.missioni set testimone_id = (valori ->> 'chi')::uuid
    where id = (valori ->> 'missione')::bigint and stato = 'da_confermare' and profilo_id <> (valori ->> 'chi')::uuid;
  elsif azione = 'rettifica' then
    select * into a from public.missioni_accuse where id = (valori ->> 'accusa')::bigint for update;
    if not found then return; end if;
    select p.nome into nome from public.profili p where p.id = a.da;
    perform private.missioni_fotografa(a.missione_id, 'Accusa di ' || nome || case when (valori ->> 'giusta')::boolean then ': giusta' else ': infondata' end);
    update public.missioni_accuse set stato = case when (valori ->> 'giusta')::boolean then 'giusta' else 'sbagliata' end where id = a.id;
    if (valori ->> 'giusta')::boolean then
      perform private.missioni_brucia(a.missione_id);
    elsif not exists (select 1 from public.missioni_accuse where missione_id = a.missione_id and stato = 'giusta') then
      -- Era in corso quando l'hanno bruciata, e ormai è svelata: non si può più fare, ma non è colpa sua.
      update public.missioni set stato = case when prima = 'riuscita' then 'riuscita' else 'fallita' end, prima = null
      where id = a.missione_id and stato = 'bruciata';
    end if;
  elsif azione = 'nuova' then
    -- Missione diversa senza consumare cambi, lire o una delle missioni a testa.
    update public.missioni set stato = 'cambiata', chiusa_il = clock_timestamp()
    where profilo_id = (valori ->> 'chi')::uuid and stato in ('in_corso', 'da_confermare');
    perform private.missioni_assegna((valori ->> 'chi')::uuid, true);
  elsif azione = 'finale' then
    update public.missioni set stato = 'fallita', chiusa_il = clock_timestamp() where stato in ('in_corso', 'da_confermare');
    update public.missioni set svelata_il = clock_timestamp() where svelata_il is null;
    update public.missioni_stato set attive = false where id = 1;
    update public.serata set modulo = 'missioni' where id = 1;
  elsif azione = 'azzera' then
    delete from public.missioni where true;
    delete from public.missioni_decisioni where true;
    delete from public.lire where riferimento like 'missione:%' or riferimento like 'cambio:%';
    update public.missioni_stato set attive = false, pausa = false where id = 1;
  elsif azione = 'annulla' then
    update public.missioni_decisioni set annullata = true where id = (valori ->> 'decisione')::bigint and not annullata returning * into d;
    if not found then return; end if;
    update public.missioni x set stato = p.stato, prima = p.prima, valida = p.valida, testimone_id = p.testimone_id, chiusa_il = p.chiusa_il, svelata_il = p.svelata_il
    from jsonb_to_record(d.prima -> 'missione') p(id bigint, stato text, prima text, valida boolean, testimone_id uuid, chiusa_il timestamptz, svelata_il timestamptz) where x.id = p.id;
    update public.missioni_accuse x set stato = p.stato from jsonb_to_recordset(d.prima -> 'accuse') p(id bigint, stato text) where x.id = p.id;
    update public.missioni_contestazioni x set stato = p.stato, voti = '{}' from jsonb_to_recordset(d.prima -> 'contestazioni') p(id bigint, stato text) where x.id = p.id;
  else
    raise exception 'Comando sconosciuto';
  end if;
  perform private.missioni_punti();
  perform private.missioni_sistema();
end;
$$;
