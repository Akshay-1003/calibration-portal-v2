import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, Input, Modal, Select, ListBox, Label } from '@heroui/react';
import { toast } from 'sonner';
import { useAuth } from '../../features/auth';
import { saveMissingInvoiceRates, type InvoiceRateEntry, type InvoiceRateMapping, type InvoiceRateReview } from '../../services/invoiceRateSave';

export function InvoiceSaveMissingRates({ invoiceId, revision, dirty, editable, onSaved }: {
  invoiceId: string; revision: number; dirty: boolean; editable: boolean; onSaved: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<InvoiceRateReview | null>(null);
  const [entries, setEntries] = useState<InvoiceRateEntry[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  if (!editable || !['lab_admin', 'org_admin', 'super_admin', 'superadmin'].includes(user?.role ?? '')) return null;
  const toggle = (reference: string, checked: boolean) => setSelected(current => checked ? [...new Set([...current, reference])].slice(0, 100) : current.filter(value => value !== reference));
  const patch = (reference: string, value: Partial<InvoiceRateMapping>) => setEntries(current => current.map(row => row.reference === reference ? { ...row, mapping: { ...row.mapping, ...value } } : row));
  const request = async (preview: boolean, initial = false) => {
    setBusy(true); setError('');
    try {
      const selections = initial ? [] : entries.filter(row => selected.includes(row.reference)).map(({ reference, mapping }) => ({ reference, mapping }));
      const result = await saveMissingInvoiceRates(invoiceId, initial ? revision : review?.revision ?? revision, preview, selections);
      setReview(result); setEntries(result.entries);
      setSelected(result.entries.filter(row => ['missing', 'invalid', 'conflict'].includes(row.status) && (initial || selected.includes(row.reference))).map(row => row.reference).slice(0, 100));
      if (!preview) {
        const created = result.entries.filter(row => row.status === 'created').length;
        const skipped = result.entries.filter(row => ['existing', 'duplicate'].includes(row.status)).length;
        const failed = result.entries.length - created - skipped;
        if (failed) toast.error(`${created} rates created · ${skipped} skipped · ${failed} need correction`);
        else toast.success(`${created} rates created · ${skipped} skipped`);
        if (created) {
          onSaved();
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['rate-cards', result.organization_id] }),
            queryClient.invalidateQueries({ queryKey: ['rate-card-entries', result.organization_id] }),
          ]);
        }
      }
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to save rates.';
      setError(message); toast.error(message);
    } finally { setBusy(false); }
  };
  const start = () => {
    if (dirty) { toast.error('Save invoice changes before reviewing missing rates.'); return; }
    setOpen(true); setReview(null); setEntries([]); setSelected([]); void request(true, true);
  };
  const fields = <div className="space-y-4">
    <p className="text-sm text-slate-600">{review?.organization_name || 'Organization rate card'}. Save unit rates before discounts and GST for future invoices. Existing rates and this invoice will stay unchanged.</p>
    {busy && !review && <p role="status">Loading missing rates…</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {review && !entries.length && <p>No eligible missing rates. Custom items, quotation/PO prices, and zero rates are excluded.</p>}
    {entries.map(row => {
      const locked = busy || ['existing', 'duplicate', 'created'].includes(row.status);
      const mapping = row.mapping;
      const numeric = (key: 'range_min' | 'range_max' | 'basic_size' | 'least_count', label: string) => <label className="space-y-1 text-sm">{label}<Input aria-label={`${label} ${row.reference}`} type="number" step="any" value={mapping[key] === undefined ? '' : String(mapping[key])} onChange={event => patch(row.reference, { [key]: event.target.value === '' ? undefined : Number(event.target.value) })} disabled={locked}/></label>;
      return <div key={row.reference} className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-3"><Checkbox aria-label={`Select ${row.gauge_name} ${row.reference}`} isSelected={selected.includes(row.reference)} onChange={checked => toggle(row.reference, checked)} isDisabled={locked}><Checkbox.Content><Checkbox.Control><Checkbox.Indicator/></Checkbox.Control><Label>{row.gauge_name} · {row.service}</Label></Checkbox.Content></Checkbox><span className="whitespace-nowrap text-sm font-semibold">₹{row.rate.toFixed(2)} / unit</span></div>
        <p className="text-sm text-slate-500">{row.status === 'missing' ? 'Missing rate' : row.reason || row.status}</p>
        {!['existing', 'duplicate', 'created'].includes(row.status) && <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1 text-sm"><Label>Specification type</Label><Select aria-label={`Specification type ${row.reference}`} selectedKey={mapping.range_type} onSelectionChange={key => patch(row.reference, { range_type: key as InvoiceRateMapping['range_type'], range_min: undefined, range_max: undefined, basic_size: undefined, standard_specification: undefined })} isDisabled={locked}><Select.Trigger className="w-full"><Select.Value/><Select.Indicator/></Select.Trigger><Select.Popover><ListBox>{[{id:'range',label:'Range'},{id:'basic_size',label:'Basic size'},{id:'specification',label:'Standard specification'}].map(option => <ListBox.Item key={option.id} id={option.id} textValue={option.label}>{option.label}<ListBox.ItemIndicator/></ListBox.Item>)}</ListBox></Select.Popover></Select></div>
          {mapping.range_type === 'range' && <>{numeric('range_min', 'Range from')}{numeric('range_max', 'Range to')}</>}
          {mapping.range_type === 'basic_size' && numeric('basic_size', 'Basic size')}
          {mapping.range_type === 'specification' && <label className="space-y-1 text-sm">Specification<Input aria-label={`Specification ${row.reference}`} value={mapping.standard_specification || ''} onChange={event => patch(row.reference, { standard_specification: event.target.value })} disabled={locked}/></label>}
          <label className="space-y-1 text-sm">Measurement unit<Input aria-label={`Measurement unit ${row.reference}`} value={mapping.measure_unit} onChange={event => patch(row.reference, { measure_unit: event.target.value })} disabled={locked}/></label>
          {numeric('least_count', 'Least count (optional)')}
        </div>}
      </div>;
    })}
    {review && <p className="text-sm text-slate-500">{selected.length} selected (maximum 100) · {review.excluded_count} ineligible components excluded. Discount: 0% · Pricing unit: rs/unit</p>}
  </div>;
  const actions = <><Button variant="outline" onPress={() => setOpen(false)} isDisabled={busy}>Close</Button>{error && !review && <Button onPress={() => void request(true, true)} isDisabled={busy}>Retry</Button>}<Button variant="outline" onPress={() => void request(true)} isDisabled={busy || !selected.length}>Review changes</Button><Button variant="primary" onPress={() => void request(false)} isDisabled={busy || dirty || !selected.length}>{busy ? 'Processing…' : 'Save selected rates'}</Button></>;
  return <><div className="flex justify-end"><Button variant="outline" onPress={start} isDisabled={busy}>Save missing rates to rate card</Button></div>
    <Modal.Root isOpen={open} onOpenChange={value => { if (!busy) setOpen(value); }}><Modal.Backdrop><Modal.Container size="lg"><Modal.Dialog><Modal.CloseTrigger isDisabled={busy}/><Modal.Header><Modal.Heading>Save Missing Organization Rates</Modal.Heading></Modal.Header><Modal.Body>{fields}</Modal.Body><Modal.Footer>{actions}</Modal.Footer></Modal.Dialog></Modal.Container></Modal.Backdrop></Modal.Root>
  </>;
}
