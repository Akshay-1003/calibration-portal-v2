import { axiosClient } from '../core/api/axiosClient';

export type InvoiceRateMapping = {
  range_type: 'range' | 'basic_size' | 'specification';
  range_min?: number;
  range_max?: number;
  basic_size?: number;
  standard_specification?: string;
  least_count?: number;
  measure_unit: string;
  unit: 'rs/unit';
};
export type InvoiceRateEntry = {
  reference: string;
  gauge_name: string;
  service: string;
  rate: number;
  mapping: InvoiceRateMapping;
  status: 'missing' | 'invalid' | 'existing' | 'duplicate' | 'conflict' | 'created';
  reason?: string;
};
export type InvoiceRateReview = {
  organization_id: string;
  organization_name: string;
  revision: number;
  excluded_count: number;
  entries: InvoiceRateEntry[];
};
export async function saveMissingInvoiceRates(invoiceId: string, revision: number, preview: boolean, selections: { reference: string; mapping: InvoiceRateMapping }[] = []): Promise<InvoiceRateReview> {
  try {
    const response = await axiosClient.getInstance().post<InvoiceRateReview>(`/invoice/${encodeURIComponent(invoiceId)}/rates/save-missing`, { revision, preview, selections });
    return response.data;
  } catch (error) {
    const detail = (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail;
    throw new Error(typeof detail === 'string' ? detail : error instanceof Error ? error.message : 'Unable to save missing rates.');
  }
}


export function hasInvoiceRateCandidates(items: { master_gauge_id?: string | null; item_kind?: string | null; source_type?: string | null; billing_components?: { process?: string | null; rate?: number | null; return_as_is?: boolean; line_type?: string | null }[] | null }[] | null | undefined): boolean {
  return Boolean(items?.some(item => item.master_gauge_id && item.item_kind !== 'custom' && item.source_type !== 'quotation' && item.billing_components?.some(component => ['calibration', 'repair'].includes(component.process || '') && Number(component.rate) > 0 && !component.return_as_is && component.line_type !== 'spare_part')));
}
