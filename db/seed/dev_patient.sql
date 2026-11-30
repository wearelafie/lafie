-- Jeu de données de DÉVELOPPEMENT — module Patient (registre / MPI). Idempotent.
-- CHU = 0a..01, Clinique Biasa = 0a..02. Numéros de dossier (NDP) explicites ; la séquence
-- globale est ensuite avancée pour éviter toute collision avec les prochains enregistrements.

insert into patient.patients
    (id, facility_id, record_number, family_name, given_name, other_names, gender, birth_date, birth_date_precision,
     birth_date_estimated, deceased, phone, email, marital_status, nationality_code, country_code, locality, status, created_on_utc)
values
    ('0e000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'PAT-000001', 'Koffi', 'Ama', null, 'Female', '1990-04-12', 'Day', false, false, '+228 90 11 22 33', null, 'Married', 'TG', 'TG', 'Lomé', 'Active', now()),
    ('0e000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'PAT-000002', 'Mensah', 'Kodjo', null, 'Male', '1978-01-01', 'Year', true, false, '+228 91 44 55 66', null, 'Single', 'TG', 'TG', 'Lomé', 'Active', now()),
    ('0e000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000002', 'PAT-000003', 'Agbeko', 'Afi', null, 'Female', '2015-09-30', 'Day', false, false, null, null, null, 'TG', 'TG', 'Kara', 'Active', now())
on conflict (id) do nothing;

insert into patient.patient_identifiers (id, patient_id, facility_id, system, value, use, assigner)
values
    ('0e100000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'urn:lafie:nif:tg', 'NIF-1990-0412', 'Official', 'DGDN Togo'),
    ('0e100000-0000-4000-8000-000000000002', '0e000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'urn:lafie:amu:tg', 'AMU-000123', 'Secondary', 'INAM')
on conflict (id) do nothing;

-- Avance la séquence globale au-delà des NDP seedés (idempotent).
select setval('patient.record_number_seq', greatest((select last_value from patient.record_number_seq), 3));
