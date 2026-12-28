-- La Ruota gira 10 secondi invece di 14, con la stessa proporzione tra lancio e frenata (vedi CODA_MS in Ruota.tsx).
alter table public.rota_giri alter column fermo_il set default clock_timestamp() + interval '10 seconds';
