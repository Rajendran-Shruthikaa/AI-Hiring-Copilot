// FEATURE MGT-02: the "Export" pop-up (choose PDF or CSV and what to include)
// Flow: this pop-up -> /reports/download -> dashboard-and-reports.service.ts exportReports()
import { useState } from 'react'
import { errorMessage } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/server-connection'
import { useToast } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/loading-and-popup-messages'
import { Btn, Ck, Dialog, Ic, Note } from '../../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/shared-components/design-building-blocks'
import { downloadFile } from '../../helpers/download-a-file'

export type ExportFormat = 'pdf' | 'csv'

/**
 * Screen 36: pick PDF or CSV, tick what to include, download. The server
 * logs every export, so the toast says so.
 */
export function ExportDialog({
  title,
  sub,
  sections,
  note,
  url,
  fallbackName,
  onClose,
}: {
  title: string
  sub?: string
  sections?: { key: string; label: string }[]
  note: string
  /** Builds the download address from the chosen format and sections. */
  url: (format: ExportFormat, sections: string[]) => string
  fallbackName: (format: ExportFormat) => string
  onClose: () => void
}) {
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [chosen, setChosen] = useState<string[]>((sections ?? []).map(s => s.key))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const toast = useToast()

  // Download the report
  const download = async () => {
    setBusy(true)
    setErr(null)
    try {
      await downloadFile(url(format, chosen), fallbackName(format))
      toast(`${format.toUpperCase()} downloaded. The export is recorded in the audit log.`)
      onClose()
    } catch (e) {
      setErr(errorMessage(e))
      setBusy(false)
    }
  }

  const types: { value: ExportFormat; icon: 'pdf' | 'table'; label: string; sub: string }[] = [
    { value: 'pdf', icon: 'pdf', label: 'PDF', sub: 'Charts and figures, ready to print' },
    { value: 'csv', icon: 'table', label: 'CSV', sub: 'Raw totals for Excel' },
  ]

  return (
    // Export pop-up
    <Dialog
      width={500}
      icon="download"
      tone="red"
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <>
          {/* Buttons: cancel, or download */}
          <Btn onClick={onClose}>Cancel</Btn>
          {/* Button: download the file */}
          <Btn
            kind="p"
            icon="download"
            busy={busy}
            busyLabel="Preparing…"
            disabled={sections !== undefined && chosen.length === 0}
            why="Tick at least one section"
            onClick={download}
          >
            Download {format.toUpperCase()}
          </Btn>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div className="lab">File type</div>
        {/* Report choices */}
        <div className="gr" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }} role="radiogroup" aria-label="File type">
          {types.map(t => (
            <div
              key={t.value}
              className={`in c${format === t.value ? ' sel' : ''}`}
              role="radio"
              aria-checked={format === t.value}
              tabIndex={0}
              style={{ padding: 12, cursor: 'pointer', transition: 'border-color .25s, box-shadow .25s' }}
              onClick={() => setFormat(t.value)}
              onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setFormat(t.value)}
            >
              <span className={`tile ${format === t.value ? 'red' : 'n'}`} style={{ transition: 'all .25s' }}>
                <Ic n={t.icon} />
              </span>
              <div className="grow">
                <div className="ttl">{t.label}</div>
                <div className="sub">{t.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {sections && (
        <div style={{ minWidth: 0 }}>
          <div className="lab">What to include</div>
          {/* Format choices */}
          <div className="gr" style={{ gridTemplateColumns: '1fr 1fr', gap: 9 }}>
            {sections.map(s => {
              const on = chosen.includes(s.key)
              // Tick or untick this item
              const toggle = () => setChosen(c => (on ? c.filter(k => k !== s.key) : [...c, s.key]))
              return (
                <div key={s.key} className="in grow" style={{ fontSize: 13.5, cursor: 'pointer' }} onClick={toggle}>
                  <Ck on={on} onChange={toggle} label={s.label} />
                  {s.label}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Note: a reminder about the export */}
      <Note tone="g" icon="shield">
        {note}
      </Note>
      {err && (
        <div className="errm">
          <Ic n="alertCircle" />
          {err}
        </div>
      )}
    </Dialog>
  )
}
