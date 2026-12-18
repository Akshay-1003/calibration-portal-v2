// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { writeFile } from 'node:fs/promises';
import { customInvoice } from './fixtures/customInvoice';
import { invoice } from './fixtures/quotationInvoice';
import { transformInvoiceToInvoiceData } from '../components/billing/invoiceUtils';
import { InvoicePDFDocument } from '../components/billing/InvoicePDFDocument';
it('renders the converted quotation invoice as a real PDF',async()=>{
 // The shared test setup stubs fetch. Allow Yoga's bundled WASM data URL only.
 vi.stubGlobal('fetch', async (input: string) => {
  if (!input.startsWith('data:application/octet-stream;base64,')) throw new Error('Unexpected PDF network request');
  return new Response(Uint8Array.from(Buffer.from(input.split(',')[1], 'base64')).buffer);
 });
 const data=transformInvoiceToInvoiceData(invoice);
 const buffer=await renderToBuffer(<InvoicePDFDocument data={data}/>);
 expect(buffer.subarray(0,4).toString()).toBe('%PDF');
 expect(buffer.length).toBeGreaterThan(1000);
 await writeFile(`/tmp/quotation-invoice-${process.cwd().includes('frontend-v2')?'v2':'v1'}.pdf`,buffer);
},30000);

it('renders a minimal custom-item invoice PDF',async()=>{
 vi.stubGlobal('fetch', async (input: string) => {
  if (!input.startsWith('data:application/octet-stream;base64,')) throw new Error('Unexpected PDF network request');
  return new Response(Uint8Array.from(Buffer.from(input.split(',')[1], 'base64')).buffer);
 });
 const buffer=await renderToBuffer(<InvoicePDFDocument data={transformInvoiceToInvoiceData(customInvoice)}/>);
 expect(buffer.subarray(0,4).toString()).toBe('%PDF');
 await writeFile(`/tmp/custom-invoice-${process.cwd().includes('frontend-v2')?'v2':'v1'}.pdf`,buffer);
},30000);

for (const [label,cgst,sgst] of [['no-gst',0,0],['manual-gst',12.34,56.78]] as const) {
 it(`renders ${label} with persisted amounts in the PDF`,async()=>{
  vi.stubGlobal('fetch', async (input: string) => {
   if (!input.startsWith('data:application/octet-stream;base64,')) throw new Error('Unexpected PDF network request');
   return new Response(Uint8Array.from(Buffer.from(input.split(',')[1], 'base64')).buffer);
  });
  const data=transformInvoiceToInvoiceData({...customInvoice,invoice_details:{...customInvoice.invoice_details,cgst,sgst,grand_total:475+cgst+sgst}});
  expect(data.cgst_amount).toBe(cgst);expect(data.sgst_amount).toBe(sgst);
  const buffer=await renderToBuffer(<InvoicePDFDocument data={data}/>);
  expect(buffer.subarray(0,4).toString()).toBe('%PDF');
  await writeFile(`/tmp/${label}-${process.cwd().includes('frontend-v2')?'v2':'v1'}.pdf`,buffer);
 },30000);
}
