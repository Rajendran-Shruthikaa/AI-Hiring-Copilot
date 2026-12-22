// FEATURE HR-11: CONSENT screen
// Flow: this screen -> /intake/consent -> cv-upload.service.ts
import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/server-connection'
import { useLoad, useToast } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/loading-and-popup-messages'
import { Btn, CheckLine, Chip, Ck, Dialog, Field, Hd, Ic, Note, PageError, PageLoading, Select } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/design-building-blocks'
import { CONSENT_SOURCES, PROOF_TYPES, consentLabel } from '../../helpers/consent-choices'

// One consent record
interface Row {
  application_id: string
  position_id: string
  position: string
  file_name: string
  email: string | null
  candidate_code: string | null
  state: 'confirmed' | 'pending' | 'withdrawn'
  source: string | null
  attached: boolean
  notice_version: string
  confirmed_at: string | null
  confirmed_by: string | null
}

const STATE = { confirmed: ['g', 'Confirmed'], pending: ['a', 'Pending'], withdrawn: ['r', 'Withdrawn'] } as const
// Formats a date like "21 Dec 2026"
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** HR-11: every CV's consent status, and confirming the ones still pending. */
export default function Consent() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const batch = params.get('batch')
  const { data, error, loading, reload } = useLoad<{ rows: Row[] }>('/intake/consent', batch ? { batch } : undefined)
  // picked = ticked CVs; source = how consent was given; proof = optional file
  const [picked, setPicked] = useState<string[]>([])
  const [source, setSource] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<Row | null>(null)
  const proofInput = useRef<HTMLInputElement>(null)

  if (loading && !data) return <PageLoading />
  if (error || !data) return <PageError message={error ?? 'Unable to load'} onRetry={reload} />

  // Pending CVs are listed first
  const order = { pending: 0, confirmed: 1, withdrawn: 2 }
  const rows = [...data.rows].sort((a, b) => order[a.state] - order[b.state])
  const pending = rows.filter(r => r.state === 'pending')
  const chosen = pending.filter(r => picked.includes(r.application_id))

  // Tick or untick one CV
  const toggle = (id: string) => {
    setAgreed(false)
    setPicked(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))
  }

  // Confirm consent
  const confirm = async () => {
    setBusy(true)
    try {
      // Send 50 at a time, so a large upload does not time out.
      let message = ''
      for (let i = 0; i < chosen.length; i += 50) {
        const part = chosen.slice(i, i + 50)
        // The proof file is stored first, then the consent is confirmed
        if (proof) {
          const form = new FormData()
          form.append('application_ids', JSON.stringify(part.map(r => r.application_id)))
          form.append('proof', proof)
          await api.post('/intake/consent/proof', form)
        }
        const { data: res } = await api.post<{ message: string }>('/intake/consent/confirm', {
          items: part.map(r => ({ application_id: r.application_id, source })),
        })
        message = res.message
      }
      toast(message)
      navigate(`/hr/progress?position=${params.get('position') ?? chosen[0].position_id}${batch ? `&batch=${batch}` : ''}`)
    } catch (err) {
      toast(errorMessage(err, 'Unable to confirm consent'), true)
      setBusy(false)
      // Some may already be confirmed, so show the up to date list.
      reload()
    }
  }

  // Open the proof file
  const openProof = async (row: Row) => {
    try {
      const r = await api.get(`/intake/applications/${row.application_id}/consent-proof`, { responseType: 'blob' })
      const url = URL.createObjectURL(r.data as Blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `consent-proof-${row.candidate_code ?? 'cv'}`
      const name = /filename="([^"]+)"/.exec(String(r.headers['content-disposition'] ?? ''))?.[1]
      if (name) a.download = name
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast(errorMessage(err, 'Unable to open the proof'), true)
    }
  }

  // Remove a CV
  const remove = async (row: Row) => {
    setBusy(true)
    try {
      await api.delete(`/intake/applications/${row.application_id}`)
      toast(`${row.file_name} removed`)
      // The list changed, so the statement has to be ticked again.
      setAgreed(false)
      setPicked(cur => cur.filter(x => x !== row.application_id))
      reload()
    } catch (err) {
      toast(errorMessage(err, 'Unable to remove the CV'), true)
    } finally {
      setRemoving(null)
      setBusy(false)
    }
  }

  return (
    <>
      {/* Page heading */}
      <Hd back={{ label: 'Upload CVs', to: '/hr/upload' }} title="Consent records" ds="A CV is read only when its consent is confirmed." />

      {/* No CVs yet */}
      {rows.length === 0 ? (
        // Note: there are no CVs yet
        <Note tone="b">No CVs yet. Add them on the Upload CVs page.</Note>
      ) : (
        // Consent table
        <div className="panel">
          {/* "Tick all pending" box */}
          {pending.length > 1 && (
            <div style={{ padding: '12px 18px 0' }}>
              {/* Tick box: select every waiting CV */}
              <CheckLine
                on={chosen.length === pending.length}
                onChange={on => {
                  setAgreed(false)
                  setPicked(on ? pending.map(r => r.application_id) : [])
                }}
              >
                All {pending.length} pending CVs
              </CheckLine>
            </div>
          )}
          {/* One row per CV */}
          {rows.map(r => (
            <div key={r.application_id} className="row" style={{ padding: '12px 18px', gap: 12, borderBottom: '1px solid var(--line)' }}>
              {r.state === 'pending' ? (
                <Ck on={picked.includes(r.application_id)} onChange={() => toggle(r.application_id)} label={`Confirm consent for ${r.file_name}`} />
              ) : (
                <Ic n="doc" />
              )}
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="ttl nw" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.file_name}>
                  {r.candidate_code ? `${r.candidate_code} · ` : ''}
                  {r.position}
                </div>
                <div className="sub">
                  {r.state === 'pending'
                    ? (r.email ?? 'No email')
                    : `${consentLabel(r.source)}${r.confirmed_at ? ` · recorded by ${r.confirmed_by ?? 'HR'} on ${day(r.confirmed_at)}` : ''} · notice v${r.notice_version}`}
                </div>
              </div>
              {/* Button to open the attached proof */}
              {r.attached && (
                // Button: open the consent proof
                <Btn sm icon="doc" onClick={() => void openProof(r)}>
                  Proof
                </Btn>
              )}
              <Chip tone={STATE[r.state][0]}>{STATE[r.state][1]}</Chip>
              {/* Only a pending CV can be removed */}
              {r.state === 'pending' && (
                <span
                  className="ib"
                  role="button"
                  tabIndex={0}
                  aria-label={`Remove ${r.file_name}`}
                  title="Remove this CV"
                  style={{ width: 30, height: 30, fontSize: 19 }}
                  onClick={() => setRemoving(r)}
                  onKeyDown={e => e.key === 'Enter' && setRemoving(r)}
                >
                  <Ic n="close" />
                </span>
              )}
            </div>
          ))}
          {pending.length > 0 && (
            <>
              {/* Details under a row */}
              {/* These choices apply to all the ticked CVs */}
              <div className="gr" style={{ gridTemplateColumns: '1fr 1fr', padding: '14px 18px 0' }}>
                {/* Field: how they gave consent */}
                <Field label="How did they give consent?">
                  {/* Dropdown: consent method */}
                  <Select value={source} onChange={setSource} ariaLabel="Consent source" placeholder="Choose one" options={CONSENT_SOURCES} />
                </Field>
                {/* Field: proof of consent */}
                <Field label="Proof of consent">
                  <div className="row" style={{ gap: 8 }}>
                    {/* Button: attach or change the proof file */}
                    <Btn icon="folder" onClick={() => proofInput.current?.click()}>
                      {proof ? 'Change file' : 'Attach a file'}
                    </Btn>
                    <span className="grow nw t2" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {proof?.name}
                    </span>
                    {/* Hidden file picker for the proof file */}
                    <input
                      ref={proofInput}
                      type="file"
                      hidden
                      accept={PROOF_TYPES}
                      onChange={e => {
                        setProof(e.target.files?.[0] ?? null)
                        e.target.value = ''
                      }}
                    />
                  </div>
                </Field>
              </div>
              <div style={{ padding: '14px 18px 0' }}>
                {/* HR must tick this statement before confirming */}
                <CheckLine on={agreed} onChange={setAgreed}>
                  The ticked candidates were told that AI helps read their CVs, and agreed.
                </CheckLine>
              </div>
              <div className="row" style={{ padding: '13px 18px 15px', justifyContent: 'flex-end' }}>
                {/* Button: confirm consent for the ticked CVs */}
                <Btn
                  kind="p"
                  arrow
                  busy={busy}
                  busyLabel="Working"
                  disabled={!chosen.length || !source || !agreed}
                  why={!chosen.length ? 'Tick at least one CV' : !source ? 'Choose how they gave consent' : 'Tick the statement first'}
                  onClick={() => void confirm()}
                >
                  Confirm and read {chosen.length || ''} CV{chosen.length === 1 ? '' : 's'}
                </Btn>
              </div>
            </>
          )}
        </div>
      )}

      {removing && (
        // Remove pop-up
        <Dialog
          icon="close"
          tone="red"
          title={`Remove ${removing.file_name}?`}
          sub="The uploaded file and its record are deleted. This cannot be undone."
          onClose={() => setRemoving(null)}
          footer={
            <>
              {/* Buttons: cancel, or remove the CV */}
              <Btn onClick={() => setRemoving(null)}>Cancel</Btn>
              {/* Button: confirm removing the CV */}
              <Btn kind="p" busy={busy} onClick={() => void remove(removing)}>
                Remove CV
              </Btn>
            </>
          }
        >
          <div className="sub">You can upload the file again if you need it.</div>
        </Dialog>
      )}
    </>
  )
}
