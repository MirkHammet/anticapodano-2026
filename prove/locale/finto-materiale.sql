-- Icone, pagine degli anni e materiale di prova finti, per gli schermi.
insert into bozze.icone (id, anno, nome, frase) select g, 1990 + (g - 1) / 2, 'Icona vera ' || g, 'Grido segreto' from generate_series(1, 22) g;
insert into bozze_test.icone (id, anno, nome, frase) select g, 1990 + (g - 1) / 2, 'Icona di prova col nome lungo ' || g, 'Un grido di battaglia abbastanza lungo da andare a capo' from generate_series(1, 22) g;
insert into bozze.anni_schede (anno, ordine, tipo, data, titolo, testo, immagine) select a, g, 'televisione', '3 luglio', 'Titolo lungo di una pagina', 'Un testo di settantacinque caratteri, da leggere da lontano senza fatica, sì.',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==' from generate_series(1989, 1992) a, generate_series(1, 3) g;
insert into bozze.anni_schede (anno, ordine, tipo, titolo, testo) select a, 0, 'apertura', 'Apertura finta', 'Chi andava in seconda elementare' from generate_series(1989, 1992) a;
insert into bozze_test.squizz_domande (anno, posizione, domanda, giusta, plausibile, ignorante, goliardica) select 1991, p, 'Domanda di prova ' || p, 'A', 'B', 'C', 'D' from generate_series(1, 6) p where p <> 4;
insert into bozze_test.missioni (id, titolo, testo, riuscita, difficolta, vista_da_mirko) overriding system value select g, 'Missione di prova ' || g, 'Testo di prova', 'x', 1, g > 5 from generate_series(1, 8) g;
insert into bozze.tombola_voci (posizione, testo, provocabile) select g, 'Evento finto ' || g || case when g % 5 = 3 then ' col testo più lungo' else '' end || case when g % 5 < 2 then ' P' else '' end, g % 5 < 2 from generate_series(1, 80) g;
