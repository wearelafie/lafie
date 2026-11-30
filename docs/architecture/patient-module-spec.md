# Spec d'implémentation — Module **Patient** (Lafie)

> Statut : **cadrage prêt à implémenter**. Module socle (Phase 0) encore à l'état de squelette (4 couches câblées, aucune feature). Ce document fige le périmètre, le modèle de domaine, les décisions et le découpage en phases.

## 1. Contexte & objectifs

Le module **Patient** est le **registre maître des personnes soignées** (MPI — Master Patient Index) : démographie, identifiants (MRN interne, NIF/e-ID, AMU, INS…), proches et, plus tard, couverture. Toutes les features cliniques (Encounter, Clinical, Orders, **Pharmacy**, Laboratory, Billing) référencent un patient.

**Déclencheur immédiat** : le module **Pharmacie** identifie aujourd'hui les patients en **texte libre** (`patient_name` + `patient_reference`, colonne `patient_id uuid null` **réservée**). Livrer Patient V1 permet de **rattacher les prescriptions à un vrai dossier patient** (et, par la suite, Encounter, Laboratory, Billing).

**Références doc** :
- Catalogue des modules : [`modules.md`](modules.md) — *Patient = « Démographie, MPI, identifiants (INS/NIF/MRN), proches, couverture », FHIR `Patient` + `RelatedPerson`, Phase 0, dépend de Terminology.*
- Socle international : [`../conformite/01-socle-international.md`](../conformite/01-socle-international.md) — *identité via `Identifier` FHIR générique (`system` = OID/URI du pack) ; résolution PIXm/PDQm ; rien de spécifique pays dans le noyau.*
- Pack Togo : [`../conformite/02-togo.md`](../conformite/02-togo.md) — *pas d'INS national formalisé ; options NIF/e-ID, AMU, ou **MPI interne + `Identifier` à system propre** ; OpenHIE Client Registry ; interop DHIS2.*
- Protection des données : [`../conformite/05-protection-donnees.md`](../conformite/05-protection-donnees.md) + loi togolaise **2019-014** — données de santé sensibles, audit d'accès, hébergement local, consentement (module **DataProtection**).
- Mapping FHIR : [`../fhir/06-mapping-lafie.md`](../fhir/06-mapping-lafie.md).

## 2. Décisions d'architecture (à acter)

| # | Décision | Rationale |
|---|---|---|
| **D1** | **Patient scopé établissement** (`facility_id`) **pour l'accès** en V1, comme tout le reste de Lafie. | Cohérence avec le cloisonnement multi-tenant existant (`IEstablishmentGuard` / `RequireFacilityScope`). Le vrai **MPI inter-établissements** (CR OpenHIE, liaison PIXm) est **différé** (Phase 3). ⚠️ À distinguer de D2 : le *numéro de dossier* est global, mais **qui peut voir le dossier** reste borné à la facility. |
| **D2** | **Numéro de dossier patient (NDP) — code unique GLOBAL**, auto-généré, toujours présent, immuable. Forme : **`{préfixe}-{séquence}`**, ex. `PAT-000123`. Le **préfixe est configurable par établissement** (réglage du module **Administration**, défaut **`PAT`**) ; la **séquence est un compteur GLOBAL partagé** par tous les établissements, donc le NDP ne se répète jamais même si deux hôpitaux gardent le préfixe `PAT`. Les identifiants nationaux (NIF, AMU, INS) restent **optionnels**, stockés comme `Identifier` génériques (system + value). | **Demande utilisateur** : tous les patients ont un code unique servant de numéro de dossier, **préfixe paramétrable par hôpital (défaut PAT)**, numérotation **globale** retenue (unicité totale) — un NDP désigne un seul dossier dans tout Lafie. Colle à la convention déjà en place dans l'UI (pharmacie : « N° dossier » placeholder `PAT-00123` ; recherche globale « …un patient, un dossier… »). Aligne 01-socle (Identifier générique) et 02-togo. |
| **D3** | **Date de naissance imprécise tolérée** : `birth_date` (DateOnly) + `birth_date_precision` (`Day`/`Month`/`Year`) + `birth_date_estimated` (bool). | Contexte Togo : DOB exacte souvent inconnue (FHIR `Patient.birthDate` + extension `data-absent-reason`/précision). |
| **D4** | **Modèle mappable FHIR R4 `Patient`** mais **persisté en forme domaine** (tables relationnelles), pas en JSON FHIR source de vérité. La sérialisation FHIR (Firely SDK) viendra via le module **Interop**. | Conforme à 06-mapping-lafie (« stocker la forme domaine »). |
| **D5** | **Exposition inter-module via `Lafie.Shared`** : port public `IPatientDirectory` (lecture seule : existence + `FacilityId` + résumé). Pharmacy/Encounter/… l'injectent pour **valider `patientId` appartient à la facility**. Aucun module ne référence `Lafie.Patient.*` directement (règle modules.md §Dépendances). | Permet le rattachement pharmacie sans couplage dur ; respecte les frontières DDD. |
| **D6** | **Audit d'accès** (consultation d'un dossier patient) journalisé (ATNA-like, BuildingBlock existant) dès V1. | Donnée de santé sensible — loi 2019-014 / RGPD. |
| **D7** | **Dédoublonnage / merge** (fusion de doublons MPI) **différé** (Phase 2/3), mais le schéma prévoit `status` (Active/Inactive/**Merged**) + `merged_into_id` dès le départ pour éviter une migration douloureuse. | Anticipe sans sur-ingénierie. |

## 3. Périmètre par phase

### Phase 1 — **MPI & démographie** (V1, débloque Pharmacie) ⬅️ *cible immédiate*
Dossier patient facility-scopé : démographie cœur + identifiants multiples + recherche + rattachement pharmacie.

### Phase 2 — **Proches, contacts & couverture légère**
`RelatedPerson` (proches/contacts d'urgence), coordonnées multiples, langue/communication, et couverture minimale (en attendant le module Insurance).

### Phase 3 — **MPI inter-établissements & interop**
Résolution d'identité cross-tenant (PIXm/PDQm), dédoublonnage/merge, export FHIR `Patient`/`RelatedPerson` (Interop), alimentation DHIS2/CR OpenHIE.

---

## 4. Modèle de domaine — Phase 1

Module = 4 projets : `Lafie.Patient.{Domain,Application,Infrastructure,Api}`. Schéma Postgres **`patient`** (déjà créé par `0001_schemas.sql`).

### 4.1 Agrégat racine `Patient` (`AggregateRoot<Guid>`)

Gabarit : identique à `Supplier`/`Medication` (ctor privé + `static Create → Result<Patient>` + mutations `Result` + `Rehydrate` + `Touch()`, `Clamp` pour borner les chaînes).

| Propriété | Type | Notes |
|---|---|---|
| `FacilityId` | `Guid` | obligatoire (D1) — borne l'accès |
| `RecordNumber` (NDP) | `string` | **numéro de dossier**, auto-généré, **unique global**, immuable, format `PAT-000123` (D2). *(équivaut au MRN FHIR)* |
| `FamilyName` | `string` | obligatoire |
| `GivenName` | `string` | obligatoire |
| `OtherNames` | `string?` | 2e prénom / nom d'usage |
| `Gender` | `Gender` enum | `Unknown/Male/Female/Other` (FHIR administrative-gender) |
| `BirthDate` | `DateOnly?` | D3 |
| `BirthDatePrecision` | `BirthDatePrecision` enum | `Day/Month/Year` |
| `BirthDateEstimated` | `bool` | D3 |
| `Deceased` | `bool` | |
| `DeceasedOn` | `DateOnly?` | |
| `Phone` | `string?` | mobile (clé Togo) |
| `Email` | `string?` | |
| `MaritalStatus` | `MaritalStatus?` enum | FHIR marital-status |
| `NationalityCode` | `string?` | ISO 3166-1 alpha-2 |
| **Adresse structurée** | VO `PatientAddress?` | pays ISO, région/préfecture/commune, localité, ligne, GPS optionnel — **réutiliser le VO d'adresse d'Organization** (même structure que `HealthcareFacility`) |
| `Status` | `PatientStatus` enum | `Active/Inactive/Merged` (D7) |
| `MergedIntoId` | `Guid?` | réservé (D7) |
| `Notes` | `string?` | |
| `CreatedOnUtc` / `UpdatedOnUtc` | `DateTimeOffset` | |

**Règles `Create`** : `FacilityId` non vide ; `FamilyName`/`GivenName` obligatoires ; si `BirthDate` renseignée, non future ; `DeceasedOn` ⇒ `Deceased=true` ; **NDP fourni par le handler** (service de génération global), pas par le domaine ; jamais modifiable ensuite.
**Mutations** : `EditDemographics(...)`, `MarkDeceased(date)`, `SetStatus(active)`, `AddIdentifier/RemoveIdentifier` (voir 4.2), `MergeInto(targetId)` (Phase 3, mais signature réservée).

### 4.2 Entité enfant `PatientIdentifier`

Table `patient.patient_identifiers` (FK `patient_id` cascade). Un patient a 0..N identifiants nationaux **plus** son MRN.

| Colonne | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `patient_id` | uuid | FK → patients, cascade |
| `system` | text | URI/OID du référentiel (ex. `urn:lafie:nif:tg`, `urn:lafie:amu:tg`, `urn:oid:…` INS) |
| `value` | text | la valeur |
| `use` | text | `Official/Secondary/Temp` (FHIR identifier-use) |
| `assigner` | text? | organisme émetteur |
| **Contrainte** | `unique (facility_id, system, value)` | pas deux patients avec le même NIF dans un établissement ; dupliquer `facility_id` sur la ligne pour cette contrainte, ou l'imposer via index applicatif au handler |

> Le **NDP** vit comme **colonne dénormalisée** sur `patients` (toujours présent, 1:1, `unique` global) **et** est reflété en `Identifier` FHIR (`use: official`, `system: urn:lafie:ndp`) à la sérialisation. Les identifiants nationaux vivent dans la table enfant.

### 4.3 Enums

`Gender`, `BirthDatePrecision`, `MaritalStatus`, `PatientStatus`, `IdentifierUse` — fichiers `*Enums.cs` dans Domain, écrits/lus en `ToString()`/`Enum.Parse` (gotcha Dapper enum du module Pharmacie).

## 5. Application (CQRS — Mediator)

Dossier `Lafie.Patient.Application/Registry/`.

**Commands** (`IRequest<Result<…>>`) :
- `RegisterPatientCommand` (démographie + identifiants initiaux) → génère MRN, valide unicité des identifiants, `Patient.Create`, persiste en transaction.
- `UpdatePatientDemographicsCommand`
- `AddPatientIdentifierCommand` / `RemovePatientIdentifierCommand` (valide unicité `(facility, system, value)`)
- `MarkPatientDeceasedCommand`
- `SetPatientStatusCommand`

**Queries** :
- `SearchPatientsQuery(facilityId, filter)` — filtre `search` (nom/MRN/identifiant), `gender`, `status`, pagination. **Liste = filtres + bouton Rechercher explicite** (règle projet, pas d'auto-search).
- `GetPatientQuery(id)` — détail + identifiants. **Journalise l'accès** (D6).

**Ports** (interfaces, impl. en Infrastructure) :
- `IPatientRepository` : `AddAsync(patient, identifiers, tx)`, `GetByIdAsync`, `FindAsync`, `SearchAsync`, `UpdateAsync`, identifiers CRUD, `IdentifierExistsAsync(facility, system, value)`, `NextRecordNumberAsync()` (ou service dédié `IRecordNumberGenerator`).

**Génération NDP** : service `IRecordNumberGenerator` (Infrastructure). Deux éléments combinés :
- **Préfixe** = réglage de l'établissement (`HealthcareFacility.PatientRecordPrefix`, défaut `PAT`), lu au moment de l'enregistrement via le port établissement (voir §8bis).
- **Séquence** = **compteur global unique** via une **séquence Postgres** `patient.record_number_seq`, lue **dans la transaction d'enregistrement** (`select nextval(...)`) → atomicité, aucune collision même en création concurrente, et unicité globale indépendante du préfixe.
- **Format** : `{prefix}-{seq:000000}` (6 chiffres zero-paddés), ex. `PAT-000123`, `CHU-000124`. Le padding `000000` reprend l'exemple UI `PAT-00123`.

> Comme la séquence est globale, les numéros d'un même hôpital ne sont pas contigus (ils s'entremêlent avec les autres établissements) — attendu et sans impact, l'unicité prime.

## 6. Infrastructure (Dapper + Npgsql)

- `PatientRepository` : patron Dapper du module Pharmacie — `using var connection = await connectionFactory.OpenConnectionAsync(ct)` par opération ; `RegisterPatient` **transactionnel** (patient + identifiants) ; alias `col as "Prop"` ; enums en `ToString()`, lus via record interne + `Enum.Parse` ; `date` → `DateOnly` (jamais `DateTime`) ; `count(*)::int`.
- Handler `TypeHandlers` `DateOnly`/`TimeOnly` déjà enregistrés globalement (gotcha connu).
- DI dans `PatientModule.AddPatientModule()` : `services.AddScoped<IPatientRepository, PatientRepository>();` + `IMrnGenerator`.

## 7. API (Minimal API)

Fichier `PatientEndpoints.cs`, enregistré par `app.MapPatientEndpoints()` dans `Program.cs`.

**byFacility** — `/facilities/{facilityId:guid}/patients`, chaque handler `guard.EnsureActiveFacility(facilityId)` :
- `GET ""` (recherche, `patient.read`)
- `POST ""` (enregistrer, `patient.manage`)

**byId** — `/patients`, `.RequireFacilityScope<IPatientRepository>("id", async (repo,id,ct) => (await repo.GetByIdAsync(id,ct))?.FacilityId)` :
- `GET /{id}` (détail, `patient.read`)
- `PUT /{id}` (démographie, `patient.manage`)
- `POST /{id}/identifiers` + `DELETE /{id}/identifiers/{identifierId}` (`patient.manage`)
- `POST /{id}/deceased` (`patient.manage`)
- `POST /{id}/status` (`patient.manage`)

> **Cloisonnement** : identique au module Pharmacie (audité conforme) — byFacility gardé par `EnsureActiveFacility`, byId par `RequireFacilityScope`. Aucun identifiant d'entité liée accepté d'une autre facility.

## 8. Permissions (migration Identity)

Modeler sur `0023_pharmacy_permissions.sql` :

```sql
insert into identity.permissions (code, group_name, description) values
  ('patient.read',   'patient', 'Consulter les dossiers patients'),
  ('patient.manage', 'patient', 'Créer et modifier les dossiers patients')
on conflict (code) do nothing;
-- FACILITY_ADMIN : read+manage ; DOCTOR/NURSE/MIDWIFE : read+manage ;
-- RECEPTIONIST/FRONTDESK (si rôle existant) : read+manage (enregistrement accueil) ;
-- PHARMACIST : patient.read (pour rattacher/vérifier les prescriptions).
```

## 8bis. Configuration dans Administration — préfixe du NDP (D2)

Le préfixe est une **propriété de l'établissement**, pas du module Patient — il se règle là où l'on configure déjà l'hôpital (module **Organization**, écran Administration → Établissements).

- **Domaine** : ajouter `PatientRecordPrefix` (string, défaut `PAT`) à l'agrégat `HealthcareFacility`, dans la section **Exploitation** (à côté de devise/langue/urgences). Validation : 2–8 caractères, **majuscules alphanumériques sans espace** (regex `^[A-Z0-9]{2,8}$`), normalisé en majuscules ; vide → `PAT`.
- **Application/API** : exposer le champ dans `UpdateFacility` (ou la commande dédiée de l'écran Exploitation) et dans la projection de lecture de l'établissement.
- **Frontend** : champ « Préfixe des numéros de dossier » dans le formulaire établissement (section Exploitation), aide « Laisser `PAT` par défaut ». i18n FR+EN.
- **Lecture par le module Patient** : via un port public `IFacilityDirectory`/l'API établissement existante dans `Lafie.Shared` (le générateur de NDP lit `PatientRecordPrefix` de la facility au moment de l'enregistrement, pas de référence directe à `Lafie.Organization.*`).
- **Changement de préfixe a posteriori** : n'affecte **que les futurs** NDP ; les dossiers déjà créés gardent leur numéro (immuable). À indiquer dans l'aide du champ.

## 9. Migrations SQL

- **`0027_patient_facility_prefix.sql`** : `alter table organization.facilities add column patient_record_prefix text not null default 'PAT'` (+ CHECK `patient_record_prefix ~ '^[A-Z0-9]{2,8}$'`). *(Numéro à ajuster selon le dernier appliqué ; la config vit dans le schéma `organization`.)*
- **`0028_patient_registry.sql`** : séquence globale `patient.record_number_seq` ; tables `patient.patients` (colonne `record_number` **`unique` global**, index recherche sur `lower(family_name)`, `lower(given_name)`, `record_number`), `patient.patient_identifiers` (FK cascade, `unique(facility_id, system, value)`), CHECK `status in ('Active','Inactive','Merged')`, CHECK `birth_date_precision in ('Day','Month','Year')`.
- **`0029_patient_permissions.sql`** : permissions ci-dessus.
- **`0030_pharmacy_prescription_patient_link.sql`** : (rattachement) — voir §11.
- Seed `db/seed/dev_patient.sql` : quelques patients par établissement (idempotent, marker `.Seed.`), réutilisables par le seed pharmacie.

## 10. Frontend (`clients/lafie-navigator`)

> ✅ **Le shell UI réserve déjà le module Patient** — gros gain : nav, onglet mobile, bouton d'action et i18n sont **déjà câblés**, il ne manque que les pages et leur branchement au routeur. Vérifié dans le code :
> - `app/nav/navModel.tsx` : entrée top-level **`patients`** (`/patients`) avec sous-menu `list` (`/patients`), `new` (`/patients/new`), `admissions` (`/patients/admissions`), `merge` (`/patients/merge`).
> - `app/layout/BottomNav.tsx` : onglet mobile **Patients** (icône People).
> - `app/layout/CommandBar.tsx` : bouton primaire **`command.newPatient`** (« Nouveau patient »).
> - `shared/i18n/index.ts` : `nav.patients`, `nav.sub.patients.{list,new,admissions,merge}`, `command.newPatient`, `dashboard.*.patientsToday` — **déjà en FR + EN**. La barre de recherche globale affiche déjà « Rechercher un patient, un dossier… ».
> - La pharmacie affiche déjà **« N° dossier »** (placeholder `PAT-00123`) → cohérent avec le NDP.

**À créer** (feature `src/features/patient/`) :
- `api.ts` : types + `getPatients/getPatient/registerPatient/updatePatient/addIdentifier/removeIdentifier/markDeceased/setStatus`.
- `PatientListPage` (route `/patients`) : liste filtres (recherche NDP/nom, sexe, statut) **+ bouton Rechercher** (pas d'auto-search) ; colonnes **N° dossier (NDP)** / nom / sexe / âge / établissement / statut.
- `PatientRegisterPage` ou drawer (route `/patients/new`, et réutilisé par le bouton CommandBar) : démographie + **identifiants nationaux dynamiques** (system/value/use). Le NDP n'est **pas** saisi — il est **attribué par le serveur** et affiché en lecture seule après création.
- `PatientDetailPage` (route by-id) : onglets **Identité** / **Identifiants** / (Proches — Phase 2) / (Admissions, Prescriptions — liens vers autres modules, plus tard).
- `/patients/admissions` et `/patients/merge` : **laisser en `PlaceholderPage`** en V1 (admissions = module Encounter/ADT ; merge = Phase 3). Ne pas les implémenter maintenant, juste ne pas casser la nav.

**Branchement** : ajouter `PatientListPage`/`PatientRegisterPage`/`PatientDetailPage` à la map `implemented` du routeur (`app/router/router.tsx`) + routes détail dans `extraRoutes`. Compléter le bloc i18n `patient.*` (champs de formulaire, colonnes) FR puis EN. `EstablishmentField` + `useActiveFacility`. **Build validé via `npm run build`**.

## 11. Rattachement Pharmacie (clôt la dette technique)

1. `Lafie.Shared` : port `IPatientDirectory { Task<PatientRef?> FindAsync(Guid patientId, CancellationToken ct); }` où `PatientRef { Guid Id; Guid FacilityId; string RecordNumber; string DisplayName; PatientStatus Status; }`. Impl. dans `Lafie.Patient.Infrastructure`, enregistrée par `AddPatientModule`.
2. Pharmacie `CreatePrescriptionCommand` : accepter un `patientId` **optionnel**. Si fourni → `IPatientDirectory.FindAsync` ; **valider `ref.FacilityId == command.FacilityId`** (même garde croisée que les médicaments) et `Status == Active` ; renseigner `patient_id`, **figer `patient_reference` = le NDP (`PAT-…`)** et `patient_name` = `DisplayName` depuis le dossier (dénormalisation pour l'historique — le champ « N° dossier » déjà affiché se remplit donc tout seul). Le texte libre reste accepté si `patientId` absent (rétrocompat).
3. Migration `0029…` : la colonne `patient_id` existe déjà (réservée) — ajouter si utile un index + (optionnel) FK logique inter-schéma **non** contrainte physiquement (règle : pas de FK dure entre schémas de modules ; cohérence applicative via le port).
4. Frontend pharmacie : le drawer de création de prescription propose un **sélecteur de patient** (recherche MPI) en plus de la saisie libre.

## 12. Tests & vérification

- **Unit** (domaine + handlers) : `Create` (règles nom/DOB future), unicité identifiants, `MarkDeceased`, `SetStatus`.
- **Intégration Testcontainers** : `PatientRepository` sur vrai PostgreSQL (register + search + identifiers + unicité) ; **génération NDP concurrente** → NDP tous distincts, séquence globale sans collision ; **préfixe configurable** → établissement avec préfixe `CHU` produit `CHU-…`, défaut produit `PAT-…`, et deux établissements gardant `PAT` n'entrent jamais en collision (séquence globale).
- **Cloisonnement (live, comme l'audit pharmacie)** : token scopé A → by-id patient de B = **403** ; liste scopée B = **403** ; enregistrement A référencant un identifiant déjà pris = **400** ; super-admin `*` = bypass.
- **Rattachement** : prescription A avec `patientId` de B → **refus** ; avec patient A actif → OK, `patient_id` renseigné, `Dispensation …` tracée.
- Builds : `dotnet build` 0 erreur ; `npm run build` + oxlint verts.

## 13. Livraison

Git-flow habituel, **phase par phase** avec validation entre chaque : `feature/patient-registry` → PR develop → PR main (2 PRs). Commits incrémentaux, **sans empreinte IA**. **Aucun `git push` sans accord explicite.** Rebuild Docker (`api` + `web`) après merge.

## 14. Hors périmètre V1 (rappel)

RelatedPerson/proches, couverture/assurance (module Insurance), dédoublonnage/merge effectif, MPI inter-établissements & PIXm/PDQm, export FHIR `Patient` (Interop), alimentation DHIS2/CR, consentement (module DataProtection) — tous **différés** (Phases 2/3), schéma déjà compatible (`status=Merged`, `merged_into_id`).
