import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { quotationItemFormSchema, buildQuotationItemPayload } from '../lib/validations/quotationSchemas';
import { normalizeQuotation, buildQuotationUpsertPayload } from '../hooks/queries/quotations';
import { resolveQuotationRangeSize } from '../utils/quotationDocumentUtils';
import { useQuotationStore } from '../store/quotationStore';
import { QuotationForm } from '../components/billing/QuotationForm';

vi.mock('../hooks/useGaugeMastersWithQuery', () => ({ useGaugeMastersWithQuery: () => ({ gaugeMasterList: [], loading: false }) }));
vi.mock('../hooks/useOrganizationsWithQuery', () => ({ useOrganizationsWithQuery: () => ({ organizations: [], loading: false }) }));
vi.mock('../hooks/queries/accountDetails', () => ({ useAccountDetailsQuery: () => ({ data: { accountDetails: [] }, isLoading: false }) }));

const rangeInput = {
  gauge_id: 'gauge', gauge_name: 'Surface Roughness Chart', quantity: '1', unit: 'mm',
  dimension_mode: 'range_only' as const, range_from: '0.0008', range_to: '0.2500',
  base_price: '9500', discount_type: 'percentage' as const, discount_value: '15', hsn_sac: '',
};

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  useQuotationStore.setState({ currentQuotation: null });
});

describe('quotation specification entry and persistence', () => {
  it('accepts precise decimal ranges without requiring inactive basic-size fields', () => {
    const payload = buildQuotationItemPayload(quotationItemFormSchema.parse(rangeInput));
    expect(payload).toMatchObject({ range_from: 0.0008, range_to: 0.25, range_size: '0.0008 - 0.25', base_price: 9500 });
    expect(payload.hsn_sac).toBeUndefined();
  });

  it('accepts alphanumeric free text and excludes stale range values', () => {
    const payload = buildQuotationItemPayload(quotationItemFormSchema.parse({ ...rangeInput,
      dimension_mode: 'free_text', basic_size: 'Ra 0.0008–0.2500 / set of 6', unit_enabled: false,
    }));
    expect(payload.range_size).toBe('Ra 0.0008–0.2500 / set of 6');
    expect(payload.range_from).toBeUndefined();
    expect(payload.range_to).toBeUndefined();
    expect(payload.unit).toBe('');
  });

  it('validates the chosen specification and reversed ranges', () => {
    expect(quotationItemFormSchema.safeParse({ ...rangeInput, dimension_mode: 'free_text', basic_size: '' }).success).toBe(false);
    expect(quotationItemFormSchema.safeParse({ ...rangeInput, range_from: '1', range_to: '0.25' }).success).toBe(false);
    expect(quotationItemFormSchema.safeParse({ ...rangeInput, dimension_mode: 'basic_size_only', basic_size: 'M10 × 1.5', range_from: '', range_to: '' }).success).toBe(true);
  });

  it('keeps blank HSN and disabled units after saving and reloading', () => {
    const quotation = normalizeQuotation({ id: 'quote', quotation_items: [{ gauge_name: 'Chart',
      range_size: 'Ra 10 / six pieces', basic_size: 'Ra 10 / six pieces', unit: null, hsn_sac: null,
      specifications: { quotation_dimension_mode: 'free_text' }, base_price: 100,
    }] });
    expect(quotation.items[0]).toMatchObject({ unit: '', hsn_sac: '', dimension_mode: 'free_text' });
    const payload = buildQuotationUpsertPayload(quotation);
    expect(payload.quotation_items[0]).toMatchObject({ unit: '', hsn_sac: '', range_size: 'Ra 10 / six pieces' });
    expect(resolveQuotationRangeSize({ rangeSize: quotation.items[0].range_size, unit: quotation.items[0].unit })).toBe('Ra 10 / six pieces');
  });

  it('uses the entered specification rather than the gauge master snapshot', () => {
    expect(resolveQuotationRangeSize({ rangeSize: '0.0008 - 0.25', unit: '', specifications: { basic_size: 500 } })).toBe('0.0008 - 0.25');
    expect(resolveQuotationRangeSize({ rangeSize: '0.0008 - 0.25', unit: 'µm' })).toBe('0.0008 - 0.25 µm');
  });

  it('keeps a customer-selected free-text specification type and accepts mixed text', async () => {
    render(<QuotationForm />);
    fireEvent.change(screen.getByPlaceholderText('Select or type new gauge name'), { target: { value: 'Chart set' } });
    fireEvent.click(screen.getByRole('button', { name: /Specification Type$/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Other (Free Text)' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. Ra 0.0008–0.2500, set of 6'), { target: { value: 'Ra 10 / 6 pieces' } });
    fireEvent.change(screen.getByPlaceholderText('Enter base price'), { target: { value: '100' } });
    expect(screen.queryByPlaceholderText('Enter range start')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Quotation' }));
    await waitFor(() => expect(useQuotationStore.getState().currentQuotation?.items).toHaveLength(1));
    expect(useQuotationStore.getState().currentQuotation?.items?.[0]).toMatchObject({ dimension_mode: 'free_text', range_size: 'Ra 10 / 6 pieces' });
  });

  it('adds the screenshot decimal range through the actual form and resets entry settings', async () => {
    render(<QuotationForm />);
    fireEvent.change(screen.getByPlaceholderText('Select or type new gauge name'), { target: { value: 'Surface Roughness Chart' } });
    const from = screen.getByPlaceholderText('Enter range start') as HTMLInputElement;
    const to = screen.getByPlaceholderText('Enter range end') as HTMLInputElement;
    fireEvent.change(from, { target: { value: '0.0008' } });
    fireEvent.change(to, { target: { value: '0.2500' } });
    fireEvent.change(screen.getByPlaceholderText('Enter base price'), { target: { value: '9500' } });
    expect(from.validity.stepMismatch).toBe(false);
    expect(screen.getByPlaceholderText('Enter HSN/SAC')).toHaveValue('');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include unit' }));
    expect(screen.getByPlaceholderText('mm')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Quotation' }));
    await waitFor(() => expect(useQuotationStore.getState().currentQuotation?.items).toHaveLength(1));
    expect(useQuotationStore.getState().currentQuotation?.items?.[0]).toMatchObject({ unit: '', hsn_sac: '', range_from: 0.0008, range_to: 0.25 });
    expect(screen.getByRole('checkbox', { name: 'Include unit' })).toBeChecked();
    fireEvent.change(screen.getByPlaceholderText('Select or type new gauge name'), { target: { value: 'Caliper' } });
    fireEvent.change(screen.getByPlaceholderText('Enter range start'), { target: { value: '0' } });
    fireEvent.change(screen.getByPlaceholderText('Enter range end'), { target: { value: '150' } });
    fireEvent.change(screen.getByPlaceholderText('Enter base price'), { target: { value: '100' } });
    fireEvent.change(screen.getByPlaceholderText('Enter HSN/SAC'), { target: { value: '9031' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Quotation' }));
    await waitFor(() => expect(useQuotationStore.getState().currentQuotation?.items).toHaveLength(2));
    const items = useQuotationStore.getState().currentQuotation?.items ?? [];
    expect(items[0].unit).toBe('');
    expect(items[1]).toMatchObject({ unit: 'mm', hsn_sac: '9031' });
  });
});
