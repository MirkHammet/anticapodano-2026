-- Asta: rilancio minimo di 500 lire (prima 1.000). La prima offerta resta `base`.
alter table public.asta_stato alter column passo set default 500;
update public.asta_stato set passo = 500 where id = 1;
