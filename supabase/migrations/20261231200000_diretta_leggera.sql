-- Tabelle che la diretta non deve seguire: battiti della TV, cataloghi fermi, giochi tolti. Pesavano di continuo sul database.
alter publication supabase_realtime drop table public.tv_stato, public.musica_tv, public.musica_playlist, public.gadget,
  public.rota_spicchi, public.icone_stato, public.icone_scontri, public.diagnosi_referti;
