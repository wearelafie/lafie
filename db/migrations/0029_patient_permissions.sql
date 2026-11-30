-- Module Identity — permissions fines du module Patient.
-- FK role_permissions.permission_code -> permissions.code, donc les codes doivent exister d'abord.
insert into identity.permissions (code, group_name, description) values
    ('patient.read',   'patient', 'Consulter les dossiers patients'),
    ('patient.manage', 'patient', 'Créer et modifier les dossiers patients')
on conflict (code) do nothing;

-- Admin établissement : accès complet au registre patient.
insert into identity.role_permissions (role_id, permission_code)
select r.id, p.code from identity.roles r join identity.permissions p on p.code = any(array[
    'patient.read', 'patient.manage'])
where r.code = 'FACILITY_ADMIN' and r.tenant_id is null
on conflict do nothing;

-- Soignants : création/consultation des dossiers.
insert into identity.role_permissions (role_id, permission_code)
select r.id, p.code from identity.roles r join identity.permissions p on p.code = any(array[
    'patient.read', 'patient.manage'])
where r.code in ('DOCTOR', 'NURSE', 'MIDWIFE') and r.tenant_id is null
on conflict do nothing;

-- Pharmacien : lecture des dossiers (pour rattacher / vérifier les prescriptions).
insert into identity.role_permissions (role_id, permission_code)
select r.id, p.code from identity.roles r join identity.permissions p on p.code = 'patient.read'
where r.code = 'PHARMACIST' and r.tenant_id is null
on conflict do nothing;
