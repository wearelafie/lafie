import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Dropdown, Field, Input, Option, Spinner, Textarea, makeStyles, tokens } from '@fluentui/react-components'
import { Add20Regular, Delete20Regular } from '@fluentui/react-icons'
import { FormDrawer } from '@shared/components'
import {
  GENDERS, BIRTH_DATE_PRECISIONS, MARITAL_STATUSES, BLOOD_GROUPS,
  getPatient, registerPatient, updatePatient, patientKeys,
  type RegisterPatientInput, type IdentifierInput,
} from '../api'

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalL },
  row: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalL },
  grow: { flex: 1, minWidth: 0, '& .fui-Dropdown': { minWidth: 0 } },
  lineRow: { display: 'flex', columnGap: tokens.spacingHorizontalM, alignItems: 'flex-end' },
  section: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalS, marginTop: tokens.spacingVerticalM },
  sectionTitle: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase300 },
  muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  error: { color: tokens.colorPaletteRedForeground1, fontSize: tokens.fontSizeBase200 },
})

// Âge entier déduit de la date de naissance, exprimé dans l'unité (jour/mois/année) choisie.
const ageInUnit = (birthDate: string, unit: string): string => {
  if (!birthDate) return ''
  const b = new Date(birthDate)
  if (Number.isNaN(b.getTime())) return ''
  const now = new Date()
  if (unit === 'Day') {
    const days = Math.floor((now.getTime() - b.getTime()) / 86_400_000)
    return days >= 0 ? String(days) : ''
  }
  if (unit === 'Month') {
    let mo = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth())
    if (now.getDate() < b.getDate()) mo--
    return mo >= 0 ? String(mo) : ''
  }
  let y = now.getFullYear() - b.getFullYear()
  const m = now.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) y--
  return y >= 0 ? String(y) : ''
}

// Date de naissance estimée à partir d'un âge saisi dans l'unité choisie, calée sur aujourd'hui.
const birthDateFromAge = (value: string, unit: string): string => {
  const n = Number.parseInt(value, 10)
  if (Number.isNaN(n) || n < 0) return ''
  const d = new Date()
  if (unit === 'Day') d.setDate(d.getDate() - n)
  else if (unit === 'Month') d.setMonth(d.getMonth() - n)
  else d.setFullYear(d.getFullYear() - n)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type IdDraft = { system: string; value: string; use: string }
const emptyId: IdDraft = { system: '', value: '', use: 'Official' }

type Demo = {
  familyName: string; givenName: string; otherNames: string; gender: string
  birthDate: string; birthDatePrecision: string; birthDateEstimated: boolean; ageValue: string
  phone: string; email: string; maritalStatus: string; bloodGroup: string; visitDate: string; nationalityCode: string; locality: string; addressLine: string; notes: string
}
const emptyDemo: Demo = {
  familyName: '', givenName: '', otherNames: '', gender: 'Unknown',
  birthDate: '', birthDatePrecision: 'Day', birthDateEstimated: false, ageValue: '',
  phone: '', email: '', maritalStatus: '', bloodGroup: '', visitDate: '', nationalityCode: 'TG', locality: '', addressLine: '', notes: '',
}

const toInput = (d: Demo): Omit<RegisterPatientInput, 'identifiers'> => ({
  familyName: d.familyName.trim(), givenName: d.givenName.trim(), otherNames: d.otherNames.trim() || null,
  gender: d.gender, birthDate: d.birthDate || null, birthDatePrecision: d.birthDatePrecision, birthDateEstimated: d.birthDateEstimated,
  phone: d.phone.trim() || null, email: d.email.trim() || null, maritalStatus: d.maritalStatus || null,
  bloodGroup: d.bloodGroup || null, visitDate: d.visitDate || null,
  nationalityCode: d.nationalityCode.trim() || null, countryCode: 'TG', locality: d.locality.trim() || null,
  addressLine: d.addressLine.trim() || null, notes: d.notes.trim() || null,
})

/**
 * Tiroir de création / édition d'un patient. `editId` null => création (avec identifiants initiaux) ;
 * sinon édition (préremplissage depuis le détail chargé). `onSaved` est appelé après succès.
 */
export function PatientFormDrawer({ open, onOpenChange, facilityId, editId, onSaved }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  facilityId: string
  editId: string | null
  onSaved?: () => void
}) {
  const styles = useStyles()
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const [demo, setDemo] = useState<Demo>({ ...emptyDemo })
  const [ids, setIds] = useState<IdDraft[]>([])
  const setDemoField = (k: keyof Demo, v: string | boolean) => setDemo((s) => ({ ...s, [k]: v }))

  const editQuery = useQuery({
    queryKey: patientKeys.detail(editId ?? ''),
    queryFn: () => getPatient(editId!),
    enabled: open && !!editId,
  })

  // (Ré)initialise le formulaire à l'ouverture : vide en création, prérempli en édition.
  useEffect(() => {
    if (!open) return
    if (!editId) { setDemo({ ...emptyDemo }); setIds([]); return }
    const d = editQuery.data
    if (!d) return
    setDemo({
      familyName: d.familyName, givenName: d.givenName, otherNames: d.otherNames ?? '', gender: d.gender,
      birthDate: d.birthDate ?? '', birthDatePrecision: d.birthDatePrecision, birthDateEstimated: d.birthDateEstimated,
      ageValue: ageInUnit(d.birthDate ?? '', d.birthDatePrecision),
      phone: d.phone ?? '', email: d.email ?? '', maritalStatus: d.maritalStatus ?? '', bloodGroup: d.bloodGroup ?? '', visitDate: d.visitDate ?? '', nationalityCode: d.nationalityCode ?? '',
      locality: d.locality ?? '', addressLine: d.addressLine ?? '', notes: d.notes ?? '',
    })
  }, [open, editId, editQuery.data])

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editId) { await updatePatient(editId, toInput(demo)); return }
      const identifiers: IdentifierInput[] = ids
        .filter((i) => i.system.trim() && i.value.trim())
        .map((i) => ({ system: i.system.trim(), value: i.value.trim(), use: i.use }))
      await registerPatient(facilityId, { ...toInput(demo), identifiers })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patients', facilityId] })
      if (editId) void queryClient.invalidateQueries({ queryKey: patientKeys.detail(editId) })
      onSaved?.()
      onOpenChange(false)
    },
  })

  const canSave = demo.familyName.trim() !== '' && demo.givenName.trim() !== '' && !saveMut.isPending

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={editId ? t('patient.edit') : t('patient.new')}
      onSubmit={() => { if (canSave) saveMut.mutate() }}
      footer={<>
        <Button appearance="secondary" type="button" onClick={() => onOpenChange(false)}>{t('actions.cancel')}</Button>
        <Button appearance="primary" type="submit" disabled={!canSave} icon={saveMut.isPending ? <Spinner size="tiny" /> : <Add20Regular />}>
          {editId ? t('actions.save') : t('actions.create')}
        </Button>
      </>}>
      <div className={styles.form}>
        {!editId && <span className={styles.muted}>{t('patient.recordNumberHint')}</span>}
        {editId && editQuery.isLoading ? (
          <div className={styles.muted}><Spinner size="tiny" /></div>
        ) : (
          <>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.givenName')} required>
                <Input value={demo.givenName} onChange={(_, d) => setDemoField('givenName', d.value)} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.familyName')} required>
                <Input value={demo.familyName} onChange={(_, d) => setDemoField('familyName', d.value)} />
              </Field>
            </div>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.otherNames')}>
                <Input value={demo.otherNames} onChange={(_, d) => setDemoField('otherNames', d.value)} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.gender')}>
                <Dropdown value={t(`patient.genders.${demo.gender}`)} selectedOptions={[demo.gender]}
                  onOptionSelect={(_, d) => setDemoField('gender', d.optionValue ?? 'Unknown')}>
                  {GENDERS.map((g) => <Option key={g} value={g}>{t(`patient.genders.${g}`)}</Option>)}
                </Dropdown>
              </Field>
            </div>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.birthDate')}>
                <Input type="date" value={demo.birthDate}
                  onChange={(_, d) => setDemo((s) => ({ ...s, birthDate: d.value, ageValue: ageInUnit(d.value, s.birthDatePrecision), birthDateEstimated: false }))} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.age')}>
                <Input type="number" min={0} value={demo.ageValue}
                  onChange={(_, d) => { const v = d.value.replace(/[^0-9]/g, ''); setDemo((s) => ({ ...s, ageValue: v, birthDate: birthDateFromAge(v, s.birthDatePrecision), birthDateEstimated: v !== '' })) }} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.birthDatePrecision')}>
                <Dropdown value={t(`patient.precisions.${demo.birthDatePrecision}`)} selectedOptions={[demo.birthDatePrecision]}
                  onOptionSelect={(_, d) => { const u = d.optionValue ?? 'Day'; setDemo((s) => ({ ...s, birthDatePrecision: u, birthDate: s.ageValue !== '' ? birthDateFromAge(s.ageValue, u) : s.birthDate })) }}>
                  {BIRTH_DATE_PRECISIONS.map((p) => <Option key={p} value={p}>{t(`patient.precisions.${p}`)}</Option>)}
                </Dropdown>
              </Field>
            </div>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.maritalStatus')}>
                <Dropdown value={demo.maritalStatus ? t(`patient.maritalStatuses.${demo.maritalStatus}`) : t('patient.filters.all')}
                  selectedOptions={[demo.maritalStatus]} onOptionSelect={(_, d) => setDemoField('maritalStatus', d.optionValue ?? '')}>
                  <Option value="">{t('patient.filters.all')}</Option>
                  {MARITAL_STATUSES.map((m) => <Option key={m} value={m}>{t(`patient.maritalStatuses.${m}`)}</Option>)}
                </Dropdown>
              </Field>
              <Field className={styles.grow} label={t('patient.fields.bloodGroup')}>
                <Dropdown value={demo.bloodGroup ? t(`patient.bloodGroups.${demo.bloodGroup}`) : t('patient.filters.all')}
                  selectedOptions={[demo.bloodGroup]} onOptionSelect={(_, d) => setDemoField('bloodGroup', d.optionValue ?? '')}>
                  <Option value="">{t('patient.filters.all')}</Option>
                  {BLOOD_GROUPS.map((b) => <Option key={b} value={b}>{t(`patient.bloodGroups.${b}`)}</Option>)}
                </Dropdown>
              </Field>
              <Field className={styles.grow} label={t('patient.fields.visitDate')}>
                <Input type="date" value={demo.visitDate} onChange={(_, d) => setDemoField('visitDate', d.value)} />
              </Field>
            </div>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.phone')}>
                <Input value={demo.phone} onChange={(_, d) => setDemoField('phone', d.value)} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.email')}>
                <Input value={demo.email} onChange={(_, d) => setDemoField('email', d.value)} />
              </Field>
            </div>
            <div className={styles.row}>
              <Field className={styles.grow} label={t('patient.fields.locality')}>
                <Input value={demo.locality} onChange={(_, d) => setDemoField('locality', d.value)} />
              </Field>
              <Field className={styles.grow} label={t('patient.fields.addressLine')}>
                <Input value={demo.addressLine} onChange={(_, d) => setDemoField('addressLine', d.value)} />
              </Field>
            </div>

            {!editId && (
              <div className={styles.section}>
                <span className={styles.sectionTitle}>{t('patient.identifiers.title')}</span>
                <span className={styles.muted}>{t('patient.identifiers.hint')}</span>
                {ids.map((id, i) => (
                  <div key={i} className={styles.lineRow}>
                    <Field className={styles.grow} label={i === 0 ? t('patient.identifiers.system') : undefined}>
                      <Input value={id.system} placeholder="urn:lafie:nif:tg" onChange={(_, d) => setIds((xs) => xs.map((x, j) => (j === i ? { ...x, system: d.value } : x)))} />
                    </Field>
                    <Field className={styles.grow} label={i === 0 ? t('patient.identifiers.value') : undefined}>
                      <Input value={id.value} onChange={(_, d) => setIds((xs) => xs.map((x, j) => (j === i ? { ...x, value: d.value } : x)))} />
                    </Field>
                    <Button appearance="subtle" icon={<Delete20Regular />} type="button" aria-label={t('actions.delete')}
                      onClick={() => setIds((xs) => xs.filter((_, j) => j !== i))} />
                  </div>
                ))}
                <Button appearance="secondary" size="small" icon={<Add20Regular />} type="button" onClick={() => setIds((xs) => [...xs, { ...emptyId }])}>
                  {t('patient.identifiers.add')}
                </Button>
              </div>
            )}

            <Field label={t('patient.fields.notes')}>
              <Textarea value={demo.notes} onChange={(_, d) => setDemoField('notes', d.value)} resize="vertical" />
            </Field>
            {saveMut.isError && <span className={styles.error}>{(saveMut.error as Error).message}</span>}
          </>
        )}
      </div>
    </FormDrawer>
  )
}
