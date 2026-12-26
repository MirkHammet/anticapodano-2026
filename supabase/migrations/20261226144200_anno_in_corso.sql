alter table public.serata add column anno smallint check (anno between 1989 and 2000);
comment on column public.serata.anno is 'Anno che si sta ripercorrendo, scelto dalla regia. Lo leggono i moduli e la musica; null = nessun anno.';
grant update (anno) on public.serata to authenticated;
