-- Module Organization — préfixe configurable des numéros de dossier patient (NDP).
-- Chaque établissement choisit son préfixe (défaut 'PAT') ; la séquence du numéro, elle,
-- est globale (voir 0028_patient_registry.sql), donc le NDP reste unique dans tout Lafie.
alter table organization.organizations
    add column if not exists patient_record_prefix text not null default 'PAT';

-- Préfixe : 2 à 8 caractères, lettres majuscules ou chiffres (aligne la validation du domaine).
alter table organization.organizations
    drop constraint if exists ck_organizations_patient_record_prefix;
alter table organization.organizations
    add constraint ck_organizations_patient_record_prefix
    check (patient_record_prefix ~ '^[A-Z0-9]{2,8}$');
