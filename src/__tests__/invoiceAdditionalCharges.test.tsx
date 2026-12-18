import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { InvoiceChargeInput } from '../components/billing/InvoiceChargeInput';
import { calculateInvoiceTotalsFromAmount, calculateInvoiceTotalsFromPercentage } from '../utils/invoiceCalculations';
import { transformInvoiceToInvoiceData } from '../components/billing/invoiceUtils';
import { buildInvoiceSummaryRows } from '../utils/invoiceSummaryRows';
import { buildInvoicePdfDisplayRows } from '../utils/invoicePdfRows';
import { invoice } from './fixtures/quotationInvoice';

it('adds packaging and freight after discounts and before GST without double counting', () => {
 const input = {subtotal:1000,packing:50,courier:100,cgstRate:9,sgstRate:9,chargesBeforeGst:true};
 for (const totals of [calculateInvoiceTotalsFromPercentage({...input,discountPercent:10}),calculateInvoiceTotalsFromAmount({...input,discountAmount:100})]) {
  expect(totals.taxableAmount).toBe(1050);
  expect(totals.cgstAmount).toBe(94.5);
  expect(totals.sgstAmount).toBe(94.5);
  expect(totals.finalAmount).toBe(1239);
 }
 const legacy = calculateInvoiceTotalsFromPercentage({...input,chargesBeforeGst:false,discountPercent:10});
 expect(legacy.taxableAmount).toBe(900);expect(legacy.finalAmount).toBe(1212);
});
it('retains the saved treatment and orders product PDF charges before taxable value', () => {
 const saved={...invoice,invoice_details:{...invoice.invoice_details,packing:50,courier:100,charges_before_gst:true,cgst:3497.18,sgst:3497.18,grand_total:45851.86}};
 const data=transformInvoiceToInvoiceData(saved);
 expect(data.taxable_amount).toBe(38857.5);expect(data.grand_total).toBe(45851.86);
 const keys=buildInvoiceSummaryRows(data,buildInvoicePdfDisplayRows(data.items,{quotationMode:true})).map(row=>row.key);
 expect(keys.indexOf('packing-forwarding')).toBeLessThan(keys.indexOf('quotation-taxable'));
 expect(keys.indexOf('courier-transport')).toBeLessThan(keys.indexOf('quotation-taxable'));
 expect(keys.indexOf('quotation-taxable')).toBeLessThan(keys.indexOf('cgst'));
});
it('enables a selected charge, clears it on removal and locks controlled inputs', () => {
 function Form(){const [value,setValue]=useState(0);return <InvoiceChargeInput label="Packaging charges" value={value} onChange={setValue}/>;}
 const view=render(<Form/>);
 expect(screen.getByLabelText('Packaging charges amount')).toBeDisabled();
 fireEvent.click(screen.getByRole('checkbox',{name:'Packaging charges'}));
 const amount=screen.getByLabelText('Packaging charges amount');expect(amount).toBeEnabled();
 fireEvent.change(amount,{target:{value:'50'}});expect(amount).toHaveValue(50);
 fireEvent.click(screen.getByRole('checkbox',{name:'Packaging charges'}));
 expect(amount).toHaveValue(0);expect(amount).toBeDisabled();
 view.unmount();
 render(<InvoiceChargeInput label="Freight charges" value={100} onChange={()=>{}} disabled/>);
 expect(screen.getByRole('checkbox',{name:'Freight charges'})).toBeDisabled();
 expect(screen.getByLabelText('Freight charges amount')).toBeDisabled();
});

it('places service-invoice charges before taxable value and preserves legacy invoices', () => {
 const current={...invoice,invoice_type:'standard' as const,invoice_details:{...invoice.invoice_details,packing:50,courier:100,charges_before_gst:true,cgst:3497.18,sgst:3497.18,grand_total:45851.86}};
 const serviceInvoice={...current,invoice_details:{...current.invoice_details,billing_items:current.invoice_details.billing_items.map(item=>({...item,source_type:'outward' as const,billing_components:item.billing_components.map(component=>({...component,process:'calibration'}))}))}};
 const data=transformInvoiceToInvoiceData(serviceInvoice);
 const keys=buildInvoiceSummaryRows(data,buildInvoicePdfDisplayRows(data.items)).map(row=>row.key);
 expect(keys.indexOf('packing-forwarding')).toBeLessThan(keys.indexOf('taxable-value'));
 expect(keys.indexOf('courier-transport')).toBeLessThan(keys.indexOf('taxable-value'));
 const legacy=transformInvoiceToInvoiceData({...invoice,invoice_details:{...invoice.invoice_details,packing:50,courier:100,grand_total:45824.86}});
 expect(legacy.taxable_amount).toBe(38707.5);expect(legacy.grand_total).toBe(45824.86);
});
