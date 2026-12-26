-- Solo struttura, nessun contenuto: tabella di servizio in bozze e comandi della musica di sottofondo.
create table bozze.squizz_brani (
  id int generated always as identity primary key,
  anno smallint not null check (anno between 1990 and 2000),
  posizione smallint not null check (posizione in (4, 9, 14, 19, 24)),
  titolo text not null,
  artista text not null,
  alternative text[] not null check (cardinality(alternative) = 3),
  file text not null unique check (file ~ '^[0-9a-f]{8}\.mp3$'),
  durata_s smallint not null default 20,
  fonte text,
  verificato boolean not null default false,
  unique (anno, posizione)
);
alter table bozze.squizz_brani enable row level security;
revoke all on bozze.squizz_brani from anon, authenticated;
grant select, insert, update, delete on bozze.squizz_brani to service_role;

-- Cosa vuole la regia. Lo esegue la pagina TV, che è l'unica collegata a Spotify.
create table public.musica_stato (
  id smallint primary key default 1 check (id = 1),
  modo text not null default 'auto' check (modo in ('auto', 'ferma')),
  volume smallint not null default 50 check (volume between 0 and 100),
  salti int not null default 0
);
comment on column public.musica_stato.modo is 'auto = suona quando il modulo in onda vuole il sottofondo; ferma = tace sempre.';
insert into public.musica_stato (id) values (1);

-- Cosa sta succedendo davvero, scritto dalla TV.
create table public.musica_tv (
  id smallint primary key default 1 check (id = 1),
  suona boolean not null default false,
  brano text,
  link text,
  problema text,
  visto_il timestamptz
);
insert into public.musica_tv (id) values (1);

create table public.musica_playlist (
  anno smallint primary key check (anno = 0 or anno between 1989 and 2000),
  uri text not null check (uri ~ '^spotify:(playlist|album):[A-Za-z0-9]{10,40}$')
);
comment on table public.musica_playlist is 'Una playlist per anno; anno 0 = quando non c''è un anno in corso o la sua playlist manca.';

alter table public.musica_stato enable row level security;
alter table public.musica_tv enable row level security;
alter table public.musica_playlist enable row level security;
revoke all on public.musica_stato, public.musica_tv, public.musica_playlist from anon, authenticated;
grant select on public.musica_stato, public.musica_tv to authenticated;
grant update (modo, volume, salti) on public.musica_stato to authenticated;
grant update (suona, brano, link, problema, visto_il) on public.musica_tv to authenticated;
grant select, insert, update, delete on public.musica_playlist to authenticated;
create policy "la regia legge la musica" on public.musica_stato for select to authenticated using ((select private.e_staff()));
create policy "la regia comanda la musica" on public.musica_stato for update to authenticated
  using ((select private.e_staff())) with check ((select private.e_staff()));
create policy "la regia legge cosa suona" on public.musica_tv for select to authenticated using ((select private.e_staff()));
create policy "la TV dice cosa suona" on public.musica_tv for update to authenticated
  using ((select private.e_staff())) with check ((select private.e_staff()));
create policy "la regia gestisce le playlist" on public.musica_playlist for all to authenticated
  using ((select private.e_staff())) with check ((select private.e_staff()));

alter publication supabase_realtime add table public.musica_stato, public.musica_tv, public.musica_playlist;
