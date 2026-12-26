-- Fondamenta Anticapodano 2026: profili, stato della serata, punti, stato della TV.
-- Convenzioni: nomi in italiano; RLS su ogni tabella; funzioni privilegiate nello schema private (non esposto).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create table public.profili (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 40),
  slug text not null unique,
  ruolo text not null default 'ospite' check (ruolo in ('ospite', 'staff')),
  creato_il timestamptz not null default now()
);
comment on table public.profili is 'Un profilo per invitato, creato solo dalla funzione edge accesso. ruolo staff = regia; anche lo staff gioca.';

create function private.e_membro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profili where id = (select auth.uid()));
$$;
create function private.e_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profili where id = (select auth.uid()) and ruolo = 'staff');
$$;
revoke all on function private.e_membro(), private.e_staff() from public;
grant execute on function private.e_membro(), private.e_staff() to authenticated, service_role;

alter table public.profili enable row level security;
revoke all on public.profili from anon, authenticated;
grant select on public.profili to authenticated;
create policy "membri leggono i profili" on public.profili for select to authenticated
  using ((select private.e_membro()));

-- Segreti letti solo dalla funzione edge (codice_invito, codice_regia). Nessun accesso dai client.
create table public.impostazioni (
  chiave text primary key,
  valore text not null
);
alter table public.impostazioni enable row level security;
revoke all on public.impostazioni from anon, authenticated;

-- Stato in diretta, riga unica. "modulo" dice solo cosa è in onda: lo stato di ogni gioco sta nelle SUE tabelle,
-- così un modulo si interrompe, si riprende o si salta senza toccare gli altri.
create table public.serata (
  id smallint primary key default 1 check (id = 1),
  modulo text not null default 'attesa' check (char_length(modulo) between 1 and 40),
  mezzanotte timestamptz not null default '2027-01-01 00:00:00+01',
  promemoria_min int[] not null default '{240,180,120,90,60,30,10,5}',
  finale_attivo boolean not null default true,
  annuncio text check (char_length(annuncio) <= 80),
  annuncio_scade_il timestamptz,
  aggiornato_il timestamptz not null default now()
);
comment on column public.serata.promemoria_min is 'Minuti prima della mezzanotte in cui la TV mostra il promemoria.';
comment on column public.serata.finale_attivo is 'Se vero, l''ultimo minuto prende da solo TV e telefoni, qualunque modulo sia in onda.';
insert into public.serata (id) values (1);

create function private.tocca_aggiornato_il() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.aggiornato_il := clock_timestamp();
  return new;
end;
$$;
revoke all on function private.tocca_aggiornato_il() from public;
create trigger serata_aggiornato_il before update on public.serata
for each row execute function private.tocca_aggiornato_il();

alter table public.serata enable row level security;
revoke all on public.serata from anon, authenticated;
grant select on public.serata to authenticated;
grant update (modulo, mezzanotte, promemoria_min, finale_attivo, annuncio, annuncio_scade_il) on public.serata to authenticated;
create policy "membri leggono la serata" on public.serata for select to authenticated using ((select private.e_membro()));
create policy "la regia aggiorna la serata" on public.serata for update to authenticated
  using ((select private.e_staff())) with check ((select private.e_staff()));

-- La TV conferma cosa sta mostrando: in regia si vede se il comando è arrivato.
create table public.tv_stato (
  id smallint primary key default 1 check (id = 1),
  modulo text,
  visto_il timestamptz
);
insert into public.tv_stato (id) values (1);
alter table public.tv_stato enable row level security;
revoke all on public.tv_stato from anon, authenticated;
grant select, update (modulo, visto_il) on public.tv_stato to authenticated;
create policy "la regia legge lo stato della TV" on public.tv_stato for select to authenticated using ((select private.e_staff()));
create policy "la TV aggiorna il suo stato" on public.tv_stato for update to authenticated
  using ((select private.e_staff())) with check ((select private.e_staff()));

-- Registro unico dei punti: ogni modulo scrive qui, con il suo nome in "gioco". Nessun elenco chiuso di giochi.
create table public.punti (
  id bigint generated always as identity primary key,
  profilo_id uuid not null references public.profili (id) on delete cascade,
  punti int not null check (punti between -1000 and 1000),
  gioco text not null check (gioco ~ '^[a-z][a-z0-9_]{1,30}$'),
  motivo text not null check (char_length(motivo) <= 120),
  riferimento text,
  assegnato_da uuid references public.profili (id) on delete set null,
  creato_il timestamptz not null default now(),
  -- Lo stesso evento non può dare punti due volte alla stessa persona.
  unique (profilo_id, gioco, riferimento)
);
create index punti_assegnato_da_idx on public.punti (assegnato_da);
alter table public.punti enable row level security;
revoke all on public.punti from anon, authenticated;
grant select, insert, delete on public.punti to authenticated;
create policy "membri leggono i punti" on public.punti for select to authenticated using ((select private.e_membro()));
create policy "la regia assegna punti" on public.punti for insert to authenticated
  with check ((select private.e_staff()) and assegnato_da = (select auth.uid()));
create policy "la regia annulla punti" on public.punti for delete to authenticated using ((select private.e_staff()));

create view public.classifica with (security_invoker = true) as
select p.id as profilo_id, p.nome, coalesce(sum(pt.punti), 0)::int as totale,
       rank() over (order by coalesce(sum(pt.punti), 0) desc)::int as posto
from public.profili p
left join public.punti pt on pt.profilo_id = p.id
group by p.id;
revoke all on public.classifica from anon, authenticated;
grant select on public.classifica to authenticated;

-- Ora del server: tutti gli schermi contano sullo stesso orologio.
create function public.ora() returns timestamptz
language sql volatile set search_path = '' as $$ select clock_timestamp(); $$;
revoke all on function public.ora() from public, anon;
grant execute on function public.ora() to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

alter publication supabase_realtime add table public.serata, public.punti, public.tv_stato;
