-- Se la regia cambia schermata subito dopo "AGGIUDICATO!", la vendita vale: prima il lotto restava sospeso e il pezzo non arrivava.
create or replace function private.asta_pausa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.asta_lotti;
begin
  select * into l from public.asta_lotti where stato = 'aperto' for update;
  if not found then return null; end if;
  if l.migliore is null or clock_timestamp() < l.scade_il then
    update public.asta_lotti set stato = 'sospeso' where id = l.id;
  else
    update public.asta_lotti set stato = 'venduto' where id = l.id;
    insert into public.palline (profilo_id, gioco, motivo, riferimento, gadget_id, oro, aperta_il)
    values (l.migliore, 'asta', 'Comprato all''asta', 'lotto:' || l.id, l.gadget_id, l.oro, clock_timestamp());
  end if;
  return null;
end;
$$;
