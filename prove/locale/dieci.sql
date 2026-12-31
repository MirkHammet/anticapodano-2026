-- Altri cinque invitati, per arrivare a dieci telefoni: solo per medico.mjs, le altre prove contano su cinque.
insert into auth.users select ('00000000-0000-0000-0000-0000000000' || g)::uuid from generate_series(11, 15) g;
insert into public.profili (id, nome, slug, ruolo) select ('00000000-0000-0000-0000-0000000000' || g)::uuid, 'P' || g, 'p' || g, 'ospite' from generate_series(11, 15) g;
