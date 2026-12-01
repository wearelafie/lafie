-- Module Patient — ajout de la date de venue (date de première venue / d'arrivée), optionnelle.

alter table patient.patients
    add column if not exists visit_date date;
