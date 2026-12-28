-- "Tutti" sono quelli col telefono collegato, non tutti gli iscritti: chi non c'è non ferma la domanda (28/12).
create or replace function private.squizz_rispondi(round bigint, scelta smallint, valore bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.squizz_round;
  ora timestamptz := clock_timestamp();
  io uuid := (select auth.uid());
  gia private.squizz_risposte;
begin
  if not private.e_membro() then raise exception 'Solo per gli invitati'; end if;
  -- "for update": una risposta non può infilarsi mentre il round si chiude.
  select * into r from public.squizz_round x where x.id = round for update;
  if not found then raise exception 'Domanda inesistente'; end if;
  select * into gia from private.squizz_risposte a where a.round_id = round and a.profilo_id = io;
  if not found then
    if r.stato <> 'aperto' or ora > r.scade_il + interval '1.2 seconds' then return jsonb_build_object('tardi', true); end if;
    if (r.tipo = 'prezzo' and (valore is null or valore < 0 or valore > 1000000000000))
       or (r.tipo <> 'prezzo' and (scelta is null or scelta not between 1 and 4)) then
      raise exception 'Risposta non valida';
    end if;
    insert into private.squizz_risposte (round_id, profilo_id, scelta, valore, ms)
    values (round, io, case when r.tipo <> 'prezzo' then scelta end, case when r.tipo = 'prezzo' then valore end,
            greatest(0, extract(epoch from ora - r.inizia_il) * 1000)::int)
    returning * into gia;
    update public.squizz_round x set risposto = x.risposto || io where x.id = round returning * into r;
    -- Collegato = il telefono si è fatto sentire da poco (lo fa ogni 20 secondi). La scadenza va indietro della tolleranza, così si può chiudere subito.
    if exists (select 1 from public.presenze p where p.visto_il > ora - interval '90 seconds')
       and not exists (select 1 from public.presenze p where p.visto_il > ora - interval '90 seconds' and not p.profilo_id = any (r.risposto)) then
      update public.squizz_round x set scade_il = least(x.scade_il, greatest(ora, x.inizia_il) - interval '1.2 seconds') where x.id = round;
    end if;
  end if;
  -- Chi rimanda la risposta perché la rete è caduta riceve quella già registrata.
  return jsonb_build_object('scelta', gia.scelta, 'valore', gia.valore);
end;
$$;
