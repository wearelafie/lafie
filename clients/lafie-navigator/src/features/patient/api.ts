import { del, getJson, postJson, putJson } from '@shared/api/http'
import type { PagedResult } from '@features/organization/api'

// --- Référentiels ---
export const GENDERS = ['Unknown', 'Male', 'Female', 'Other'] as const
export type Gender = (typeof GENDERS)[number]

export const BIRTH_DATE_PRECISIONS = ['Day', 'Month', 'Year'] as const
export type BirthDatePrecision = (typeof BIRTH_DATE_PRECISIONS)[number]

export const MARITAL_STATUSES = ['Unknown', 'Single', 'Married', 'Widowed', 'Divorced', 'Separated', 'Partner'] as const
export type MaritalStatus = (typeof MARITAL_STATUSES)[number]

export const BLOOD_GROUPS = ['APos', 'ANeg', 'BPos', 'BNeg', 'ABPos', 'ABNeg', 'OPos', 'ONeg'] as const
export type BloodGroup = (typeof BLOOD_GROUPS)[number]

export const PATIENT_STATUSES = ['Active', 'Inactive', 'Merged'] as const
export type PatientStatus = (typeof PATIENT_STATUSES)[number]

export const IDENTIFIER_USES = ['Official', 'Secondary', 'Temp'] as const
export type IdentifierUse = (typeof IDENTIFIER_USES)[number]

// --- Modèles ---
export type Patient = {
  id: string
  facilityId: string
  recordNumber: string
  familyName: string
  givenName: string
  otherNames: string | null
  gender: Gender
  birthDate: string | null
  birthDatePrecision: BirthDatePrecision
  birthDateEstimated: boolean
  deceased: boolean
  deceasedOn: string | null
  phone: string | null
  status: PatientStatus
  createdOnUtc: string
}

export type PatientIdentifier = {
  id: string
  system: string
  value: string
  use: IdentifierUse
  assigner: string | null
}

export type PatientDetail = Patient & {
  email: string | null
  maritalStatus: string | null
  bloodGroup: string | null
  nationalityCode: string | null
  countryCode: string | null
  regionCode: string | null
  prefectureCode: string | null
  communeCode: string | null
  locality: string | null
  addressLine: string | null
  notes: string | null
  visitDate: string | null
  updatedOnUtc: string | null
  identifiers: PatientIdentifier[]
}

export const AGE_BANDS = ['0-1', '1-5', '5-18', '18-65', '65+'] as const
export type AgeBand = (typeof AGE_BANDS)[number]

export type PatientFilter = {
  search?: string; gender?: string; status?: string; bloodGroup?: string; ageBand?: string; deceased?: boolean
  page?: number; pageSize?: number
}

export type IdentifierInput = { system: string; value: string; use?: string | null; assigner?: string | null }

export type RegisterPatientInput = {
  familyName: string
  givenName: string
  otherNames?: string | null
  gender?: string | null
  birthDate?: string | null
  birthDatePrecision?: string | null
  birthDateEstimated: boolean
  phone?: string | null
  email?: string | null
  maritalStatus?: string | null
  bloodGroup?: string | null
  nationalityCode?: string | null
  countryCode?: string | null
  regionCode?: string | null
  prefectureCode?: string | null
  communeCode?: string | null
  locality?: string | null
  addressLine?: string | null
  notes?: string | null
  visitDate?: string | null
  identifiers?: IdentifierInput[]
}

export type UpdatePatientInput = Omit<RegisterPatientInput, 'identifiers'>

export const patientKeys = {
  list: (facilityId: string, f: PatientFilter) => ['patients', facilityId, f] as const,
  detail: (id: string) => ['patient', id] as const,
}

export const getPatients = (facilityId: string, f: PatientFilter) => {
  const q = new URLSearchParams()
  if (f.search) q.set('search', f.search)
  if (f.gender) q.set('gender', f.gender)
  if (f.status) q.set('status', f.status)
  if (f.bloodGroup) q.set('bloodGroup', f.bloodGroup)
  if (f.ageBand) q.set('ageBand', f.ageBand)
  if (f.deceased !== undefined) q.set('deceased', String(f.deceased))
  q.set('page', String(f.page ?? 1))
  q.set('pageSize', String(f.pageSize ?? 20))
  return getJson<PagedResult<Patient>>(`/api/facilities/${facilityId}/patients?${q}`)
}

export const getPatient = (id: string) => getJson<PatientDetail>(`/api/patients/${id}`)

export const registerPatient = (facilityId: string, body: RegisterPatientInput) =>
  postJson<{ id: string }>(`/api/facilities/${facilityId}/patients`, body)

export const updatePatient = (id: string, body: UpdatePatientInput) => putJson(`/api/patients/${id}`, body)

export const addIdentifier = (id: string, body: IdentifierInput) =>
  postJson<{ id: string }>(`/api/patients/${id}/identifiers`, body)

export const removeIdentifier = (id: string, identifierId: string) => del(`/api/patients/${id}/identifiers/${identifierId}`)

export const markPatientDeceased = (id: string, deceasedOn: string | null) =>
  postJson<void>(`/api/patients/${id}/deceased`, { deceasedOn })

export const setPatientStatus = (id: string, active: boolean) =>
  postJson<void>(`/api/patients/${id}/status`, { active })

export const mergePatients = (sourceId: string, targetId: string) =>
  postJson<void>(`/api/patients/${sourceId}/merge`, { targetId })
