-- Medico dello Squizz: un registro fine che si accende e si spegne quando serve, anche a partita in corso, e i rimedi che gli schermi applicano da soli.
-- Va installata prima di pubblicare le pagine, ma nessuna delle due rompe l'altra: le pagine nuove senza queste tabelle si comportano come col registro spento,
-- e le pagine vecchie non se ne accorgono. Nessun dato viene cancellato. Come si toglie: docs/medico-squizz.md.

-- ================================================================== tempo per leggere la domanda

-- Era fisso a 2,5 secondi. Con la rete lenta di tanti il medico lo allunga: vale per tutti, quindi non cambia chi vince.
alter table public.squizz_stato add column lettura_s real not null default 2.5 check (lettura_s between 2.5 and 4.5);
comment on column public.squizz_stato.lettura_s is 'Secondi tra quando la domanda si apre e quando si può rispondere. Si cambia con diagnosi_regia(''lettura'').';

-- Si cambia solo il pezzo che serve; se non c'è più ci si ferma.
do $$
declare
  r record;
  prima text;
begin
  for r in select * from (values
    ('squizz_crea', $v$interval '2.5 seconds'$v$, $n$make_interval(secs => s.lettura_s)$n$),
    -- Con 2,5 secondi fa 9, come prima.
    ('squizz_avanza', $v$private.in_finale(s.tempo_s + 9)$v$, $n$private.in_finale(s.tempo_s + 6 + ceil(s.lettura_s)::int)$n$)) x (nome, vecchio, nuovo)
  loop
    select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = r.nome;
    if strpos(prima, r.vecchio) = 0 then raise exception 'In private.% non trovo: %', r.nome, r.vecchio; end if;
    execute replace(prima, r.vecchio, r.nuovo);
  end loop;
end $$;

-- ================================================================== tabelle. Gli orari sono quelli veri (public.ora()), anche con l'orologio di prova

create table public.diagnosi_stato (
  id smallint primary key default 1 check (id = 1),
  acceso boolean not null default false,
  persone uuid[] not null default '{}',
  da_solo boolean not null default true,
  rimedi jsonb not null default '{}',
  llm text check (char_length(llm) <= 120),
  llm_il timestamptz,
  visita_il timestamptz
);
comment on table public.diagnosi_stato is 'Registro fine dello Squizz: acceso per tutti, o solo per le persone che l''hanno acceso sul proprio telefono.';
comment on column public.diagnosi_stato.rimedi is '{"fitto" | "leggero" | "ricollega": {"<profilo o *>": "<da quando>"}}. Li leggono gli schermi (src/comune/diagnosi.ts).';
insert into public.diagnosi_stato (id) values (1);

-- Una riga per schermo e per domanda, più gli errori. Mai in diretta: scriverla non deve costare niente agli altri.
create table private.diagnosi_righe (
  id bigint generated always as identity primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  schermo text not null check (schermo in ('telefono', 'tv')),
  round_id bigint,
  tipo text not null check (tipo in ('domanda', 'errore')),
  dati jsonb not null check (pg_column_size(dati) <= 2000),
  creato_il timestamptz not null default public.ora()
);
create index diagnosi_righe_creato_il_idx on private.diagnosi_righe (creato_il);
create index diagnosi_righe_profilo_id_idx on private.diagnosi_righe (profilo_id);

-- Cosa ha detto il medico: causa e numeri dalle regole, spiegazione dal modello sul Mac.
create table public.diagnosi_referti (
  id bigint generated always as identity primary key,
  creato_il timestamptz not null default public.ora(),
  causa text not null check (char_length(causa) <= 40),
  frase text not null check (char_length(frase) <= 600),
  rimedio text check (char_length(rimedio) <= 40),
  applicato boolean not null default false,
  numeri jsonb not null default '{}',
  spiegazione text check (char_length(spiegazione) <= 1200),
  modello text check (char_length(modello) <= 120),
  prompt text check (char_length(prompt) <= 12000)
);

alter table public.diagnosi_stato enable row level security;
alter table public.diagnosi_referti enable row level security;
alter table private.diagnosi_righe enable row level security;
revoke all on public.diagnosi_stato, public.diagnosi_referti, private.diagnosi_righe from public, anon, authenticated;
grant select on public.diagnosi_stato, public.diagnosi_referti to authenticated;
create policy "membri leggono lo stato del registro" on public.diagnosi_stato for select to authenticated using ((select private.e_membro()));
create policy "la regia legge i referti" on public.diagnosi_referti for select to authenticated using ((select private.e_staff()));
alter publication supabase_realtime add table public.diagnosi_stato, public.diagnosi_referti;

-- Non c'entrano con la serata: l'orologio di prova non le sposta, la modalità test non le svuota.
create or replace function private.tabelle_ora_vera() returns text[]
language sql immutable set search_path = '' as $$
  select array['public.profili', 'public.serata', 'public.facce', 'public.avatar_modelli', 'private.festa_salvata', 'private.ingressi',
    'public.diagnosi_stato', 'public.diagnosi_referti', 'private.diagnosi_righe'];
$$;

-- ================================================================== chi scrive

-- Un pacco di righe per domanda, al massimo 40. Col registro spento si butta: lo spegnimento vale subito anche per chi non l'ha ancora saputo.
create function private.diagnosi_scrivi(schermo text, righe jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  -- La TV scrive anche quando il registro l'ha acceso un telefono solo.
  if not exists (select 1 from public.diagnosi_stato d where d.acceso or io = any (d.persone) or (diagnosi_scrivi.schermo = 'tv' and d.persone <> '{}')) then return; end if;
  insert into private.diagnosi_righe (profilo_id, schermo, round_id, tipo, dati)
  select io, case when private.e_staff() and diagnosi_scrivi.schermo = 'tv' then 'tv' else 'telefono' end, (x.r ->> 'round')::bigint, x.r ->> 'tipo', coalesce(x.r -> 'dati', '{}')
  from jsonb_array_elements(righe) with ordinality x (r, n) where x.n <= 40;
  -- Una serata intera di dieci telefoni sta sotto le 5.000 righe.
  delete from private.diagnosi_righe d where d.id < (select max(m.id) - 20000 from private.diagnosi_righe m);
end;
$$;

-- Ognuno accende e spegne il proprio telefono.
create function private.diagnosi_io(si boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  io uuid := (select auth.uid());
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  update public.diagnosi_stato set persone = case when si then array_remove(persone, io) || io else array_remove(persone, io) end
  where id = 1 and (io = any (persone)) is distinct from si;
end;
$$;

create function private.diagnosi_regia(azione text, valori jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nome text := valori ->> 'nome';
  adesso text := to_char(public.ora() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if azione = 'accendi' then
    delete from private.diagnosi_righe where creato_il < public.ora() - interval '12 hours';
    update public.diagnosi_stato set acceso = true where id = 1;
  elsif azione = 'spegni' then
    -- Per tutti, anche per chi l'aveva acceso da sé. I rimedi restano: si tolgono a parte.
    update public.diagnosi_stato set acceso = false, persone = '{}' where id = 1;
  elsif azione = 'da_solo' then
    update public.diagnosi_stato set da_solo = (valori ->> 'si')::boolean where id = 1;
  elsif azione = 'rimedio' then
    if nome is null or nome not in ('fitto', 'leggero', 'ricollega') then raise exception 'Rimedio sconosciuto'; end if;
    -- Chi ce l'ha già tiene la sua ora: serve a capire se ha funzionato. "ricollega" invece si può ripetere.
    update public.diagnosi_stato set rimedi = jsonb_set(rimedi, array[nome],
      (select coalesce(jsonb_object_agg(c, adesso), '{}') from jsonb_array_elements_text(valori -> 'chi') c) || case when nome = 'ricollega' then '{}' else coalesce(rimedi -> nome, '{}') end)
    where id = 1;
  elsif azione = 'lettura' then
    update public.squizz_stato set lettura_s = (valori ->> 'secondi')::real where id = 1;
  elsif azione = 'togli' then
    -- Un rimedio solo, o tutti.
    update public.diagnosi_stato set rimedi = case when nome is null then '{}' else rimedi - nome end where id = 1;
    if nome is null or nome = 'lettura' then update public.squizz_stato set lettura_s = 2.5 where id = 1 and lettura_s <> 2.5; end if;
  elsif azione = 'visita' then
    update public.diagnosi_stato set visita_il = public.ora() where id = 1;
  elsif azione = 'llm' then
    update public.diagnosi_stato set llm = left(valori ->> 'modello', 120), llm_il = public.ora() where id = 1;
  elsif azione = 'pulisci' then
    delete from private.diagnosi_righe where true;
    delete from public.diagnosi_referti where true;
  else
    raise exception 'Comando sconosciuto';
  end if;
end;
$$;

-- Tutto ciò che serve a una visita: le ultime domande e cosa ne hanno scritto gli schermi. Delle domande solo tempi e numeri, mai il contenuto.
create function private.diagnosi_vedi(ultime int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  return (
    with giri as (
      select distinct d.round_id as id from private.diagnosi_righe d
      where d.round_id is not null and d.creato_il > public.ora() - interval '3 hours' order by 1 desc limit least(60, greatest(1, ultime))
    )
    select jsonb_build_object(
      'domande', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'anno', r.anno, 'posizione', r.posizione, 'risposte', cardinality(r.risposto)) order by g.id), '[]')
                  from giri g left join public.squizz_round r on r.id = g.id),
      'righe', (select coalesce(jsonb_agg(jsonb_build_object('chi', d.profilo_id, 'schermo', d.schermo, 'round', d.round_id, 'dati', d.dati, 'il', d.creato_il) order by d.id), '[]')
                from private.diagnosi_righe d join giri g on g.id = d.round_id where d.tipo = 'domanda'),
      'errori', (select coalesce(jsonb_agg(jsonb_build_object('chi', e.profilo_id, 'schermo', e.schermo, 'dati', e.dati, 'il', e.creato_il) order by e.id), '[]')
                 from (select * from private.diagnosi_righe d where d.tipo = 'errore' and d.creato_il > public.ora() - interval '3 hours' order by d.id desc limit 20) e)));
end;
$$;

-- Senza "id" scrive un referto nuovo e ne dice il numero; con "id" ci aggiunge ciò che ha detto il modello.
create function private.diagnosi_referto(dati jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  quale bigint := (dati ->> 'id')::bigint;
begin
  if not private.e_staff() then raise exception 'Solo per la regia'; end if;
  if quale is not null then
    update public.diagnosi_referti set spiegazione = left(dati ->> 'spiegazione', 1200), modello = left(dati ->> 'modello', 120), prompt = coalesce(left(dati ->> 'prompt', 12000), prompt) where id = quale;
    return quale;
  end if;
  insert into public.diagnosi_referti (causa, frase, rimedio, applicato, numeri, prompt)
  values (dati ->> 'causa', left(dati ->> 'frase', 600), dati ->> 'rimedio', coalesce((dati ->> 'applicato')::boolean, false), coalesce(dati -> 'numeri', '{}'), left(dati ->> 'prompt', 12000))
  returning id into quale;
  delete from public.diagnosi_referti where id <= quale - 200;
  return quale;
end;
$$;

-- ================================================================== porte pubbliche e permessi

create function public.diagnosi_scrivi(schermo text, righe jsonb) returns void
language sql set search_path = '' as $$ select private.diagnosi_scrivi(schermo, righe); $$;
create function public.diagnosi_io(si boolean) returns void
language sql set search_path = '' as $$ select private.diagnosi_io(si); $$;
create function public.diagnosi_regia(azione text, valori jsonb default '{}') returns void
language sql set search_path = '' as $$ select private.diagnosi_regia(azione, valori); $$;
create function public.diagnosi_vedi(ultime int default 10) returns jsonb
language sql stable set search_path = '' as $$ select private.diagnosi_vedi(ultime); $$;
create function public.diagnosi_referto(dati jsonb) returns bigint
language sql set search_path = '' as $$ select private.diagnosi_referto(dati); $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname ~ '^diagnosi_' loop
    execute format('revoke all on function %s from public, anon', f.firma);
    execute format('grant execute on function %s to authenticated', f.firma);
  end loop;
end $$;
