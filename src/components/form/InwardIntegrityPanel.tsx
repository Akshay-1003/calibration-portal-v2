import { useCallback, useEffect, useState } from 'react';
import { Button, Checkbox, Label } from '@heroui/react';
import { toast } from 'sonner';
import { apiClient } from '../../services/api';

type ReviewState = {
  revision: number; verified: boolean; can_verify: boolean; can_approve: boolean;
  reassessment_required: boolean;
  snapshot: Record<string, unknown>;
  pending_correction: { reason: string; snapshot: Record<string, unknown> } | null;
  audit: { action: string; at: string; reason?: string; actor_id: string; revision: number }[];
};
type Props = { recordId?: string; inwardId?: string; editing?: boolean;
  onRevision?: (revision: number) => void; onReason?: (reason: string) => void;
};
const labels: Record<string, string> = { identification_number: 'Identification', make: 'Make',
  manf_serial_number: 'Serial number', unit: 'Unit', calibration_frequency: 'Calibration frequency',
  calibration_frequency_unit: 'Frequency unit', calibration_done_under: 'Calibration under',
  calibration_location_type: 'Location', master_gauge_name: 'Gauge', specifications: 'Specifications' };
const display = (value: unknown): string => value == null ? '—' : typeof value === 'object'
  ? JSON.stringify(value, null, 2) : String(value).replaceAll('_', ' ');

export function InwardIntegrityPanel({ recordId, inwardId, editing = false, onRevision, onReason }: Props) {
  const [state, setState] = useState<ReviewState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const base = recordId && inwardId ? `/gauge/inward-record/${recordId}` : '';
  const query = `?inward_id=${encodeURIComponent(inwardId || '')}`;
  const load = useCallback(async () => {
    if (!base) return;
    const response = await apiClient.get<ReviewState>(`${base}/integrity${query}`);
    setState(response); setError(''); setConfirmed(false);
    return response;
  }, [base, query]);
  useEffect(() => {
    let current = true;
    setState(null); setError(''); setReason('');
    if (base) void apiClient.get<ReviewState>(`${base}/integrity${query}`)
      .then(data => { if (current) { setState(data); setConfirmed(false); } })
      .catch(err => { if (current) setError(err instanceof Error ? err.message : 'Unable to load inward review.'); });
    return () => { current = false; };
  }, [base, query]);
  useEffect(() => { if (state) onRevision?.(state.revision); }, [state, onRevision]);
  async function act(action: string, approve?: boolean) {
    if (!state) return;
    setBusy(true);
    try {
      await apiClient.post(`${base}/${action}${query}`, {
        expected_revision: state.revision, ...(approve === undefined ? {} : { approve, reason }),
      });
      await load(); setReason(''); onReason?.('');
      toast.success(action === 'verify' ? 'Inward information verified.' : 'Review saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save review.'); }
    finally { setBusy(false); }
  }
  if (!base) return null;
  return <section aria-label="Inward verification" className="m-4 space-y-3 rounded-lg border border-blue-100 bg-blue-50/40 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold text-slate-800">Inward information review{state ? ` · Revision ${state.revision}` : ''}</h3>
      <Button type="button" size="sm" variant="secondary" isDisabled={busy} onPress={() => { void load().catch(err => setError(err.message)); }}>Refresh review</Button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!state ? <p role="status" className="text-sm text-slate-600">{error ? 'Refresh to try again.' : 'Loading inward information…'}</p> : <>
      <details open={!editing && !state.verified}>
        <summary className="cursor-pointer text-sm font-medium">Critical gauge information</summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(labels).map(([key, label]) =>
          <div key={key} className={key === 'specifications' ? 'sm:col-span-2 lg:col-span-3' : ''}>
            <dt className="text-xs text-slate-500">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{display(state.snapshot[key])}</dd>
          </div>)}</dl>
      </details>
      {state.pending_correction ? <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-3">
        <p className="text-sm font-medium">Correction awaiting supervisor approval. Calibration and publication are paused.</p>
        <p className="text-sm">{state.pending_correction.reason}</p>
        <details><summary className="cursor-pointer text-sm">Proposed changes</summary>
          {Object.entries(state.pending_correction.snapshot).filter(([key, value]) => JSON.stringify(state.snapshot[key]) !== JSON.stringify(value)).map(([key, value]) =>
            <p key={key} className="whitespace-pre-wrap break-words text-sm"><strong>{labels[key] || key.replaceAll('_', ' ')}:</strong> {display(state.snapshot[key])} → {display(value)}</p>)}
        </details>
        {state.can_approve && <div className="flex flex-wrap gap-2"><Button type="button" size="sm" isDisabled={busy || !reason.trim()} onPress={() => { void act('correction-decision', true); }}>Approve correction</Button>
          <Button type="button" size="sm" variant="secondary" isDisabled={busy || !reason.trim()} onPress={() => { void act('correction-decision', false); }}>Reject correction</Button></div>}
      </div> : state.reassessment_required ? <div className="space-y-2">
        <p className="text-sm text-amber-800">Review existing observations against the corrected information before continuing.</p>
        {state.can_approve && <div className="flex flex-wrap gap-2"><Button type="button" size="sm" isDisabled={busy || !reason.trim()} onPress={() => { void act('reassess', true); }}>Observations remain valid</Button>
          <Button type="button" size="sm" variant="secondary" isDisabled={busy || !reason.trim()} onPress={() => { void act('reassess', false); }}>Repeat calibration</Button></div>}
      </div> : state.verified ? <p className="text-sm text-green-700">Critical information verified for this revision.</p> : !editing && state.can_verify ? <div className="flex flex-wrap items-center gap-3">
        <Checkbox isSelected={confirmed} onChange={setConfirmed} className="flex items-start gap-2">
          <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
          <Label className="text-sm">I checked the instrument identity, specifications, unit and calibration requirements.</Label>
        </Checkbox>
        <Button type="button" size="sm" isDisabled={!confirmed || busy} onPress={() => { void act('verify'); }}>Confirm information</Button>
      </div> : !editing ? <p className="text-sm text-slate-600">An authorized calibration technician must verify this revision.</p> : null}
      {(editing || state.can_approve && (state.pending_correction || state.reassessment_required)) && <label className="block text-sm font-medium">Correction / review reason
        <textarea value={reason} onChange={e => { setReason(e.target.value); onReason?.(e.target.value); }} maxLength={2000}
          placeholder="Required for critical corrections after calibration starts" className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm" />
      </label>}
      {state.audit.length > 0 && <details><summary className="cursor-pointer text-sm">Review history · {state.audit.length}</summary><ul className="mt-2 space-y-1 text-xs text-slate-600">
        {state.audit.map((event, i) => <li key={i}>{new Date(event.at).toLocaleString()} · {event.action.replaceAll('_', ' ')} · Revision {event.revision}{event.reason ? ` · ${event.reason}` : ''}</li>)}
      </ul></details>}
    </>}
  </section>;
}
