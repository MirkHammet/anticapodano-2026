-- Le sigle vere si caricano dal profilo di regia, come icone e presentazioni: così chi gioca non le vede passare.
-- La funzione scrive soltanto e restituisce quante righe ha scritto. Il resto del quiz vero resta chiuso.
do $$
declare
  prima text;
  dopo text;
  vecchio constant text := 'not in (''icone'', ''anni_schede'')';
begin
  select pg_get_functiondef(p.oid) into strict prima from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = 'bozze_carica';
  if strpos(prima, vecchio) = 0 then raise exception 'In private.bozze_carica non trovo: %', vecchio; end if;
  dopo := replace(prima, vecchio, 'not in (''icone'', ''anni_schede'', ''squizz_cartoni'')');
  execute dopo;
end $$;
