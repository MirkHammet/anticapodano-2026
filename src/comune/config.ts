// Valori pubblici per costruzione: la chiave publishable è fatta per stare nel browser.
// La protezione dei dati sta nelle regole RLS del database.
export const SUPABASE_URL = 'https://zusyxuhszfxjoxpdjpdp.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_gDqALbaOfWy3MHV9UUB1CA_L3QizZKc'
/** Mezzanotte vera: la regia può spostarla solo per fare prove. */
export const MEZZANOTTE = '2027-01-01T00:00:00+01:00'
/** Identificativo pubblico dell'app su developer.spotify.com, visibile a chiunque per costruzione. Mai il client secret. */
export const SPOTIFY_CLIENT_ID: string = import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '1b9bde1543ce4223a0173a11dcd4cba2'
