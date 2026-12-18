const CURRENCY_PRECISION = 100;

const toFiniteNumber = (value: number | string | null | undefined): number => {
  const numericValue =
    typeof value === 'string' ? Number(value.replaceAll(',', '').trim()) : Number(value);

  return Number.isFinite(numericValue) ? numericValue : 0;
};

export const roundCurrency = (value: number): number =>
  Math.round((toFiniteNumber(value) + Number.EPSILON) * CURRENCY_PRECISION) / CURRENCY_PRECISION;

export const clampPercentage = (value: number): number =>
  Math.min(100, Math.max(0, roundCurrency(value)));

export const calculateLineAmount = (
  rate: number | string | null | undefined,
  quantity: number | string | null | undefined,
): number => roundCurrency(toFiniteNumber(rate) * Math.max(0, toFiniteNumber(quantity)));

export const calculateSubtotal = (
  lineItems: Array<{ rate: number | string | null | undefined; quantity: number | string | null | undefined }>,
): number =>
  roundCurrency(
    lineItems.reduce(
      (sum, item) => sum + calculateLineAmount(item.rate, item.quantity),
      0,
    ),
  );

export const deriveDiscountPercentFromAmount = (
  subtotal: number,
  discountAmount: number,
): number => {
  const safeSubtotal = roundCurrency(subtotal);
  if (safeSubtotal <= 0) {
    return 0;
  }

  return clampPercentage((toFiniteNumber(discountAmount) / safeSubtotal) * 100);
};

export interface InvoiceTotalsFromPercentageInput {
  subtotal: number;
  discountBase?: number;
  discountPercent: number;
  packing: number;
  courier: number;
  chargesBeforeGst?: boolean;
  cgstRate: number;
  sgstRate: number;
  cgstAmount?: number;
  sgstAmount?: number;
}

export interface InvoiceTotalsFromAmountInput {
  subtotal: number;
  discountAmount: number;
  packing: number;
  courier: number;
  chargesBeforeGst?: boolean;
  cgstRate?: number;
  sgstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
}

const resolveInvoiceTax = (base: number, rate: number | undefined, amount: number | undefined) => {
  if (base <= 0) return { rate: 0, amount: 0 };
  const selectedRate = clampPercentage(rate ?? 9);
  const taxAmount = roundCurrency(Math.max(0, amount === undefined ? base * selectedRate / 100 : toFiniteNumber(amount)));
  return { rate: amount === undefined ? selectedRate : clampPercentage(taxAmount / base * 100), amount: taxAmount };
};

export const calculateInvoiceTotalsFromPercentage = (
  input: InvoiceTotalsFromPercentageInput,
) => {
  const subtotal = roundCurrency(input.subtotal);
  const discountPercent = clampPercentage(input.discountPercent);
  const packing = roundCurrency(input.packing);
  const courier = roundCurrency(input.courier);

  const discountBase = roundCurrency(Math.min(subtotal, Math.max(0, input.discountBase ?? subtotal)));
  const discountAmount = roundCurrency((discountBase * discountPercent) / 100);
  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountAmount) + (input.chargesBeforeGst ? packing + courier : 0));
  const cgst = resolveInvoiceTax(taxableAmount, input.cgstRate, input.cgstAmount);
  const sgst = resolveInvoiceTax(taxableAmount, input.sgstRate, input.sgstAmount);
  const cgstRate = cgst.rate, sgstRate = sgst.rate;
  const cgstAmount = cgst.amount, sgstAmount = sgst.amount;
  const finalAmount = roundCurrency(
    taxableAmount + (input.chargesBeforeGst ? 0 : packing + courier) + cgstAmount + sgstAmount,
  );

  return {
    subtotal,
    discountBase,
    discountPercent,
    discountAmount,
    taxableAmount,
    packing,
    courier,
    cgstRate,
    sgstRate,
    cgstAmount,
    sgstAmount,
    finalAmount,
  };
};

export const calculateInvoiceTotalsFromAmount = (
  input: InvoiceTotalsFromAmountInput,
) => {
  const subtotal = roundCurrency(input.subtotal);
  const discountAmount = roundCurrency(Math.max(0, input.discountAmount));
  const packing = roundCurrency(input.packing);
  const courier = roundCurrency(input.courier);
  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountAmount) + (input.chargesBeforeGst ? packing + courier : 0));

  const cgst = resolveInvoiceTax(taxableAmount, input.cgstRate, input.cgstAmount);
  const sgst = resolveInvoiceTax(taxableAmount, input.sgstRate, input.sgstAmount);
  const cgstRate = cgst.rate, sgstRate = sgst.rate;
  const cgstAmount = cgst.amount, sgstAmount = sgst.amount;
  const finalAmount = roundCurrency(
    taxableAmount + (input.chargesBeforeGst ? 0 : packing + courier) + cgstAmount + sgstAmount,
  );

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    packing,
    courier,
    cgstRate,
    sgstRate,
    cgstAmount,
    sgstAmount,
    finalAmount,
  };
};
