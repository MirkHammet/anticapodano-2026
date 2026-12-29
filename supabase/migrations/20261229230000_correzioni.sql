-- Correzioni decise da Mirko il 29/12: Ruota, consolazioni della tombola, punti e lire nuovi, premi di Fotten, catena senza icone.
-- Non cancella risultati. Punti, lire e premi già dati si rifanno con le regole nuove.

-- ================================================================== valori

alter table public.missioni_stato alter column punti_riuscita set default 5;
update public.missioni_stato set punti_riuscita = 5 where id = 1;
alter table public.asta_stato alter column lire_per_punto set default 1000;
update public.asta_stato set lire_per_punto = 1000 where id = 1;
alter table public.fotten_stato
  alter column punti_vittoria set default 5,
  alter column punti_pari set default 2,
  -- Chi vince ma perde un round.
  add column punti_vittoria_stretta smallint not null default 4 check (punti_vittoria_stretta between 0 and 20);
update public.fotten_stato set punti_vittoria = 5, punti_vittoria_stretta = 4, punti_pari = 2 where id = 1;

-- ================================================================== Ruota

-- La regia può dare il turno a chiunque, e alla Ruota libera si vincono i gacha: chi è già al massimo trova "niente" al loro posto.
alter table public.rota_stato drop column pausa_libera_min;

-- Di chi è il turno a fine anno: prima chi può ancora vincere un gacha, poi chi ha girato meno volte, poi l'ultimo di quell'anno.
create or replace function private.rota_prossimo(a int) returns uuid
language sql stable set search_path = '' as $$
  select x.chi from (
    select (e ->> 'p')::uuid as chi, sum((e ->> 'punti')::int) as fatti, count(*) filter (where (e ->> 'ok')::boolean) as giuste
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' group by 1) x
  order by private.rota_premi(x.chi) >= (select max_premi from public.rota_stato where id = 1),
    (select count(distinct t.id) from public.rota_turni t left join public.rota_giri g on g.turno_id = t.id and not g.annullato
     where t.profilo_id = x.chi and not t.libera and (t.lasciato or g.id is not null)), x.fatti, x.giuste, random() limit 1;
$$;

-- ================================================================== tombola: consolazione per tutti i premi

-- Chi arriva dopo il primo prende metà premio, punti per eccesso, dai valori impostati. Un premio spento non dà niente a nessuno.
create or replace function private.tombola_punti(s public.tombola_stato, livello int, primo boolean) returns int
language sql immutable set search_path = '' as $$
  select case when not s.attivi[livello] then 0 when primo then s.punti[livello] else (s.punti[livello] + 1) / 2 end;
$$;
create function private.tombola_lire(s public.tombola_stato, livello int, primo boolean) returns int
language sql immutable set search_path = '' as $$
  select case when not s.attivi[livello] then 0 when primo then s.lire[livello] else s.lire[livello] / 2 end;
$$;
revoke all on function private.tombola_lire(public.tombola_stato, int, boolean) from public, anon, authenticated;

-- ================================================================== Fotten

-- Vittoria larga o stretta a seconda dei round persi. Rifà anche i gacha della prima vittoria, uno a persona.
create or replace function private.fotten_punti() returns void
language plpgsql set search_path = '' as $$
declare
  chi uuid;
begin
  with giusti as (
    select p.chi, case when i.vincitore is null then s.punti_pari
        when coalesce(case when i.vincitore = i.a then i.round_b else i.round_a end, 0) > 0 then s.punti_vittoria_stretta
        else s.punti_vittoria end::int as punti,
      case when i.vincitore is null then 'Fotten, pareggio' else 'Fotten, vittoria' end as motivo, 'incontro:' || i.id as rif
    from public.fotten_incontri i cross join public.fotten_stato s cross join lateral (values (i.a), (i.b)) p(chi)
    where i.stato = 'fatto' and (i.vincitore is null or i.vincitore = p.chi)
  ), via as (
    delete from public.punti p where p.gioco = 'fotten' and p.riferimento like 'incontro:%'
      and not exists (select 1 from giusti g where g.chi = p.profilo_id and g.rif = p.riferimento and g.punti <> 0)
  )
  insert into public.punti as p (profilo_id, punti, gioco, motivo, riferimento)
  select g.chi, g.punti, 'fotten', g.motivo, g.rif from giusti g where g.punti <> 0
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti, motivo = excluded.motivo
  where (p.punti, p.motivo) is distinct from (excluded.punti, excluded.motivo);

  -- Senza più vittorie se ne va, ma solo se è ancora chiuso.
  delete from public.palline g where g.gioco = 'fotten' and g.riferimento like 'prima:%' and g.aperta_il is null
    and not exists (select 1 from public.fotten_incontri i where i.stato = 'fatto' and g.riferimento = 'prima:' || i.vincitore);
  for chi in select i.vincitore from public.fotten_incontri i where i.stato = 'fatto' and i.vincitore is not null group by 1 order by min(i.giocato_il) loop
    perform private.pallina_dai(chi, 'fotten', 'Prima vittoria a Fotten', 'prima:' || chi);
  end loop;
end;
$$;

-- ================================================================== Squizz: due gacha a due persone

-- Primo dell'anno e migliore nei prezzi. Se sono la stessa persona, quello dei prezzi va al secondo nei prezzi.
create or replace function private.palline_anno(a int, automatica boolean) returns void
language plpgsql set search_path = '' as $$
declare
  g text;
  chi uuid;
  primo uuid;
begin
  if a is null or a not between 1990 and 2000 then return; end if;
  foreach g in array array['squizz', 'houston'] loop
    chi := null;
    select (e ->> 'p')::uuid into chi
    from public.squizz_round r, jsonb_array_elements(r.esiti) e
    where r.anno = a and r.stato = 'chiuso' and (g = 'squizz' or r.tipo = 'prezzo' and (e ->> 'p')::uuid is distinct from primo)
    group by 1 having sum((e ->> 'punti')::int) > 0
    order by sum((e ->> 'punti')::int) desc, count(*) filter (where (e ->> 'ok')::boolean) desc, sum((e ->> 'ms')::int) limit 1;
    if g = 'squizz' then primo := chi; end if;
    if chi is null then
      delete from public.palline p where p.gioco = g and p.riferimento = 'anno:' || a and p.consegnata_il is null;
    else
      update public.palline p set profilo_id = chi where p.gioco = g and p.riferimento = 'anno:' || a and p.consegnata_il is null and p.profilo_id <> chi;
      if automatica is not null and not (automatica and not (select g = any (automatici) from public.gacha_stato where id = 1)) then
        perform private.pallina_dai(chi, g, case g when 'squizz' then 'Squizz ' || a || ', primo posto' else 'Re dei prezzi del ' || a end, 'anno:' || a);
      end if;
    end if;
  end loop;
end;
$$;

-- ================================================================== catena dell'anno senza lo scontro tra icone

-- Il gioco non c'è più negli schermi; le sue tabelle restano dove sono.
alter table public.scaletta alter column passi set default '{anni,squizz,classifica}';
update public.scaletta s set passi = n.passi, passo = coalesce(array_position(n.passi, s.passi[s.passo]), 1),
  attiva = s.attiva and coalesce(s.passi[s.passo], '') <> 'icone', finito_il = null, prossimo_il = null
from (select id, coalesce(nullif(array_remove(passi, 'icone'), '{}'), '{anni,squizz,classifica}') as passi from public.scaletta) n
where n.id = s.id and 'icone' = any (s.passi);
update public.serata set modulo = 'attesa' where id = 1 and modulo = 'icone';

-- ================================================================== tutorial in TV "Come funziona"

create table public.tutorial_stato (
  id smallint primary key default 1 check (id = 1),
  -- I testi stanno nell'app: qui c'è solo la pagina in TV.
  pagina smallint not null default 1 check (pagina between 1 and 8)
);
insert into public.tutorial_stato (id) values (1);
alter table public.tutorial_stato enable row level security;
revoke all on public.tutorial_stato from public, anon, authenticated;
grant select on public.tutorial_stato to authenticated;
create policy "membri leggono" on public.tutorial_stato for select to authenticated using ((select private.e_membro()));

-- `da` = la pagina che la regia aveva davanti: due tocchi di fila, o due regie insieme, non ne saltano una.
create function private.tutorial_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if azione = 'apri' then
    update public.tutorial_stato set pagina = 1 where id = 1;
    update public.serata set modulo = 'tutorial' where id = 1 and modulo <> 'tutorial';
  elsif azione = 'pagina' then
    update public.tutorial_stato set pagina = greatest(1, least(8, (valori ->> 'a')::int))
    where id = 1 and (not valori ? 'da' or pagina = (valori ->> 'da')::int);
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;
create function public.tutorial_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.tutorial_regia(azione, valori); $$;
create function private.tutorial_prova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tutorial_stato set pagina = 1 where id = 1;
  return null;
end;
$$;
create trigger tutorial_prova after update of prova on public.serata
for each row when (old.prova <> new.prova) execute function private.tutorial_prova();
revoke all on function private.tutorial_prova() from public, anon, authenticated;
revoke all on function private.tutorial_regia(text, jsonb), public.tutorial_regia(text, jsonb) from public, anon;
grant execute on function private.tutorial_regia(text, jsonb), public.tutorial_regia(text, jsonb) to authenticated;
alter publication supabase_realtime add table public.tutorial_stato;

-- ================================================================== ritocchi alle altre funzioni

-- Si cambia solo il pezzo che serve; se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    ('rota_regia', $v$
    if private.rota_premi(chi) >= (select max_premi from public.rota_stato where id = 1) then raise exception 'Ha già vinto il massimo di premi alla Ruota'; end if;$v$, ''),
    ('rota_lancia', $v$
    if exists (select 1 from public.rota_giri x where x.profilo_id = chi and not x.annullato
               and x.lanciato_il > clock_timestamp() - make_interval(mins => s.pausa_libera_min)) then
      raise exception 'Hai appena girato, lascia spazio agli altri';
    end if;$v$, ''),
    ('rota_lancia', $v$when sp.tipo = 'gadget' and t.libera then 'niente'$v$, $n$when sp.tipo = 'gadget' and private.rota_premi(chi) >= s.max_premi then 'niente'$n$),
    -- Tombola: una riga a testa per ogni premio acceso, primi o no. Col terno spento resta quella che dà il gacha.
    ('tombola_conti', $v$where w.primo or w.livello = 2 and s.gacha or w.livello = 5 and s.attivi[5]$v$, $n$where s.attivi[w.livello] or w.livello = 2 and s.gacha$n$),
    ('tombola_conti', $v$private.tombola_nome(q.livello) || ' alla tombola segreta', 'premio:' || q.livello$v$,
      $n$private.tombola_nome(q.livello) || ' alla tombola segreta' || case when q.primo then '' else ', consolazione' end, 'premio:' || q.livello$n$),
    ('tombola_conti', $v$do update set punti = excluded.punti where d.punti <> excluded.punti$v$,
      $n$do update set punti = excluded.punti, motivo = excluded.motivo where (d.punti, d.motivo) is distinct from (excluded.punti, excluded.motivo)$n$),
    ('tombola_conti', $v$d.riferimento = 'tombola:' || q.livello and q.primo and s.lire[q.livello] > 0$v$, $n$d.riferimento = 'tombola:' || q.livello and private.tombola_lire(s, q.livello, q.primo) > 0$n$),
    ('tombola_conti', $v$select q.profilo_id, s.lire[q.livello], private.tombola_nome(q.livello) || ' alla tombola segreta'$v$,
      $n$select q.profilo_id, private.tombola_lire(s, q.livello, q.primo), private.tombola_nome(q.livello) || ' alla tombola segreta' || case when q.primo then '' else ', consolazione' end$n$),
    ('tombola_conti', $v$where q.primo and s.lire[q.livello] > 0$v$, $n$where private.tombola_lire(s, q.livello, q.primo) > 0$n$),
    ('tombola_conti', $v$do update set lire = excluded.lire where d.lire <> excluded.lire$v$,
      $n$do update set lire = excluded.lire, motivo = excluded.motivo where (d.lire, d.motivo) is distinct from (excluded.lire, excluded.motivo)$n$),
    ('tombola_regia', $v$
      dopo = coalesce((valori ->> 'dopo')::smallint, s.dopo),$v$, ''),
    -- Il risultato scritto a mano dice anche se chi perde ha vinto un round.
    ('fotten_regia', $v$round_a = case when v = a then 2 when v = b then 0 else 1 end, round_b = case when v = b then 2 when v = a then 0 else 1 end where id = i.id;$v$,
      $n$round_a = case when v = a then 2 when v = b and not coalesce((valori ->> 'stretta')::boolean, false) then 0 else 1 end,
      round_b = case when v = b then 2 when v = a and not coalesce((valori ->> 'stretta')::boolean, false) then 0 else 1 end where id = i.id;$n$),
    ('fotten_regia', $v$punti_pari = coalesce((valori ->> 'punti_pari')::smallint, punti_pari)$v$,
      $n$punti_pari = coalesce((valori ->> 'punti_pari')::smallint, punti_pari), punti_vittoria_stretta = coalesce((valori ->> 'punti_vittoria_stretta')::smallint, punti_vittoria_stretta)$n$),
    ('fotten_regia', $v$from public.palline where gioco = 'fotten')$v$, $n$from public.palline where gioco = 'fotten' and riferimento = 'torneo')$n$),
    ('scaletta_finito', $v$
    when 'icone' then exists (select 1 from public.icone_stato i where i.anno = quando and not i.attivo)
      and exists (select 1 from public.icone_scontri c where c.anno = quando and c.stato = 'chiuso') and not exists (select 1 from public.icone_scontri c where c.stato = 'aperto')$v$, ''),
    ('scaletta_vai', $v$
      elsif m = 'icone' then perform private.icone_regia('avvia', dati);$v$, ''),
    ('prova_materiale', $v$
    ('Icone', (select count(*) from bozze.icone), (select count(*) from bozze_test.icone)),$v$, '')) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;
alter table public.tombola_stato drop column dopo;
comment on column public.tombola_premi.primo is 'Falso per chi ci arriva dopo: metà premio, di consolazione. In TV non si annuncia.';

select private.missioni_punti();
select private.fotten_punti();
select private.tombola_conti();
