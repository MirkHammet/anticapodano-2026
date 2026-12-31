-- Asta: sei offerte pronte sul telefono invece di tre (+500, +1.000, +2.000 oltre a +5.000, +10.000, +50.000).
alter table public.asta_stato alter column preset set default '{500,1000,2000,5000,10000,50000}';
update public.asta_stato set preset = '{500,1000,2000,5000,10000,50000}' where id = 1;
