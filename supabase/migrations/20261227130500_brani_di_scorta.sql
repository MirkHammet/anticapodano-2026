-- Oltre ai cinque brani di base per anno (4, 9, 14, 19, 24), dieci di scorta alle posizioni 31-40.
-- Il motore dello Squizz per ora usa solo quelli di base.
alter table bozze.squizz_brani drop constraint squizz_brani_posizione_check;
alter table bozze.squizz_brani add constraint squizz_brani_posizione_check
  check (posizione in (4, 9, 14, 19, 24) or posizione between 31 and 40);
