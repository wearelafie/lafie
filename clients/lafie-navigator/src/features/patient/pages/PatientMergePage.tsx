import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge, Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  MessageBar, MessageBarBody, SearchBox, Spinner, Title3,
  makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components'
import { ArrowSwap20Regular, BranchFork20Regular, Dismiss20Regular } from '@fluentui/react-icons'
import { useActiveFacility } from '@features/auth'
import { getPatients, getPatient, mergePatients, patientKeys, type Patient } from '../api'

const useStyles = makeStyles({
  root: { padding: tokens.spacingVerticalXL, display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalL },
  subtitle: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', columnGap: tokens.spacingHorizontalXL, rowGap: tokens.spacingVerticalL, alignItems: 'start' },
  col: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalM, border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusLarge, padding: tokens.spacingVerticalL },
  colTitle: { fontWeight: tokens.fontWeightSemibold, display: 'flex', alignItems: 'center', columnGap: tokens.spacingHorizontalS },
  muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  mono: { fontFamily: tokens.fontFamilyMonospace },
  results: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalXS },
  resultBtn: { justifyContent: 'flex-start', textAlign: 'left' },
  card: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalXS },
  cardHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', columnGap: tokens.spacingHorizontalS },
  kv: { display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: tokens.spacingHorizontalM, rowGap: '2px', fontSize: tokens.fontSizeBase200 },
  k: { color: tokens.colorNeutralForeground3 },
  ids: { display: 'flex', flexDirection: 'column', rowGap: '2px', marginTop: tokens.spacingVerticalXS },
  actions: { display: 'flex', alignItems: 'center', columnGap: tokens.spacingHorizontalM },
  state: { padding: tokens.spacingVerticalL, textAlign: 'center', color: tokens.colorNeutralForeground3 },
  error: { color: tokens.colorPaletteRedForeground1, fontSize: tokens.fontSizeBase200 },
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

/** Sélecteur de patient : recherche explicite puis choix dans la liste, aperçu du dossier retenu. */
function PatientPicker({ facilityId, label, selectedId, onSelect, excludeId }: {
  facilityId: string; label: string; selectedId: string | null; onSelect: (id: string | null) => void; excludeId: string | null
}) {
  const styles = useStyles()
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState<string | undefined>(undefined)

  const list = useQuery({
    queryKey: ['patient-pick', facilityId, search],
    queryFn: () => getPatients(facilityId, { search, pageSize: 8 }),
    enabled: search !== undefined && !selectedId,
  })
  const detail = useQuery({
    queryKey: patientKeys.detail(selectedId ?? ''),
    queryFn: () => getPatient(selectedId!),
    enabled: !!selectedId,
  })

  if (selectedId) {
    const d = detail.data
    return (
      <div className={styles.col}>
        <div className={styles.colTitle}>{label}</div>
        {detail.isLoading || !d ? (
          <div className={styles.state}><Spinner size="tiny" /></div>
        ) : (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <strong>{d.givenName} {d.familyName}</strong>
              <Button size="small" appearance="subtle" icon={<Dismiss20Regular />}
                onClick={() => onSelect(null)}>{t('patient.merge.change')}</Button>
            </div>
            <span className={styles.mono}>{d.recordNumber}</span>
            <div className={styles.kv}>
              <span className={styles.k}>{t('patient.fields.gender')}</span><span>{t(`patient.genders.${d.gender}`)}</span>
              <span className={styles.k}>{t('patient.fields.birthDate')}</span><span>{d.birthDate ? new Date(d.birthDate).toLocaleDateString(i18n.language) : '—'} ({age(d.birthDate)})</span>
              <span className={styles.k}>{t('patient.fields.phone')}</span><span>{d.phone ?? '—'}</span>
              <span className={styles.k}>{t('patient.fields.status')}</span><span><Badge appearance="tint">{t(`patient.statuses.${d.status}`)}</Badge></span>
            </div>
            <div className={styles.ids}>
              <span className={styles.k}>{t('patient.identifiers.title')}</span>
              {d.identifiers.length === 0 ? <span className={styles.muted}>{t('patient.identifiers.none')}</span>
                : d.identifiers.map((id) => <span key={id.id} className={styles.mono}>{id.system} · {id.value}</span>)}
            </div>
          </div>
        )}
      </div>
    )
  }

  const items = (list.data?.items ?? []).filter((p: Patient) => p.id !== excludeId)
  return (
    <div className={styles.col}>
      <div className={styles.colTitle}>{label}</div>
      <SearchBox value={draft} placeholder={t('patient.searchPlaceholder')}
        onChange={(_, v) => setDraft(v.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') setSearch(draft.trim() || undefined) }} />
      <Button appearance="secondary" size="small" onClick={() => setSearch(draft.trim() || undefined)}>{t('patient.filters.apply')}</Button>
      {search !== undefined && (
        list.isLoading ? <div className={styles.state}><Spinner size="tiny" /></div>
        : items.length === 0 ? <span className={styles.muted}>{t('patient.empty')}</span>
        : (
          <div className={styles.results}>
            {items.map((p: Patient) => (
              <Button key={p.id} appearance="subtle" className={styles.resultBtn} onClick={() => onSelect(p.id)}>
                <span><span className={styles.mono}>{p.recordNumber}</span> · {p.givenName} {p.familyName}</span>
              </Button>
            ))}
          </div>
        )
      )}
    </div>
  )
}

export function PatientMergePage() {
  const styles = useStyles()
  const { t } = useTranslation()
  const facilityId = useActiveFacility()
  const queryClient = useQueryClient()

  const [sourceId, setSourceId] = useState<string | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [done, setDone] = useState(false)

  const mergeMut = useMutation({
    mutationFn: () => mergePatients(sourceId!, targetId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patients', facilityId ?? ''] })
      setConfirmOpen(false); setDone(true); setSourceId(null); setTargetId(null)
    },
  })

  if (!facilityId) return <div className={styles.root}><div className={styles.state}>{t('patient.noFacility')}</div></div>

  const canMerge = !!sourceId && !!targetId && sourceId !== targetId

  return (
    <div className={styles.root}>
      <div>
        <Title3>{t('patient.merge.title')}</Title3>
        <div className={styles.subtitle}>{t('patient.merge.subtitle')}</div>
      </div>

      {done && (
        <MessageBar intent="success"><MessageBarBody>{t('patient.merge.success')}</MessageBarBody></MessageBar>
      )}

      <div className={styles.grid}>
        <PatientPicker facilityId={facilityId} label={t('patient.merge.source')} selectedId={sourceId}
          onSelect={(id) => { setSourceId(id); setDone(false) }} excludeId={targetId} />
        <PatientPicker facilityId={facilityId} label={t('patient.merge.target')} selectedId={targetId}
          onSelect={(id) => { setTargetId(id); setDone(false) }} excludeId={sourceId} />
      </div>

      <MessageBar intent="warning"><MessageBarBody>{t('patient.merge.hint')}</MessageBarBody></MessageBar>

      <div className={styles.actions}>
        <Button appearance="primary" icon={<BranchFork20Regular />} disabled={!canMerge} onClick={() => setConfirmOpen(true)}>
          {t('patient.merge.action')}
        </Button>
        {sourceId && targetId && sourceId === targetId && (
          <span className={styles.error}>{t('patient.merge.sameRecord')}</span>
        )}
      </div>

      <Dialog open={confirmOpen} onOpenChange={(_, d) => { if (!d.open) setConfirmOpen(false) }} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ArrowSwap20Regular />{t('patient.merge.confirmTitle')}</span></DialogTitle>
            <DialogContent>
              {t('patient.merge.confirmMessage')}
              {mergeMut.isError && <div className={mergeClasses(styles.error)} style={{ marginTop: 8 }}>{(mergeMut.error as Error).message}</div>}
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setConfirmOpen(false)}>{t('actions.cancel')}</Button>
              <Button appearance="primary" disabled={mergeMut.isPending} onClick={() => mergeMut.mutate()}>
                {mergeMut.isPending ? <Spinner size="tiny" /> : t('patient.merge.action')}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  )
}
