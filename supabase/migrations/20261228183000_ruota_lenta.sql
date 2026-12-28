-- La Ruota gira più a lungo: una bella scrollata, poi rallenta piano e gli ultimi spicchi si leggono uno per uno.
alter table public.rota_giri alter column fermo_il set default clock_timestamp() + interval '14 seconds';
