import { formatSpecificationForPrint } from './specificationPrintFormatter';

/** Quotation dimensions are a captured product description, not gauge-type service metadata. */
export function quotationInvoiceSpecification(item: Record<string, unknown>): string {
  const text = (value: unknown) => value === undefined || value === null ? '' : String(value).trim();
  const specs = item.specifications && typeof item.specifications === 'object' && !Array.isArray(item.specifications)
    ? item.specifications as Record<string, unknown> : {};
  const captured = text(item.range_size) || text(specs.description) || text(item.quotation_label);
  if (captured) return captured;
  const from = text(item.range_from), to = text(item.range_to);
  if (from || to) return `${from || '-'} - ${to || '-'}${item.unit ? ` ${item.unit}` : ''}`;
  const basic = text(item.basic_size);
  if (basic) return basic;
  return formatSpecificationForPrint(item.specifications || item.specification, text(item.unit)) || '-';
}
