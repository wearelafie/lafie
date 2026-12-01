import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge, Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Dropdown, Field, Input, Option, SearchBox, Spinner, Tag, TagGroup, Textarea, Title3, Tooltip,
  Table, TableBody, TableCell, TableCellLayout, TableHeader, TableHeaderCell, TableRow,
  makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components'
import {
  Add20Regular, ArrowReset20Regular, CheckmarkCircle20Regular, Copy20Regular, Delete20Regular,
  Edit20Regular, Eye20Regular, Filter20Regular, HeartPulse20Regular, Open20Regular, PersonAdd20Regular,
  Prohibited20Regular, Search20Regular,
} from '@fluentui/react-icons'
import { useActiveFacility } from '@features/auth'
import { FormDrawer, RowActions, type RowAction } from '@shared/components'
import {
  GENDERS, BIRTH_DATE_PRECISIONS, MARITAL_STATUSES, BLOOD_GROUPS, AGE_BANDS, PATIENT_STATUSES,
  patientKeys, getPatients, getPatient, registerPatient, updatePatient, addIdentifier, removeIdentifier,
  setPatientStatus, markPatientDeceased,
  type Patient, type PatientDetail, type PatientFilter, type RegisterPatientInput, type IdentifierInput,
} from '../api'

const PAGE_SIZE = 10
const PAGE_SIZES = [10, 20, 50]
const ANY = '__any__'

const statusColor = (s: string): 'success' | 'informative' | 'danger' | 'subtle' =>
  s === 'Active' ? 'success' : s === 'Merged' ? 'informative' : s === 'Inactive' ? 'danger' : 'subtle'

const useStyles = makeStyles({
  root: { padding: tokens.spacingVerticalXL, display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalL },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', columnGap: tokens.spacingHorizontalM },
  subtitle: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  filters: { display: 'flex', alignItems: 'flex-end', columnGap: tokens.spacingHorizontalM, rowGap: tokens.spacingVerticalS, flexWrap: 'wrap' },
  filterField: { display: 'flex', flexDirection: 'column', rowGap: '2px' },
  label: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground3 },
  state: { padding: tokens.spacingVerticalXXL, textAlign: 'center', color: tokens.colorNeutralForeground3 },
  error: { color: tokens.colorPaletteRedForeground1, fontSize: tokens.fontSizeBase200 },
  muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  mono: { fontFamily: tokens.fontFamilyMonospace },
  pager: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', columnGap: tokens.spacingHorizontalM },
  form: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalL },
  // Grille auto-fit : autant de colonnes de ≥200px que la largeur le permet. Une rangée de 3 champs
  // qui ne tient pas se reflète en 2+1 au lieu de déborder ; une rangée de 2 reste côte à côte.
  row: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalL },
  // Les contrôles (dont les Dropdown, qui ont une largeur mini Fluent ~250px) se réduisent à la cellule.
  grow: { flex: 1, minWidth: 0, '& .fui-Dropdown': { minWidth: 0 } },
  lineRow: { display: 'flex', columnGap: tokens.spacingHorizontalM, alignItems: 'flex-end' },
  section: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalS, marginTop: tokens.spacingVerticalM },
  sectionTitle: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase300 },
  detailActions: { display: 'flex', columnGap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap' },
  chips: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.spacingHorizontalS, rowGap: tokens.spacingVerticalXS },
  recordCell: { display: 'flex', alignItems: 'center', columnGap: tokens.spacingHorizontalXXS },
  confirmBody: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalM },
})

const fmtDate = (iso: string | null, locale: string) => (iso ? new Date(iso).toLocaleDateString(locale) : '—')

const age = (birthDate: string | null): string => {
  if (!birthDate) return '—'
  const b = new Date(birthDate)
  const now = new Date()
  let a = now.getFullYear() - b.getFullYear()
  const m = now.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--
  return String(a)
}

// Âge entier déduit de la date de naissance, exprimé dans l'unité (jour/mois/année) choisie via la précision.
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

// Date de naissance estimée (AAAA-MM-JJ) à partir d'un âge saisi dans l'unité choisie, calée sur aujourd'hui.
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

// Dialogue de confirmation générique (actions sensibles : désactivation, décès).
type ConfirmState = {
  title: string; message: string; confirmLabel: string; danger?: boolean; withDate?: boolean
  run: (date: string | null) => void
}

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

export function PatientListPage() {
  const styles = useStyles()
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const facilityId = useActiveFacility()

  const [draft, setDraft] = useState({ search: '', gender: ANY, status: ANY, bloodGroup: ANY, ageBand: ANY, vital: ANY, pageSize: PAGE_SIZE })
  const [applied, setApplied] = useState<PatientFilter>({ page: 1, pageSize: PAGE_SIZE })
  const [formOpen, setFormOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [confirmDate, setConfirmDate] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [demo, setDemo] = useState<Demo>({ ...emptyDemo })
  const [ids, setIds] = useState<IdDraft[]>([])
  const [newId, setNewId] = useState<IdDraft>({ ...emptyId })
  const setDemoField = (k: keyof Demo, v: string | boolean) => setDemo((s) => ({ ...s, [k]: v }))

  const query = useQuery({
    queryKey: patientKeys.list(facilityId ?? '', applied),
    queryFn: () => getPatients(facilityId!, applied),
    enabled: !!facilityId,
  })
  const detailQuery = useQuery({
    queryKey: patientKeys.detail(detailId ?? ''),
    queryFn: () => getPatient(detailId!),
    enabled: !!detailId,
  })

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['patients', facilityId ?? ''] }) }
  const invalidateDetail = () => { void queryClient.invalidateQueries({ queryKey: patientKeys.detail(detailId ?? '') }) }

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editId) { await updatePatient(editId, toInput(demo)); return }
      const identifiers: IdentifierInput[] = ids
        .filter((i) => i.system.trim() && i.value.trim())
        .map((i) => ({ system: i.system.trim(), value: i.value.trim(), use: i.use }))
      await registerPatient(facilityId!, { ...toInput(demo), identifiers })
    },
    onSuccess: () => { invalidate(); invalidateDetail(); closeForm() },
  })
  const addIdMut = useMutation({
    mutationFn: async () => { await addIdentifier(detailId!, { system: newId.system.trim(), value: newId.value.trim(), use: newId.use }) },
    onSuccess: () => { invalidateDetail(); setNewId({ ...emptyId }) },
  })
  const removeIdMut = useMutation({
    mutationFn: (identifierId: string) => removeIdentifier(detailId!, identifierId),
    onSuccess: () => invalidateDetail(),
  })
  const statusMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setPatientStatus(id, active),
    onSuccess: () => { invalidate(); invalidateDetail() },
  })
  const deceasedMut = useMutation({
    mutationFn: ({ id, on }: { id: string; on: string | null }) => markPatientDeceased(id, on),
    onSuccess: () => { invalidate(); invalidateDetail() },
  })

  const closeForm = () => { setFormOpen(false); setEditId(null); setDemo({ ...emptyDemo }); setIds([]) }
  const openCreate = () => { setEditId(null); setDemo({ ...emptyDemo }); setIds([]); setFormOpen(true) }
  const fillFormFrom = (d: PatientDetail) => {
    setDemo({
      familyName: d.familyName, givenName: d.givenName, otherNames: d.otherNames ?? '', gender: d.gender,
      birthDate: d.birthDate ?? '', birthDatePrecision: d.birthDatePrecision, birthDateEstimated: d.birthDateEstimated,
      ageValue: ageInUnit(d.birthDate ?? '', d.birthDatePrecision),
      phone: d.phone ?? '', email: d.email ?? '', maritalStatus: d.maritalStatus ?? '', bloodGroup: d.bloodGroup ?? '', visitDate: d.visitDate ?? '', nationalityCode: d.nationalityCode ?? '',
      locality: d.locality ?? '', addressLine: d.addressLine ?? '', notes: d.notes ?? '',
    })
    setEditId(d.id); setFormOpen(true)
  }
  const openEdit = () => { if (detailQuery.data) fillFormFrom(detailQuery.data) }
  // Édition rapide depuis une ligne : charge le détail (cache réutilisé) puis ouvre le formulaire.
  const openEditRow = async (id: string) => {
    const d = await queryClient.fetchQuery({ queryKey: patientKeys.detail(id), queryFn: () => getPatient(id) })
    setDetailId(null); fillFormFrom(d)
  }

  const copyRecord = (text: string, id: string) => {
    void navigator.clipboard?.writeText(text)
    setCopiedId(id)
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500)
  }

  const askConfirm = (c: ConfirmState) => { setConfirmDate(''); setConfirm(c) }
  const runConfirm = () => {
    if (!confirm) return
    confirm.run(confirm.withDate ? (confirmDate || null) : null)
    setConfirm(null)
  }
  const askDeactivate = (id: string) => askConfirm({
    title: t('patient.confirmDeactivateTitle'), message: t('patient.confirmDeactivateMessage'),
    confirmLabel: t('patient.deactivate'), danger: true, run: () => statusMut.mutate({ id, active: false }),
  })
  const askDeceased = (id: string) => askConfirm({
    title: t('patient.confirmDeceasedTitle'), message: t('patient.confirmDeceasedMessage'),
    confirmLabel: t('patient.markDeceased'), danger: true, withDate: true, run: (on) => deceasedMut.mutate({ id, on }),
  })

  // Actions secondaires d'une ligne (menu « ⋯ ») selon le statut du patient.
  const rowMenu = (p: Patient): RowAction[] => {
    const items: RowAction[] = [
      { key: 'show', label: t('patient.show'), icon: <Eye20Regular />, onClick: () => setDetailId(p.id) },
      { key: 'edit', label: t('patient.edit'), icon: <Edit20Regular />, onClick: () => { void openEditRow(p.id) } },
    ]
    if (p.status === 'Active') {
      items.push({ key: 'deactivate', label: t('patient.deactivate'), icon: <Prohibited20Regular />, color: tokens.colorPaletteRedForeground1, onClick: () => askDeactivate(p.id) })
    } else if (p.status === 'Inactive') {
      items.push({ key: 'activate', label: t('patient.activate'), icon: <CheckmarkCircle20Regular />, color: tokens.colorPaletteGreenForeground1, onClick: () => statusMut.mutate({ id: p.id, active: true }) })
    }
    return items
  }

  const applyDraft = (d: typeof draft) => setApplied({
    page: 1, pageSize: d.pageSize, search: d.search.trim() || undefined,
    gender: d.gender === ANY ? undefined : d.gender, status: d.status === ANY ? undefined : d.status,
    bloodGroup: d.bloodGroup === ANY ? undefined : d.bloodGroup, ageBand: d.ageBand === ANY ? undefined : d.ageBand,
    deceased: d.vital === ANY ? undefined : d.vital === 'deceased',
  })
  const runSearch = () => applyDraft(draft)
  const resetFilters = () => {
    const d = { search: '', gender: ANY, status: ANY, bloodGroup: ANY, ageBand: ANY, vital: ANY, pageSize: PAGE_SIZE }
    setDraft(d); applyDraft(d)
  }
  const clearFilter = (key: 'search' | 'gender' | 'status' | 'bloodGroup' | 'ageBand' | 'vital') => {
    const d = { ...draft, [key]: key === 'search' ? '' : ANY }; setDraft(d); applyDraft(d)
  }
  const hasActiveFilters = !!applied.search || !!applied.gender || !!applied.status
    || !!applied.bloodGroup || !!applied.ageBand || applied.deceased !== undefined
  // Nombre de filtres structurés actifs (hors recherche texte) — affiché en badge sur le bouton Filtres.
  const activeFilterCount = [!!applied.gender, !!applied.status, !!applied.bloodGroup, !!applied.ageBand, applied.deceased !== undefined]
    .filter(Boolean).length
  const applyFilters = () => { applyDraft(draft); setFiltersOpen(false) }

  const pageSize = applied.pageSize ?? PAGE_SIZE
  const total = query.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = applied.page ?? 1
  const go = (p: number) => setApplied((a) => ({ ...a, page: Math.min(Math.max(1, p), totalPages) }))

  const canSave = demo.familyName.trim() !== '' && demo.givenName.trim() !== '' && !saveMut.isPending
  const detail = detailQuery.data

  if (!facilityId) return <div className={styles.root}><div className={styles.state}>{t('patient.noFacility')}</div></div>

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <Title3>{t('patient.title')}</Title3>
          <div className={styles.subtitle}>{t('patient.subtitle')}</div>
        </div>
      </div>

      <div className={styles.header}>
        <div className={styles.filters}>
          <div className={styles.filterField}>
            <span className={styles.label}>{t('patient.filters.search')}</span>
            <SearchBox value={draft.search} placeholder={t('patient.searchPlaceholder')}
              onChange={(_, d) => setDraft((s) => ({ ...s, search: d.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') runSearch() }} />
          </div>
          <Button appearance="primary" icon={<Search20Regular />} onClick={runSearch}>{t('patient.filters.apply')}</Button>
          <Button appearance="secondary" icon={<Filter20Regular />} onClick={() => setFiltersOpen(true)}>
            {t('patient.filters.title')}{activeFilterCount > 0 && (
              <Badge appearance="filled" color="brand" size="small" style={{ marginInlineStart: 6 }}>{activeFilterCount}</Badge>
            )}
          </Button>
        </div>
        <Button appearance="primary" icon={<PersonAdd20Regular />} onClick={openCreate}>{t('patient.new')}</Button>
      </div>

      {hasActiveFilters && (
        <div className={styles.chips}>
          <TagGroup onDismiss={(_, d) => clearFilter(d.value as 'search' | 'gender' | 'status' | 'bloodGroup' | 'ageBand' | 'vital')} aria-label={t('patient.filters.search')}>
            {applied.search && (
              <Tag dismissible value="search" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.filters.search')}: {applied.search}
              </Tag>
            )}
            {applied.gender && (
              <Tag dismissible value="gender" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.fields.gender')}: {t(`patient.genders.${applied.gender}`)}
              </Tag>
            )}
            {applied.status && (
              <Tag dismissible value="status" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.fields.status')}: {t(`patient.statuses.${applied.status}`)}
              </Tag>
            )}
            {applied.bloodGroup && (
              <Tag dismissible value="bloodGroup" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.fields.bloodGroup')}: {t(`patient.bloodGroups.${applied.bloodGroup}`)}
              </Tag>
            )}
            {applied.ageBand && (
              <Tag dismissible value="ageBand" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.fields.ageBand')}: {t(`patient.ageBands.${applied.ageBand}`)}
              </Tag>
            )}
            {applied.deceased !== undefined && (
              <Tag dismissible value="vital" dismissIcon={{ 'aria-label': t('actions.cancel') }}>
                {t('patient.fields.vitalStatus')}: {t(applied.deceased ? 'patient.deceased' : 'patient.alive')}
              </Tag>
            )}
          </TagGroup>
          <Button appearance="transparent" size="small" icon={<ArrowReset20Regular />} onClick={resetFilters}>
            {t('patient.filters.reset')}
          </Button>
        </div>
      )}

      {query.isLoading ? (
        <div className={styles.state}><Spinner size="small" label={t('patient.loading')} /></div>
      ) : query.isError ? (
        <div className={mergeClasses(styles.state, styles.error)}>{t('patient.loadError')}</div>
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <div className={styles.state}>{t('patient.empty')}</div>
      ) : (
        <Table aria-label={t('patient.title')}>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{t('patient.fields.recordNumber')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.name')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.gender')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.age')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.phone')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.status')}</TableHeaderCell>
              <TableHeaderCell>{t('patient.fields.actions')}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(query.data?.items ?? []).map((p: Patient) => (
              <TableRow key={p.id}>
                <TableCell>
                  <TableCellLayout>
                    <span className={styles.recordCell}>
                      <span className={styles.mono}>{p.recordNumber}</span>
                      <Tooltip relationship="label" content={copiedId === p.id ? t('patient.copied') : t('patient.copyRecord')}>
                        <Button size="small" appearance="subtle" aria-label={t('patient.copyRecord')}
                          icon={copiedId === p.id ? <CheckmarkCircle20Regular /> : <Copy20Regular />}
                          onClick={(e) => { e.stopPropagation(); copyRecord(p.recordNumber, p.id) }} />
                      </Tooltip>
                    </span>
                  </TableCellLayout>
                </TableCell>
                <TableCell><TableCellLayout description={p.otherNames ?? undefined}>{p.givenName} {p.familyName}</TableCellLayout></TableCell>
                <TableCell><TableCellLayout>{t(`patient.genders.${p.gender}`)}</TableCellLayout></TableCell>
                <TableCell><TableCellLayout>{age(p.birthDate)}</TableCellLayout></TableCell>
                <TableCell><TableCellLayout>{p.phone ?? <span className={styles.muted}>—</span>}</TableCellLayout></TableCell>
                <TableCell><Badge appearance="tint" color={statusColor(p.status)}>{t(`patient.statuses.${p.status}`)}</Badge></TableCell>
                <TableCell>
                  <RowActions
                    primary={[{ key: 'detail', label: t('patient.detail'), icon: <Open20Regular />, onClick: () => setDetailId(p.id) }]}
                    menu={rowMenu(p)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className={styles.pager}>
        <span className={styles.muted}>{t('patient.pager', { page, totalPages, total })}</span>
        <Button size="small" appearance="subtle" disabled={page <= 1} onClick={() => go(page - 1)}>{t('patient.prev')}</Button>
        <Button size="small" appearance="subtle" disabled={page >= totalPages} onClick={() => go(page + 1)}>{t('patient.next')}</Button>
      </div>

      {/* Enregistrement / édition */}
      <FormDrawer
        open={formOpen}
        onOpenChange={(v) => { if (!v) closeForm() }}
        title={editId ? t('patient.edit') : t('patient.new')}
        onSubmit={() => { if (canSave) saveMut.mutate() }}
        footer={<>
          <Button appearance="secondary" type="button" onClick={closeForm}>{t('actions.cancel')}</Button>
          <Button appearance="primary" type="submit" disabled={!canSave} icon={saveMut.isPending ? <Spinner size="tiny" /> : <Add20Regular />}>
            {editId ? t('actions.save') : t('actions.create')}
          </Button>
        </>}>
        <div className={styles.form}>
          {!editId && <span className={styles.muted}>{t('patient.recordNumberHint')}</span>}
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
        </div>
      </FormDrawer>

      {/* Détail */}
      <FormDrawer
        open={!!detailId}
        onOpenChange={(v) => { if (!v) setDetailId(null) }}
        title={detail ? `${detail.givenName} ${detail.familyName}` : ''}
        footer={<Button appearance="secondary" type="button" onClick={() => setDetailId(null)}>{t('actions.close')}</Button>}>
        <div className={styles.form}>
          {detailQuery.isLoading ? (
            <div className={styles.state}><Spinner size="small" label={t('patient.loading')} /></div>
          ) : detailQuery.isError || !detail ? (
            <div className={mergeClasses(styles.state, styles.error)}>{t('patient.loadError')}</div>
          ) : (
            <>
              <div className={styles.detailActions}>
                <span className={styles.mono}>{detail.recordNumber}</span>
                <Tooltip relationship="label" content={copiedId === detail.id ? t('patient.copied') : t('patient.copyRecord')}>
                  <Button size="small" appearance="subtle" aria-label={t('patient.copyRecord')}
                    icon={copiedId === detail.id ? <CheckmarkCircle20Regular /> : <Copy20Regular />}
                    onClick={() => copyRecord(detail.recordNumber, detail.id)} />
                </Tooltip>
                <Badge appearance="tint" color={statusColor(detail.status)}>{t(`patient.statuses.${detail.status}`)}</Badge>
                {detail.deceased && <Badge appearance="tint" color="danger">{t('patient.deceased')}{detail.deceasedOn ? ` · ${fmtDate(detail.deceasedOn, i18n.language)}` : ''}</Badge>}
                <Button appearance="secondary" size="small" icon={<Edit20Regular />} onClick={openEdit}>{t('patient.edit')}</Button>
                {detail.status !== 'Merged' && (
                  detail.status === 'Active'
                    ? <Button appearance="secondary" size="small" icon={<Prohibited20Regular />} disabled={statusMut.isPending}
                        onClick={() => askDeactivate(detail.id)}>{t('patient.deactivate')}</Button>
                    : <Button appearance="secondary" size="small" icon={<CheckmarkCircle20Regular />} disabled={statusMut.isPending}
                        onClick={() => statusMut.mutate({ id: detail.id, active: true })}>{t('patient.activate')}</Button>
                )}
                {!detail.deceased && detail.status !== 'Merged' && (
                  <Button appearance="secondary" size="small" icon={<HeartPulse20Regular />} disabled={deceasedMut.isPending}
                    onClick={() => askDeceased(detail.id)}>{t('patient.markDeceased')}</Button>
                )}
              </div>

              <div className={styles.row}>
                <Field className={styles.grow} label={t('patient.fields.gender')}><Input readOnly value={t(`patient.genders.${detail.gender}`)} /></Field>
                <Field className={styles.grow} label={t('patient.fields.birthDate')}>
                  <Input readOnly value={`${fmtDate(detail.birthDate, i18n.language)}${detail.birthDateEstimated ? ` (${t('patient.estimated')})` : ''}`} />
                </Field>
                <Field className={styles.grow} label={t('patient.fields.age')}><Input readOnly value={age(detail.birthDate)} /></Field>
              </div>
              <div className={styles.row}>
                <Field className={styles.grow} label={t('patient.fields.phone')}><Input readOnly value={detail.phone ?? '—'} /></Field>
                <Field className={styles.grow} label={t('patient.fields.locality')}><Input readOnly value={detail.locality ?? '—'} /></Field>
                <Field className={styles.grow} label={t('patient.fields.bloodGroup')}><Input readOnly value={detail.bloodGroup ? t(`patient.bloodGroups.${detail.bloodGroup}`) : '—'} /></Field>
                <Field className={styles.grow} label={t('patient.fields.visitDate')}><Input readOnly value={fmtDate(detail.visitDate, i18n.language)} /></Field>
              </div>

              <div className={styles.section}>
                <span className={styles.sectionTitle}>{t('patient.identifiers.title')}</span>
                {detail.identifiers.length === 0 && <span className={styles.muted}>{t('patient.identifiers.none')}</span>}
                {detail.identifiers.map((id) => (
                  <div key={id.id} className={styles.lineRow}>
                    <Field className={styles.grow}><Input readOnly value={id.system} /></Field>
                    <Field className={styles.grow}><Input readOnly value={id.value} /></Field>
                    <Button appearance="subtle" icon={<Delete20Regular />} type="button" aria-label={t('actions.delete')}
                      disabled={removeIdMut.isPending} onClick={() => removeIdMut.mutate(id.id)} />
                  </div>
                ))}
                <div className={styles.lineRow}>
                  <Field className={styles.grow} label={t('patient.identifiers.system')}>
                    <Input value={newId.system} placeholder="urn:lafie:nif:tg" onChange={(_, d) => setNewId((s) => ({ ...s, system: d.value }))} />
                  </Field>
                  <Field className={styles.grow} label={t('patient.identifiers.value')}>
                    <Input value={newId.value} onChange={(_, d) => setNewId((s) => ({ ...s, value: d.value }))} />
                  </Field>
                  <Button appearance="secondary" icon={<Add20Regular />} type="button"
                    disabled={!newId.system.trim() || !newId.value.trim() || addIdMut.isPending} onClick={() => addIdMut.mutate()}>
                    {t('patient.identifiers.add')}
                  </Button>
                </div>
                {addIdMut.isError && <span className={styles.error}>{(addIdMut.error as Error).message}</span>}
                {removeIdMut.isError && <span className={styles.error}>{(removeIdMut.error as Error).message}</span>}
              </div>
              {statusMut.isError && <span className={styles.error}>{(statusMut.error as Error).message}</span>}
              {deceasedMut.isError && <span className={styles.error}>{(deceasedMut.error as Error).message}</span>}
            </>
          )}
        </div>
      </FormDrawer>

      {/* Filtres avancés */}
      <FormDrawer
        open={filtersOpen}
        onOpenChange={(v) => setFiltersOpen(v)}
        size="small"
        title={t('patient.filters.title')}
        onSubmit={applyFilters}
        footer={<>
          <Button appearance="secondary" type="button" icon={<ArrowReset20Regular />}
            onClick={() => { resetFilters(); setFiltersOpen(false) }}>{t('patient.filters.reset')}</Button>
          <Button appearance="primary" type="submit" icon={<Search20Regular />}>{t('patient.filters.apply')}</Button>
        </>}>
        <div className={styles.form}>
          <Field label={t('patient.fields.gender')}>
            <Dropdown value={draft.gender === ANY ? t('patient.filters.all') : t(`patient.genders.${draft.gender}`)}
              selectedOptions={[draft.gender]} onOptionSelect={(_, d) => setDraft((s) => ({ ...s, gender: d.optionValue ?? ANY }))}>
              <Option value={ANY}>{t('patient.filters.all')}</Option>
              {GENDERS.map((g) => <Option key={g} value={g}>{t(`patient.genders.${g}`)}</Option>)}
            </Dropdown>
          </Field>
          <Field label={t('patient.fields.status')}>
            <Dropdown value={draft.status === ANY ? t('patient.filters.all') : t(`patient.statuses.${draft.status}`)}
              selectedOptions={[draft.status]} onOptionSelect={(_, d) => setDraft((s) => ({ ...s, status: d.optionValue ?? ANY }))}>
              <Option value={ANY}>{t('patient.filters.all')}</Option>
              {PATIENT_STATUSES.map((s) => <Option key={s} value={s}>{t(`patient.statuses.${s}`)}</Option>)}
            </Dropdown>
          </Field>
          <Field label={t('patient.fields.bloodGroup')}>
            <Dropdown value={draft.bloodGroup === ANY ? t('patient.filters.all') : t(`patient.bloodGroups.${draft.bloodGroup}`)}
              selectedOptions={[draft.bloodGroup]} onOptionSelect={(_, d) => setDraft((s) => ({ ...s, bloodGroup: d.optionValue ?? ANY }))}>
              <Option value={ANY}>{t('patient.filters.all')}</Option>
              {BLOOD_GROUPS.map((b) => <Option key={b} value={b}>{t(`patient.bloodGroups.${b}`)}</Option>)}
            </Dropdown>
          </Field>
          <Field label={t('patient.fields.ageBand')}>
            <Dropdown value={draft.ageBand === ANY ? t('patient.filters.all') : t(`patient.ageBands.${draft.ageBand}`)}
              selectedOptions={[draft.ageBand]} onOptionSelect={(_, d) => setDraft((s) => ({ ...s, ageBand: d.optionValue ?? ANY }))}>
              <Option value={ANY}>{t('patient.filters.all')}</Option>
              {AGE_BANDS.map((b) => <Option key={b} value={b}>{t(`patient.ageBands.${b}`)}</Option>)}
            </Dropdown>
          </Field>
          <Field label={t('patient.fields.vitalStatus')}>
            <Dropdown value={draft.vital === ANY ? t('patient.filters.all') : t(draft.vital === 'deceased' ? 'patient.deceased' : 'patient.alive')}
              selectedOptions={[draft.vital]} onOptionSelect={(_, d) => setDraft((s) => ({ ...s, vital: d.optionValue ?? ANY }))}>
              <Option value={ANY}>{t('patient.filters.all')}</Option>
              <Option value="alive">{t('patient.alive')}</Option>
              <Option value="deceased">{t('patient.deceased')}</Option>
            </Dropdown>
          </Field>
          <Field label={t('patient.filters.pageSize')}>
            <Dropdown value={String(draft.pageSize)} selectedOptions={[String(draft.pageSize)]}
              onOptionSelect={(_, d) => setDraft((s) => ({ ...s, pageSize: Number(d.optionValue ?? PAGE_SIZE) }))}>
              {PAGE_SIZES.map((n) => <Option key={n} value={String(n)}>{String(n)}</Option>)}
            </Dropdown>
          </Field>
        </div>
      </FormDrawer>

      {/* Confirmation d'action sensible (désactivation / décès) */}
      <Dialog open={!!confirm} onOpenChange={(_, d) => { if (!d.open) setConfirm(null) }} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogContent>
              <div className={styles.confirmBody}>
                <span>{confirm?.message}</span>
                {confirm?.withDate && (
                  <Field label={t('patient.deceasedDate')}>
                    <Input type="date" value={confirmDate} onChange={(_, d) => setConfirmDate(d.value)} />
                  </Field>
                )}
              </div>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setConfirm(null)}>{t('actions.cancel')}</Button>
              <Button appearance="primary" onClick={runConfirm}>{confirm?.confirmLabel}</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  )
}
