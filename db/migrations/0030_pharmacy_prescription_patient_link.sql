-- Module Pharmacy — rattachement des prescriptions au registre patient.
-- La colonne pharmacy.prescriptions.patient_id existe déjà (réservée, migration 0026).
-- Pas de FK physique inter-schémas (cohérence applicative via le port IPatientDirectory) ;
-- on indexe simplement pour retrouver les prescriptions d'un patient.
create index if not exists ix_prescriptions_patient on pharmacy.prescriptions(patient_id)
    where patient_id is not null;
