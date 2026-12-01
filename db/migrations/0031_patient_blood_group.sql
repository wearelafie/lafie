-- Module Patient — ajout du groupe sanguin (ABO/Rhésus), optionnel (null = non renseigné).

alter table patient.patients
    add column if not exists blood_group text
    check (blood_group in ('APos', 'ANeg', 'BPos', 'BNeg', 'ABPos', 'ABNeg', 'OPos', 'ONeg'));
