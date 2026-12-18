import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import InvoiceItemsBillingTable from '../components/billing/InvoiceItemsBillingTable';
import { InvoiceTemplate } from '../components/billing/InvoiceTemplate';
import { transformInvoiceToInvoiceData } from '../components/billing/invoiceUtils';
import { buildInvoicePdfDisplayRows } from '../utils/invoicePdfRows';
import { buildInvoiceSummaryRows } from '../utils/invoiceSummaryRows';
import { getInvoicePdfTableColumns, normalizeInvoicePdfColumns } from '../utils/invoicePdfColumns';
import { invoicePdfColumnsSchema } from '../lib/validations/invoiceSchemas';
import { customInvoice } from './fixtures/customInvoice';
vi.mock('../hooks/useGaugeMastersWithQuery',()=>({useGaugeMastersWithQuery:()=>({gaugeMasterList:[],loading:false,error:null})}));
beforeEach(()=>{
 Object.defineProperty(Element.prototype,'getAnimations',{configurable:true,value:()=>[]});
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:()=>{}});
 vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
});
it('persists optional column choices through schema parsing and repeated normalization',()=>{
 const parsed=invoicePdfColumnsSchema.parse(customInvoice.invoice_details.pdf_columns);
 for(const columns of [parsed,normalizeInvoicePdfColumns(parsed)]){
  const result=getInvoicePdfTableColumns(columns);
  expect(result.map(column=>column.key)).toEqual(['sr_no','gauge_name','qty','rate','amount']);
  expect(result.reduce((sum,column)=>sum+Number.parseFloat(column.width),0)).toBeCloseTo(100,1);
 }
 const quotation=normalizeInvoicePdfColumns({...parsed,dc_no:false,rate:false,discount:false},[],{quotationMode:true});
 expect(quotation.dc_no).toBe(false);expect(quotation.rate).toBe(false);expect(quotation.discount).toBe(false);
 expect(normalizeInvoicePdfColumns({repair_new:true},[{repair_new:0}]).repair_new).toBe(true);
 expect(normalizeInvoicePdfColumns({repair_new:false},[{repair_new:100}]).repair_new).toBe(false);
});
it('prints named spare parts without invented gauge metadata, HSN or service charges',()=>{
 const data=transformInvoiceToInvoiceData(customInvoice);
 const rows=buildInvoicePdfDisplayRows(data.items);
 expect(rows).toHaveLength(2);
 expect(rows.find(row=>row.gauge_name==='Spare Gear')).toMatchObject({gauge_name:'Spare Gear',qty:3,unit_price:125,amount:375,hsn:'-',calibration_charge:0,repair_new:0});
 expect(rows.find(row=>row.gauge_name==='Seal')).toMatchObject({gauge_name:'Seal',specification:'M8 rubber',qty:2,amount:100});
 expect(data.taxable_amount).toBe(475);expect(data.grand_total).toBe(560.5);
 const summary=buildInvoiceSummaryRows(data,rows);
 expect(summary.find(row=>row.key==='quotation-subtotal')?.value).toBe(475);
 const html=renderToStaticMarkup(<InvoiceTemplate data={data}/>);
 expect(html).toContain('Spare Gear');expect(html).toContain('375.00');expect(html).toContain('125.00');
 expect(html).not.toContain('>Identification<');expect(html).not.toContain('>Calibration<');expect(html).not.toContain('>HSN<');
});
it('allows custom item names, optional specifications, rate and HSN without a master selection',()=>{
 const change=vi.fn(),hsn=vi.fn(),rate=vi.fn(),add=vi.fn();
 const entry={id:'part-rate',hsnCode:'',hsnName:'Item',rate:'125',quantity:3,lineType:'custom' as const};
 render(<InvoiceItemsBillingTable rows={[{gaugeIndex:0,itemData:{isManual:true,gaugeItem:{id:'part',item_kind:'custom',source_type:'manual',master_gauge_name:'Spare Gear'},hsnEntries:[entry]},amount:375,quantity:3,otherEntries:[entry]}]}
 totalRows={1} page={1} rowsPerPage={50} totalPages={1} onPageChange={vi.fn()} onRowsPerPageChange={vi.fn()} onAddItem={vi.fn()} onAddCustomItem={add}
 onHsnSelectionChange={hsn} onRemoveItem={vi.fn()} onRateChange={rate} onQuantityChange={vi.fn()} onDiscountChange={vi.fn()} onGaugeFieldChange={change} onManualGaugeSelect={vi.fn()}/>);
 fireEvent.change(screen.getByLabelText('Item name'),{target:{value:'New Gear'}});
 expect(change).toHaveBeenCalledWith(0,'master_gauge_name','New Gear');
 fireEvent.change(screen.getByLabelText('Item specification'),{target:{value:'Steel 10'}});
 expect(change).toHaveBeenCalledWith(0,'specification','Steel 10');
 fireEvent.change(screen.getByLabelText('Item HSN / SAC'),{target:{value:'8483'}});expect(hsn).toHaveBeenCalledWith(0,['8483']);
 fireEvent.change(screen.getByLabelText('Unit price'),{target:{value:'150'}});expect(rate).toHaveBeenCalledWith(0,'part-rate','150');
 expect(screen.queryByRole('columnheader',{name:'IDENTIFICATION'})).not.toBeInTheDocument();
 expect(screen.queryByRole('columnheader',{name:'CALIBRATION'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Add Custom Item'}));expect(add).toHaveBeenCalledOnce();
});
