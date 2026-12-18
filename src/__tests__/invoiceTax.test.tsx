import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { InvoiceTaxInput } from '../components/billing/InvoiceTaxInput';
import { calculateInvoiceTotalsFromPercentage, calculateInvoiceTotalsFromAmount } from '../utils/invoiceCalculations';
import { transformInvoiceToInvoiceData } from '../components/billing/invoiceUtils';
import { InvoiceTemplate } from '../components/billing/InvoiceTemplate';
import { renderToStaticMarkup } from 'react-dom/server';
import { customInvoice } from './fixtures/customInvoice';

it('uses typed GST rates and exact currency overrides in both discount modes',()=>{
 const input={subtotal:1000,packing:0,courier:0,cgstRate:2.5,sgstRate:6};
 for(const totals of [calculateInvoiceTotalsFromPercentage({...input,discountPercent:0}),calculateInvoiceTotalsFromAmount({...input,discountAmount:0})]){
  expect(totals.cgstAmount).toBe(25);expect(totals.sgstAmount).toBe(60);expect(totals.finalAmount).toBe(1085);
 }
 const manual=calculateInvoiceTotalsFromPercentage({...input,discountPercent:0,cgstAmount:33.33,sgstAmount:0});
 expect(manual.cgstAmount).toBe(33.33);expect(manual.sgstAmount).toBe(0);expect(manual.finalAmount).toBe(1033.33);
 const exempt=calculateInvoiceTotalsFromPercentage({...input,discountPercent:0,cgstRate:0,sgstRate:0});
 expect(exempt.finalAmount).toBe(1000);
});
it('preserves a saved no-GST invoice and hides tax rows in the preview',()=>{
 for(const discount_mode of ['line','invoice'] as const){
  const data=transformInvoiceToInvoiceData({...customInvoice,invoice_details:{...customInvoice.invoice_details,discount_mode,cgst_enabled:false,sgst_enabled:false,cgst:0,sgst:0,grand_total:475}});
  expect(data.cgst_amount).toBe(0);expect(data.sgst_amount).toBe(0);expect(data.grand_total).toBe(475);
  const html=renderToStaticMarkup(<InvoiceTemplate data={data}/>);
  expect(html).not.toContain('CGST (');expect(html).not.toContain('SGST (');
 }
});
it('preserves exact manually entered amounts in a saved invoice',()=>{
 const data=transformInvoiceToInvoiceData({...customInvoice,invoice_details:{...customInvoice.invoice_details,cgst:12.34,sgst:56.78,cgst_amount_override:12.34,sgst_amount_override:56.78,grand_total:544.12}});
 expect(data.cgst_amount).toBe(12.34);expect(data.sgst_amount).toBe(56.78);expect(data.grand_total).toBe(544.12);
});
it('edits GST and removes it completely with the checkbox',()=>{
 function Form(){
  const [enabled,setEnabled]=useState(true),[rate,setRate]=useState(9),[amount,setAmount]=useState(90);
  return <InvoiceTaxInput label="CGST" enabled={enabled} rate={rate} amount={amount} onEnabledChange={setEnabled} onRateChange={setRate} onAmountChange={setAmount}/>;
 }
 const view=render(<Form/>);
 fireEvent.change(screen.getByLabelText('CGST rate'),{target:{value:'2.5'}});expect(screen.getByLabelText('CGST rate')).toHaveValue(2.5);
 fireEvent.change(screen.getByLabelText('CGST amount'),{target:{value:'35.67'}});expect(screen.getByLabelText('CGST amount')).toHaveValue(35.67);
 fireEvent.click(screen.getByRole('checkbox',{name:'CGST'}));
 expect(screen.getByLabelText('CGST rate')).toBeDisabled();expect(screen.getByLabelText('CGST amount')).toBeDisabled();expect(screen.getByLabelText('CGST amount')).toHaveValue(0);
 view.unmount();
 render(<InvoiceTaxInput label="SGST" enabled rate={9} amount={90} disabled onEnabledChange={()=>{}} onRateChange={()=>{}} onAmountChange={()=>{}}/>);
 expect(screen.getByRole('checkbox',{name:'SGST'})).toBeDisabled();
});
