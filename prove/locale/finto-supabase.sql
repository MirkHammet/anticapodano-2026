-- Il minimo di Supabase e materiale finto, per provare lo Squizz su un Postgres locale senza toccare quello vero.
-- Lo usa prove/locale/avvia.sh.
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ 
  select coalesce(nullif(current_setting('app.uid', true), ''), nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid  $$;
create publication supabase_realtime;
create schema bozze;
create table bozze.squizz_domande(id int generated always as identity primary key, anno smallint not null, posizione smallint not null, filone text not null default 'x', difficolta smallint not null default 1, domanda text not null, giusta text not null, plausibile text not null, ignorante text not null, goliardica text not null, fonte text, verificata boolean not null default false);
create table bozze.missioni(id smallint primary key, titolo text not null, testo text not null, riuscita text not null, difficolta smallint not null, vista_da_mirko boolean not null default false, attiva boolean not null default true);
insert into bozze.missioni select g, 'Titolo finto ' || g, 'Testo segreto finto ' || g, 'Riuscita finta', 1 + g % 2, g > 35, true from generate_series(1, 99) g;
create table bozze.houston_prezzi(id int generated always as identity primary key, oggetto text not null, anno smallint not null, prezzo_lire bigint not null, tolleranza_perc smallint not null, difficolta smallint not null default 1, fonte text, verificata boolean not null default false, posizione smallint, riserva boolean not null default false);
insert into bozze.squizz_domande(anno,posizione,domanda,giusta,plausibile,ignorante,goliardica)
 select a,p,'Domanda finta numero ' || p || ' del ' || a || ', lunga abbastanza da andare a capo sul telefono?', 'Quella giusta', 'Quella plausibile, un po'' più lunga delle altre', 'Quella ignorante', 'Quella goliardica' from generate_series(1990,2000) a, generate_series(1,30) p where p not in (4,7,9,14,17,19,24);
insert into bozze.squizz_domande(anno,posizione,domanda,giusta,plausibile,ignorante,goliardica) select 1989, p, 'Domanda finta sul 1989?', 'Quella giusta', 'Plausibile', 'Ignorante', 'Goliardica' from generate_series(1,10) p;
insert into bozze.houston_prezzi(oggetto,anno,prezzo_lire,tolleranza_perc,posizione) select 'Un oggetto finto con un nome lungo', a, 1000,10,p from generate_series(1990,2000) a, unnest(array[7,17]) p;
insert into bozze.houston_prezzi (oggetto, anno, prezzo_lire, tolleranza_perc, posizione) values ('Una cosa finta e carissima', 1997, 48000000000, 10, 1);
