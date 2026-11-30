-- Module Patient — registre maître (MPI) : démographie + numéro de dossier (NDP) + identifiants.
-- Le NDP est unique GLOBAL (séquence partagée) ; l'accès reste borné à l'établissement (facility_id).

-- Séquence globale du numéro de dossier (le préfixe, lui, est par établissement — voir 0027).
create sequence if not exists patient.record_number_seq as bigint start with 1 increment by 1;

create table if not exists patient.patients (
    id                      uuid primary key,
    facility_id             uuid not null,
    record_number           text not null,
    family_name             text not null,
    given_name              text not null,
    other_names             text,
    gender                  text not null default 'Unknown'
                            check (gender in ('Unknown', 'Male', 'Female', 'Other')),
    birth_date              date,
    birth_date_precision    text not null default 'Day'
                            check (birth_date_precision in ('Day', 'Month', 'Year')),
    birth_date_estimated    boolean not null default false,
    deceased                boolean not null default false,
    deceased_on             date,
    phone                   text,
    email                   text,
    marital_status          text check (marital_status in ('Unknown', 'Single', 'Married', 'Widowed', 'Divorced', 'Separated', 'Partner')),
    nationality_code        text,
    country_code            text,
    region_code             text,
    prefecture_code         text,
    commune_code            text,
    locality                text,
    address_line            text,
    status                  text not null default 'Active'
                            check (status in ('Active', 'Inactive', 'Merged')),
    merged_into_id          uuid references patient.patients(id),
    notes                   text,
    created_on_utc          timestamptz not null default now(),
    updated_on_utc          timestamptz,
    constraint uq_patients_record_number unique (record_number)
);

create index if not exists ix_patients_facility on patient.patients(facility_id);
create index if not exists ix_patients_family_name on patient.patients(lower(family_name));
create index if not exists ix_patients_given_name on patient.patients(lower(given_name));
create index if not exists ix_patients_record_number on patient.patients(lower(record_number));

create table if not exists patient.patient_identifiers (
    id           uuid primary key,
    patient_id   uuid not null references patient.patients(id) on delete cascade,
    facility_id  uuid not null,
    system       text not null,
    value        text not null,
    use          text not null default 'Official'
                 check (use in ('Official', 'Secondary', 'Temp')),
    assigner     text,
    constraint uq_patient_identifiers unique (facility_id, system, value)
);

create index if not exists ix_patient_identifiers_patient on patient.patient_identifiers(patient_id);
