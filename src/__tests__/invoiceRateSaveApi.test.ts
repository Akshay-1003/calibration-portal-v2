import { beforeEach, expect, it, vi } from 'vitest';
import { hasInvoiceRateCandidates, saveMissingInvoiceRates } from '../services/invoiceRateSave';
const post = vi.hoisted(() => vi.fn());
vi.mock('../core/api/axiosClient', () => ({ axiosClient: { getInstance: () => ({ post }) } }));
beforeEach(() => { post.mockReset(); });
it('posts explicit preview and save requests with the expected revision', async () => {
  const response = { organization_id: 'customer', organization_name: 'Customer', revision: 3, excluded_count: 0, entries: [] };
  post.mockResolvedValue({ data: response });
  expect(await saveMissingInvoiceRates('invoice', 3, true)).toEqual(response);
  expect(post).toHaveBeenLastCalledWith('/invoice/invoice/rates/save-missing', { revision: 3, preview: true, selections: [] });
  const selections = [{ reference: '0:0', mapping: { range_type: 'basic_size' as const, basic_size: 25, measure_unit: 'mm', unit: 'rs/unit' as const } }];
  await saveMissingInvoiceRates('invoice', 3, false, selections);
  expect(post).toHaveBeenLastCalledWith('/invoice/invoice/rates/save-missing', { revision: 3, preview: false, selections });
});
it('surfaces the server conflict without masking its reason', async () => {
  post.mockRejectedValue({ response: { data: { detail: 'Invoice changed. Reload it.' } } });
  await expect(saveMissingInvoiceRates('invoice', 3, true)).rejects.toThrow('Invoice changed. Reload it.');
});
it('only offers saving for positive mapped service rates', () => {
  const item = { master_gauge_id: 'master', billing_components: [{ process: 'calibration', rate: 250 }] };
  expect(hasInvoiceRateCandidates([item])).toBe(true);
  expect(hasInvoiceRateCandidates([{ ...item, item_kind: 'custom' }])).toBe(false);
  expect(hasInvoiceRateCandidates([{ ...item, source_type: 'quotation' }])).toBe(false);
  expect(hasInvoiceRateCandidates([{ ...item, billing_components: [{ process: 'calibration', rate: 0 }] }])).toBe(false);
  expect(hasInvoiceRateCandidates(undefined)).toBe(false);
});
