import { useState, type Dispatch, type SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge, Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Dropdown, Field, Option, SearchBox, Spinner, Tag, TagGroup, Title3, Tooltip,
  Table, TableBody, TableCell, TableCellLayout, TableHeader, TableHeaderCell, TableRow,
  makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components'
import {
  ArrowReset20Regular, CheckmarkCircle20Regular, Copy20Regular,
  Edit20Regular, Eye20Regular, Filter20Regular, Open20Regular, PersonAdd20Regular,
  Prohibited20Regular, Search20Regular,
} from '@fluentui/react-icons'
import { useActiveFacility } from '@features/auth'
import { useAppStore } from '@app/store/appStore'
import { FormDrawer, RowActions, type RowAction } from '@shared/components'
import {
  GENDERS, BLOOD_GROUPS, AGE_BANDS, PATIENT_STATUSES,
  patientKeys, getPatients, setPatientStatus,
  type Patient, type PatientFilter,
} from '../api'
import { PatientFormDrawer } from '../components/PatientFormDrawer'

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
  chips: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.spacingHorizontalS, rowGap: tokens.spacingVerticalXS },
  recordCell: { display: 'flex', alignItems: 'center', columnGap: tokens.spacingHorizontalXXS },
  confirmBody: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalM },
})

const age = (birthDate: string | null): string => {
  if (!birthDate) return '—'
  const b = new Date(birthDate)
  const now = new Date()
  let a = now.getFullYear() - b.getFullYear()
  const m = now.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--
  return String(a)
}

// Dialogue de confirmation générique (action sensible : désactivation).
type ConfirmState = { title: string; message: string; confirmLabel: string; run: () => void }

export function PatientListPage() {
  const styles = useStyles()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const facilityId = useActiveFacility()
  const setSelectedPatient = useAppStore((s) => s.setSelectedPatient)

  const [draft, setDraft] = useState({ search: '', gender: ANY, status: ANY, bloodGroup: ANY, ageBand: ANY, vital: ANY, pageSize: PAGE_SIZE })
  const [applied, setApplied] = useState<PatientFilter>({ page: 1, pageSize: PAGE_SIZE })
  const [formOpen, setFormOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const query = useQuery({
    queryKey: patientKeys.list(facilityId ?? '', applied),
    queryFn: () => getPatients(facilityId!, applied),
    enabled: !!facilityId,
  })

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['patients', facilityId ?? ''] }) }

  const statusMut = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setPatientStatus(id, active),
    onSuccess: invalidate,
  })

  // Navigation vers la fiche détail (page dédiée, à la manière des établissements).
  const openDetail = (id: string) => { setSelectedPatient(id); void navigate({ to: '/patients/record' }) }
  const openCreate = () => { setEditId(null); setFormOpen(true) }
  const openEditRow = (id: string) => { setEditId(id); setFormOpen(true) }

  const copyRecord = (text: string, id: string) => {
    void navigator.clipboard?.writeText(text)
    setCopiedId(id)
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500)
  }

  const runConfirm = () => { if (confirm) { confirm.run(); setConfirm(null) } }
  const askDeactivate = (id: string) => setConfirm({
    title: t('patient.confirmDeactivateTitle'), message: t('patient.confirmDeactivateMessage'),
    confirmLabel: t('patient.deactivate'), run: () => statusMut.mutate({ id, active: false }),
  })

  // Actions secondaires d'une ligne (menu « ⋯ ») selon le statut du patient.
  const rowMenu = (p: Patient): RowAction[] => {
    const items: RowAction[] = [
      { key: 'show', label: t('patient.show'), icon: <Eye20Regular />, onClick: () => openDetail(p.id) },
      { key: 'edit', label: t('patient.edit'), icon: <Edit20Regular />, onClick: () => openEditRow(p.id) },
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
                    primary={[{ key: 'detail', label: t('patient.detail'), icon: <Open20Regular />, onClick: () => openDetail(p.id) }]}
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

      {/* Enregistrement / édition (tiroir réutilisable) */}
      <PatientFormDrawer open={formOpen} onOpenChange={setFormOpen} facilityId={facilityId} editId={editId} onSaved={invalidate} />

      {/* Filtres avancés */}
      <FormDrawerFilters
        open={filtersOpen} onOpenChange={setFiltersOpen} draft={draft} setDraft={setDraft}
        onApply={applyFilters} onReset={() => { resetFilters(); setFiltersOpen(false) }}
        formClass={styles.form}
      />

      {/* Confirmation d'action sensible (désactivation) */}
      <Dialog open={!!confirm} onOpenChange={(_, d) => { if (!d.open) setConfirm(null) }} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogContent>
              <div className={styles.confirmBody}><span>{confirm?.message}</span></div>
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

type FiltersDraft = { search: string; gender: string; status: string; bloodGroup: string; ageBand: string; vital: string; pageSize: number }

// Tiroir des filtres avancés (extrait pour alléger la page).
function FormDrawerFilters({ open, onOpenChange, draft, setDraft, onApply, onReset, formClass }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  draft: FiltersDraft
  setDraft: Dispatch<SetStateAction<FiltersDraft>>
  onApply: () => void
  onReset: () => void
  formClass: string
}) {
  const { t } = useTranslation()
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      size="small"
      title={t('patient.filters.title')}
      onSubmit={onApply}
      footer={<>
        <Button appearance="secondary" type="button" icon={<ArrowReset20Regular />} onClick={onReset}>{t('patient.filters.reset')}</Button>
        <Button appearance="primary" type="submit" icon={<Search20Regular />}>{t('patient.filters.apply')}</Button>
      </>}>
      <div className={formClass}>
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
  )
}
