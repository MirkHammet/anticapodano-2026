-- Suoni della TV: il sottofondo può essere la soundtrack dell'attività, e la regia comanda effetti sonori e volume generale. Nessun dato viene toccato.
-- Va installata prima di pubblicare le pagine: quelle nuove leggono le due colonne nuove. Le pagine vecchie continuano a funzionare.
alter table public.musica_stato
  drop constraint musica_stato_modo_check,
  add constraint musica_stato_modo_check check (modo in ('auto', 'ferma', 'soundtrack')),
  add column effetti boolean not null default true,
  add column generale smallint not null default 100 check (generale between 0 and 100);
comment on column public.musica_stato.modo is 'auto = Spotify, quando il modulo in onda vuole il sottofondo; ferma = tace sempre; soundtrack = la musica originale del modulo in onda.';
comment on column public.musica_stato.volume is 'Volume del sottofondo, Spotify o soundtrack.';
comment on column public.musica_stato.effetti is 'Effetti sonori della TV accesi.';
comment on column public.musica_stato.generale is 'Volume di tutto ciò che esce dalla TV: sottofondo, effetti, brani dello Squizz e Fotten.';
-- Chi legge e chi comanda lo dicono già le regole della tabella: solo la regia.
grant update (effetti, generale) on public.musica_stato to authenticated;
