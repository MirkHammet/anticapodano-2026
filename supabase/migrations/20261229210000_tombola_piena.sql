-- Tombola segreta, regole decise da Mirko il 29/12:
-- * si fa tombola solo con la cartella piena: niente più tombola a tavolino e niente chiusura da sola, la chiude la regia;
-- * chi riempie la cartella dopo il primo prende qualche punto di consolazione;
-- * il gacha è uno a cartella, al primo terno di quella cartella, anche se il premio del terno è già andato a un altro.
-- Non cancella niente. Se una tombola è già in corso, i conti si rifanno con le regole nuove.

alter table public.tombola_stato
  drop column tavolino,
  -- Punti a chi fa tombola dopo il primo.
  add column dopo smallint not null default 3 check (dopo between 0 and 100);
alter table public.tombola_premi
  -- Falso per chi ci arriva dopo: il terno gli dà solo il gacha, la tombola solo i punti di consolazione.
  add column primo boolean not null default true;
comment on column public.tombola_premi.chiamata_id is null;

create function private.tombola_punti(s public.tombola_stato, livello int, primo boolean) returns int
language sql immutable set search_path = '' as $$ select case when primo then s.punti[livello] when livello = 5 then s.dopo else 0 end; $$;
revoke all on function private.tombola_punti(public.tombola_stato, int, boolean) from public, anon, authenticated;

-- Premi, punti, lire e gacha, da capo: ogni premio va a chi ci arriva per primo, a pari chiamata a tutti.
-- Chi ha ricevuto la cartella tardi vale dalla prima chiamata dopo la consegna: non porta via premi già dati.
create or replace function private.tombola_conti() returns void
language plpgsql set search_path = '' as $$
declare
  s public.tombola_stato;
  x record;
begin
  select * into s from public.tombola_stato where id = 1;
  with chiamate as (
    select c.id, c.evento_id, c.chiamata_il, row_number() over (order by c.id) as n from public.tombola_chiamate c where c.annullata_il is null
  ), segnate as (
    select k.profilo_id, (e.o - 1) / 5 as fila, c.n from private.tombola_cartelle k
    cross join unnest(k.eventi) with ordinality e(evento, o) join chiamate c on c.evento_id = e.evento
  ), arrivi as (
    select f.profilo_id, f.k - 1 as livello, min(f.n) as n
    from (select g.*, row_number() over (partition by g.profilo_id, g.fila order by g.n) as k from segnate g) f where f.k > 1 group by 1, 2
    union all
    select t.profilo_id, 5, t.n from (select g.*, row_number() over (partition by g.profilo_id order by g.n) as k from segnate g) t where t.k = 15
  ), validi as (
    select a.profilo_id, a.livello, greatest(a.n, (select min(c.n) from chiamate c where c.chiamata_il > k.consegnata_il)) as n
    from arrivi a join private.tombola_cartelle k on k.profilo_id = a.profilo_id
    where exists (select 1 from chiamate c where c.chiamata_il > k.consegnata_il)
  ), posti as (
    select v.*, s.attivi[v.livello] and rank() over (partition by v.livello order by v.n) = 1 as primo from validi v
  ), vincenti as (
    select w.livello, w.profilo_id, w.primo, c.id as chiamata_id from posti w join chiamate c on c.n = w.n
    where w.primo or w.livello = 2 and s.gacha or w.livello = 5 and s.attivi[5]
  ), via as (
    delete from public.tombola_premi q where not exists (select 1 from vincenti v where v.livello = q.livello and v.profilo_id = q.profilo_id)
  )
  insert into public.tombola_premi as q (livello, profilo_id, chiamata_id, primo) select v.livello, v.profilo_id, v.chiamata_id, v.primo from vincenti v
  on conflict (livello, profilo_id) do update set chiamata_id = excluded.chiamata_id, primo = excluded.primo
    where (q.chiamata_id, q.primo) is distinct from (excluded.chiamata_id, excluded.primo);

  delete from public.punti d where d.gioco = 'tombola'
    and not exists (select 1 from public.tombola_premi q where q.profilo_id = d.profilo_id and d.riferimento = 'premio:' || q.livello and private.tombola_punti(s, q.livello, q.primo) > 0);
  insert into public.punti as d (profilo_id, punti, gioco, motivo, riferimento)
  select q.profilo_id, private.tombola_punti(s, q.livello, q.primo), 'tombola', private.tombola_nome(q.livello) || ' alla tombola segreta', 'premio:' || q.livello
  from public.tombola_premi q where private.tombola_punti(s, q.livello, q.primo) > 0
  on conflict (profilo_id, gioco, riferimento) do update set punti = excluded.punti where d.punti <> excluded.punti;

  delete from public.lire d where d.riferimento like 'tombola:%'
    and not exists (select 1 from public.tombola_premi q where q.profilo_id = d.profilo_id and d.riferimento = 'tombola:' || q.livello and q.primo and s.lire[q.livello] > 0);
  insert into public.lire as d (profilo_id, lire, motivo, riferimento)
  select q.profilo_id, s.lire[q.livello], private.tombola_nome(q.livello) || ' alla tombola segreta', 'tombola:' || q.livello
  from public.tombola_premi q where q.primo and s.lire[q.livello] > 0
  on conflict (profilo_id, riferimento) do update set lire = excluded.lire where d.lire <> excluded.lire;

  -- Un gacha a cartella, al suo primo terno. Se il terno salta si toglie solo quello che la regia non ha ancora consegnato.
  delete from public.palline g where g.gioco = 'tombola' and g.consegnata_il is null
    and (not s.gacha or not exists (select 1 from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id where q.livello = 2 and g.riferimento = 'cartella:' || k.id));
  if s.gacha then
    for x in select k.id, k.profilo_id from public.tombola_premi q join private.tombola_cartelle k on k.profilo_id = q.profilo_id
             where q.livello = 2 order by q.vinto_il, k.id loop
      perform private.pallina_dai(x.profilo_id, 'tombola', 'Terno alla tombola segreta', 'cartella:' || x.id);
    end loop;
  end if;
  update public.tombola_premi q set gacha = y.si from (
    select r.id, r.livello = 2 and exists (select 1 from public.palline g join private.tombola_cartelle k on g.riferimento = 'cartella:' || k.id where g.gioco = 'tombola' and k.profilo_id = r.profilo_id) as si
    from public.tombola_premi r) y
  where y.id = q.id and q.gacha <> y.si;
end;
$$;

-- Si cambia solo il pezzo che serve; se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    -- Finché si può, chi arriva tardi non si trova un terno già fatto: varrebbe un gacha.
    ('tombola_dai', $v$where q.livello = l)), 6);$v$, $n$where q.livello = l)), 6);
  gacha boolean := (select s.gacha from public.tombola_stato s where s.id = 1);$n$),
    ('tombola_dai', $v$having count(*) >= troppi)$v$, $n$having count(*) >= case when gacha then least(troppi, 3) else troppi end)$n$),
    ('tombola_regia', $v$tavolino = coalesce((valori ->> 'tavolino')::boolean, s.tavolino)$v$, $n$dopo = coalesce((valori ->> 'dopo')::smallint, s.dopo)$n$),
    ('tombola_azione', $v$
    -- Se la tombola non è uscita si dà a tavolino. La finestra finisce prima della mezzanotte di prova a 30 secondi.
    select s.mezzanotte - clock_timestamp() into manca from public.serata s where s.id = 1;
    if not p.riaperta and manca between interval '2 minutes' and interval '12 minutes' and (select tavolino and attivi[5] from public.tombola_stato where id = 1)
       and exists (select 1 from public.tombola_chiamate where annullata_il is null) and not exists (select 1 from public.tombola_premi where livello = 5) then
      perform private.tombola_chiudi();
    end if;$v$, ''),
    ('tombola_azione', $v$
  manca interval;$v$, ''),
    ('tombola_vedi', $v$'gacha', q.gacha,$v$, $n$'gacha', q.gacha, 'primo', q.primo,$n$)) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;

select private.tombola_conti();
