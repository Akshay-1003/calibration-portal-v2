// @vitest-environment node
import { it, expect, vi } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { inflateSync } from 'node:zlib';
import { QuotationPDFDocument } from '../components/billing/QuotationPDFDocument';
import type { Quotation } from '../store/quotationStore';

it('prints the selected company details in the top-left PDF header without an image request', async () => {
  vi.stubGlobal('fetch', async (input: string) => {
    if (!input.startsWith('data:application/octet-stream;base64,')) throw new Error('Unexpected PDF network request');
    return new Response(Uint8Array.from(Buffer.from(input.split(',')[1], 'base64')).buffer);
  });
  const data: Quotation = {
    id: 'test', quotation_number: '26-27/0010', quotation_date: '2026-12-07', quotation_type: 'regular',
    billing_firm_name: 'Trading Services', billing_firm_address: 'Office Address',
    billing_firm_contact: '1234567890', billing_firm_email: 'office@example.com', billing_firm_gst: 'TESTGST',
    customer_name: 'Customer', items: [], subtotal: 0, total_discount: 0, grand_total: 0,
    created_at: '', updated_at: '',
  };
  const buffer = await renderToBuffer(<QuotationPDFDocument data={data} />);
  const pdf = buffer.toString('latin1');
  const streams = [...pdf.matchAll(/stream\r?\n([\s\S]*?)\nendstream/g)].flatMap((match) => {
    try { return [inflateSync(Buffer.from(match[1], 'latin1')).toString()]; } catch { return []; }
  });
  const text = streams.map((stream) => [...stream.matchAll(/<([0-9a-f]+)>/gi)]
    .map((match) => Buffer.from(match[1], 'hex').toString()).join('')).join('');
  const beforeTitle = text.slice(0, text.indexOf('QUOTATION'));
  for (const value of ['Trading Services', 'Office Address', '1234567890', 'office@example.com', 'TESTGST']) {
    expect(beforeTitle).toContain(value);
  }
}, 30000);
