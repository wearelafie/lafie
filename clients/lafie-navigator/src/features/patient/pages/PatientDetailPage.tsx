import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge, Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Field, Input, Spinner, Subtitle2, Tooltip, makeStyles, tokens,
} from '@fluentui/react-components'
import {
  Add20Regular, CheckmarkCircle20Regular, Copy20Regular, Delete20Regular, Edit20Regular,
  HeartPulse20Regular, Prohibited20Regular,
} from '@fluentui/react-icons'
import { useAppStore } from '@app/store/appStore'
import { DetailHeader, FieldList, type Crumb, type FieldRow } from '@shared/components'
import {
  getPatient, patientKeys, addIdentifier, removeIdentifier, setPatientStatus, markPatientDeceased,
} from '../api'
import { PatientFormDrawer } from '../components/PatientFormDrawer'

const useStyles = makeStyles({
  root: { padding: tokens.spacingVerticalXL, display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalL },
  state: { padding: tokens.spacingVerticalXXL, textAlign: 'center', color: tokens.colorNeutralForeground3 },
  actions: { display: 'flex', alignItems: 'center', columnGap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  sections: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalXL },
  section: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalS },
  mono: { fontFamily: tokens.fontFamilyMonospace },
  muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  lineRow: { display: 'flex', columnGap: tokens.spacingHorizontalM, alignItems: 'flex-end', maxWidth: '720px' },
  grow: { flex: 1, minWidth: 0 },
  error: { color: tokens.colorPaletteRedForeground1, fontSize: tokens.fontSizeBase200 },
  confirmBody: { display: 'flex', flexDirection: 'column', rowGap: tokens.spacingVerticalM },
})

const statusColor = (s: string): 'success' | 'informative' | 'danger' | 'subtle' =>
  s === 'Active' ? 'success' : s === 'Merged' ? 'informative' : s === 'Inactive' ? 'danger' : 'subtle'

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

type ConfirmState = { title: string; message: string; confirmLabel: string; withDate?: boolean; run: (date: string | null) => void }
type IdDraft = { system: string; value: string }

export function PatientDetailPage() {
  const styles = useStyles()
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const id = useAppStore((s) => s.selectedPatientId)

  const [editOpen, setEditOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [confirmDate, setConfirmDate] = useState('')
  const [newId, setNewId] = useState<IdDraft>({ system: '', value: '' })

  const q = useQuery({ queryKey: patientKeys.detail(id ?? ''), queryFn: () => getPatient(id!), enabled: !!id })
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: patientKeys.detail(id ?? '') })
    void queryClient.invalidateQueries({ queryKey: ['patients'] })
  }

  const statusMut = useMutation({ mutationFn: (active: boolean) => setPatientStatus(id!, active), onSuccess: invalidate })
  const deceasedMut = useMutation({ mutationFn: (on: string | null) => markPatientDeceased(id!, on), onSuccess: invalidate })
  const addIdMut = useMutation({
    mutationFn: () => addIdentifier(id!, { system: newId.system.trim(), value: newId.value.trim(), use: 'Official' }),
    onSuccess: () => { invalidate(); setNewId({ system: '', value: '' }) },
  })
  const removeIdMut = useMutation({ mutationFn: (identifierId: string) => removeIdentifier(id!, identifierId), onSuccess: invalidate })

  const askConfirm = (c: ConfirmState) => { setConfirmDate(''); setConfirm(c) }
  const runConfirm = () => { if (confirm) { confirm.run(confirm.withDate ? (confirmDate || null) : null); setConfirm(null) } }

  const copyRecord = (text: string) => {
    void navigator.clipboard?.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  if (!id) return <div className={styles.root}><div className={styles.state}>{t('patient.detailNone')}</div></div>
  if (q.isPending) return <div className={styles.root}><div className={styles.state}><Spinner label={t('patient.loading')} /></div></div>
  if (q.isError || !q.data) return <div className={styles.root}><div className={styles.state}>{t('patient.loadError')}</div></div>

  const d = q.data
  const crumbs: Crumb[] = [{ label: t('patient.title'), to: '/patients' }]

  const identity: FieldRow[] = [
    { label: t('patient.fields.recordNumber'), value: <span className={styles.mono}>{d.recordNumber}</span> },
    { label: t('patient.fields.givenName'), value: d.givenName },
    { label: t('patient.fields.familyName'), value: d.familyName },
    { label: t('patient.fields.otherNames'), value: d.otherNames },
    { label: t('patient.fields.gender'), value: t(`patient.genders.${d.gender}`) },
    { label: t('patient.fields.birthDate'), value: `${fmtDate(d.birthDate, i18n.language)}${d.birthDateEstimated ? ` (${t('patient.estimated')})` : ''}` },
    { label: t('patient.fields.age'), value: age(d.birthDate) },
    { label: t('patient.fields.visitDate'), value: fmtDate(d.visitDate, i18n.language) },
  ]
  const contact: FieldRow[] = [
    { label: t('patient.fields.maritalStatus'), value: d.maritalStatus ? t(`patient.maritalStatuses.${d.maritalStatus}`) : '—' },
    { label: t('patient.fields.bloodGroup'), value: d.bloodGroup ? t(`patient.bloodGroups.${d.bloodGroup}`) : '—' },
    { label: t('patient.fields.phone'), value: d.phone },
    { label: t('patient.fields.email'), value: d.email },
    { label: t('patient.fields.nationality'), value: d.nationalityCode },
    { label: t('patient.fields.locality'), value: d.locality },
    { label: t('patient.fields.addressLine'), value: d.addressLine },
  ]
  const tracking: FieldRow[] = [
    { label: t('patient.fields.status'), value: <Badge appearance="filled" color={statusColor(d.status)}>{t(`patient.statuses.${d.status}`)}</Badge> },
    { label: t('patient.fields.vitalStatus'), value: d.deceased ? `${t('patient.deceased')}${d.deceasedOn ? ` · ${fmtDate(d.deceasedOn, i18n.language)}` : ''}` : t('patient.alive') },
    { label: t('patient.fields.createdOn'), value: fmtDate(d.createdOnUtc, i18n.language) },
    { label: t('patient.fields.updatedOn'), value: fmtDate(d.updatedOnUtc, i18n.language) },
    { label: t('patient.fields.notes'), value: d.notes },
  ]

  const actions = (
    <div className={styles.actions}>
      <Tooltip relationship="label" content={copied ? t('patient.copied') : t('patient.copyRecord')}>
        <Button size="small" appearance="subtle" aria-label={t('patient.copyRecord')}
          icon={copied ? <CheckmarkCircle20Regular /> : <Copy20Regular />} onClick={() => copyRecord(d.recordNumber)} />
      </Tooltip>
      <Button appearance="secondary" size="small" icon={<Edit20Regular />} onClick={() => setEditOpen(true)}>{t('patient.edit')}</Button>
      {d.status !== 'Merged' && (
        d.status === 'Active'
          ? <Button appearance="secondary" size="small" icon={<Prohibited20Regular />} disabled={statusMut.isPending}
              onClick={() => askConfirm({ title: t('patient.confirmDeactivateTitle'), message: t('patient.confirmDeactivateMessage'), confirmLabel: t('patient.deactivate'), run: () => statusMut.mutate(false) })}>{t('patient.deactivate')}</Button>
          : <Button appearance="secondary" size="small" icon={<CheckmarkCircle20Regular />} disabled={statusMut.isPending}
              onClick={() => statusMut.mutate(true)}>{t('patient.activate')}</Button>
      )}
      {!d.deceased && d.status !== 'Merged' && (
        <Button appearance="secondary" size="small" icon={<HeartPulse20Regular />} disabled={deceasedMut.isPending}
          onClick={() => askConfirm({ title: t('patient.confirmDeceasedTitle'), message: t('patient.confirmDeceasedMessage'), confirmLabel: t('patient.markDeceased'), withDate: true, run: (on) => deceasedMut.mutate(on) })}>{t('patient.markDeceased')}</Button>
      )}
    </div>
  )

  return (
    <div className={styles.root}>
      <DetailHeader title={`${d.givenName} ${d.familyName}`} crumbs={crumbs} actions={actions} />

      <div className={styles.sections}>
        <div className={styles.section}>
          <Subtitle2>{t('patient.sections.identity')}</Subtitle2>
          <FieldList rows={identity} />
        </div>
        <div className={styles.section}>
          <Subtitle2>{t('patient.sections.contact')}</Subtitle2>
          <FieldList rows={contact} />
        </div>
        <div className={styles.section}>
          <Subtitle2>{t('patient.sections.tracking')}</Subtitle2>
          <FieldList rows={tracking} />
        </div>

        <div className={styles.section}>
          <Subtitle2>{t('patient.identifiers.title')}</Subtitle2>
          {d.identifiers.length === 0 && <span className={styles.muted}>{t('patient.identifiers.none')}</span>}
          {d.identifiers.map((idf) => (
            <div key={idf.id} className={styles.lineRow}>
              <Field className={styles.grow}><Input readOnly value={idf.system} /></Field>
              <Field className={styles.grow}><Input readOnly value={idf.value} /></Field>
              <Button appearance="subtle" icon={<Delete20Regular />} type="button" aria-label={t('actions.delete')}
                disabled={removeIdMut.isPending} onClick={() => removeIdMut.mutate(idf.id)} />
            </div>
          ))}
          <div className={styles.lineRow}>
            <Field className={styles.grow} label={t('patient.identifiers.system')}>
              <Input value={newId.system} placeholder="urn:lafie:nif:tg" onChange={(_, v) => setNewId((s) => ({ ...s, system: v.value }))} />
            </Field>
            <Field className={styles.grow} label={t('patient.identifiers.value')}>
              <Input value={newId.value} onChange={(_, v) => setNewId((s) => ({ ...s, value: v.value }))} />
            </Field>
            <Button appearance="secondary" icon={<Add20Regular />} type="button"
              disabled={!newId.system.trim() || !newId.value.trim() || addIdMut.isPending} onClick={() => addIdMut.mutate()}>
              {t('patient.identifiers.add')}
            </Button>
          </div>
          {(addIdMut.isError || removeIdMut.isError || statusMut.isError || deceasedMut.isError) && (
            <span className={styles.error}>{((addIdMut.error ?? removeIdMut.error ?? statusMut.error ?? deceasedMut.error) as Error)?.message}</span>
          )}
        </div>
      </div>

      <PatientFormDrawer open={editOpen} onOpenChange={setEditOpen} facilityId={d.facilityId} editId={d.id} onSaved={invalidate} />

      <Dialog open={!!confirm} onOpenChange={(_, dd) => { if (!dd.open) setConfirm(null) }} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{confirm?.title}</DialogTitle>
            <DialogContent>
              <div className={styles.confirmBody}>
                <span>{confirm?.message}</span>
                {confirm?.withDate && (
                  <Field label={t('patient.deceasedDate')}>
                    <Input type="date" value={confirmDate} onChange={(_, v) => setConfirmDate(v.value)} />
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
