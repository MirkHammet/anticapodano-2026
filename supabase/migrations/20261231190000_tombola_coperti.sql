-- "È successo qualcosa?" mostra solo gli eventi coperti (Mirko, 31/12). Si aggiunge soltanto: partita, cartelle e premi non cambiano.
create function private.tombola_coperti() returns setof smallint
language sql stable security definer set search_path = '' as $$
  select e.id from private.tombola_eventi e where private.e_membro() and e.coperto order by e.id;
$$;
create function public.tombola_coperti() returns setof smallint
language sql stable set search_path = '' as $$ select * from private.tombola_coperti(); $$;
revoke all on function private.tombola_coperti(), public.tombola_coperti() from public, anon;
grant execute on function private.tombola_coperti(), public.tombola_coperti() to authenticated, service_role;
