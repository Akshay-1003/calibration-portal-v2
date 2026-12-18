import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InvoiceSaveMissingRates } from '../components/billing/InvoiceSaveMissingRates';
import { saveMissingInvoiceRates, type InvoiceRateReview } from '../services/invoiceRateSave';
import { toast } from 'sonner';

const state = vi.hoisted(() => ({ role: 'lab_admin', invalidate: vi.fn() }));
vi.mock('../features/auth', () => ({ useAuth: () => ({ user: { role: state.role } }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: state.invalidate }) }));
vi.mock('../services/invoiceRateSave', () => ({ saveMissingInvoiceRates: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const review: InvoiceRateReview = { organization_id: 'customer', organization_name: 'Customer', revision: 2, excluded_count: 1, entries: [
  { reference: '0:0', gauge_name: 'Caliper', service: 'calibration', rate: 250, mapping: { range_type: 'range', range_min: 0, range_max: 150, measure_unit: 'mm', unit: 'rs/unit' }, status: 'missing' },
  { reference: '1:0', gauge_name: 'Micrometer', service: 'calibration', rate: 100, mapping: { range_type: 'basic_size', basic_size: 25, measure_unit: 'mm', unit: 'rs/unit' }, status: 'existing', reason: 'Existing agreed rate' },
] };
const props = { invoiceId: 'invoice', revision: 2, dirty: false, editable: true, onSaved: vi.fn() };
beforeEach(() => {
  vi.clearAllMocks(); vi.mocked(saveMissingInvoiceRates).mockReset(); state.role = 'lab_admin'; state.invalidate.mockResolvedValue(undefined);
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] });
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: () => {} });
  vi.stubGlobal('ResizeObserver', class { observe(){} unobserve(){} disconnect(){} });
});
it('requires saved invoice changes and does not call the endpoint for dirty invoices', () => {
  render(<InvoiceSaveMissingRates {...props} dirty/>);
  fireEvent.click(screen.getByRole('button', { name: 'Save missing rates to rate card' }));
  expect(toast.error).toHaveBeenCalledWith('Save invoice changes before reviewing missing rates.');
  expect(saveMissingInvoiceRates).not.toHaveBeenCalled();
});
it('hides the action for read-only roles and locked invoices', () => {
  state.role = 'technician';
  const { rerender } = render(<InvoiceSaveMissingRates {...props}/>);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  state.role = 'lab_admin'; rerender(<InvoiceSaveMissingRates {...props} editable={false}/>);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
it('previews and explicitly confirms only selected missing rates, then refreshes rate queries', async () => {
  vi.mocked(saveMissingInvoiceRates).mockResolvedValueOnce(structuredClone(review)).mockResolvedValueOnce({ ...review, entries: [{ ...review.entries[0], status: 'created', reason: 'Saved' }] });
  render(<InvoiceSaveMissingRates {...props}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Save missing rates to rate card' }));
  await screen.findByRole('dialog');
  await screen.findByRole('checkbox', { name: /Caliper/ });
  expect(saveMissingInvoiceRates).toHaveBeenCalledWith('invoice', 2, true, []);
  expect(screen.getByRole('checkbox', { name: /Micrometer/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Save selected rates' }));
  await waitFor(() => expect(saveMissingInvoiceRates).toHaveBeenLastCalledWith('invoice', 2, false, [{ reference: '0:0', mapping: review.entries[0].mapping }]));
  await waitFor(() => expect(props.onSaved).toHaveBeenCalledOnce());
  expect(state.invalidate).toHaveBeenCalledWith({ queryKey: ['rate-cards', 'customer'] });
  expect(screen.getByRole('button', { name: 'Save selected rates' })).toBeDisabled();
});
it('retains failed rows and entered mapping for correction without creating rates automatically', async () => {
  vi.mocked(saveMissingInvoiceRates).mockResolvedValueOnce(structuredClone(review)).mockImplementationOnce(async (_id, _revision, _preview, selections) => ({ ...review, entries: [{ ...review.entries[0], mapping: selections![0].mapping, status: 'invalid', reason: 'Range must cover the invoice item' }] }));
  render(<InvoiceSaveMissingRates {...props}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Save missing rates to rate card' }));
  const input = await screen.findByLabelText('Range from 0:0');
  fireEvent.change(input, { target: { value: '200' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save selected rates' }));
  await screen.findByText('Range must cover the invoice item');
  expect(screen.getByLabelText('Range from 0:0')).toHaveValue(200);
  expect(screen.getByRole('checkbox', { name: /Caliper/ })).toBeChecked();
  expect(props.onSaved).not.toHaveBeenCalled();
});
it('shows backend failures and offers retry', async () => {
  vi.mocked(saveMissingInvoiceRates).mockRejectedValueOnce(new Error('Invoice changed. Reload it.'));
  render(<InvoiceSaveMissingRates {...props}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Save missing rates to rate card' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invoice changed. Reload it.');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
});
