import { invoice, equipment } from './fixtures/quotationInvoice';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import InvoiceItemsBillingTable from '../components/billing/InvoiceItemsBillingTable';
import { InvoiceTemplate } from '../components/billing/InvoiceTemplate';
import { transformInvoiceToInvoiceData, transformInvoiceItemsToInvoiceData } from '../components/billing/invoiceUtils';
import { buildInvoicePdfDisplayRows } from '../utils/invoicePdfRows';
import { buildInvoiceSummaryRows } from '../utils/invoiceSummaryRows';
import { quotationInvoiceSpecification } from '../utils/quotationInvoice';
import { getInvoicePdfTableColumns } from '../utils/invoicePdfColumns';
vi.mock('../hooks/useGaugeMastersWithQuery',()=>({useGaugeMastersWithQuery:()=>({gaugeMasterList:[],loading:false,error:null})}));
beforeEach(()=>{
 Object.defineProperty(Element.prototype,'getAnimations',{configurable:true,value:()=>[]});
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:()=>{}});
 vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
});
it('shows net discounted product amounts while preserving gross unit prices, HSN and exact summary totals',()=>{
 const data=transformInvoiceToInvoiceData(invoice);
 const rows=buildInvoicePdfDisplayRows(data.items,{quotationMode:true});
 const byName=new Map(rows.map(row=>[row.gauge_name,row]));
 expect(byName.get('Digital Micrometer')).toMatchObject({amount:12707.5,unit_price:14950,discount_percentage:15,discount_amount:2242.5,hsn:'90173010'});
 expect(byName.get('Surface Roughness Chart')).toMatchObject({amount:7600,unit_price:9500,discount_percentage:20});
 expect(rows.reduce((sum,row)=>sum+row.amount,0)).toBe(38707.5);
 const summary=buildInvoiceSummaryRows(data,rows);
 expect(summary.find(row=>row.key==='quotation-subtotal')?.value).toBe(44750);
 expect(summary.find(row=>row.key==='quotation-discount')?.value).toBe(-6042.5);
 expect(summary.find(row=>row.key==='quotation-taxable')?.value).toBe(38707.5);
 expect(data.grand_total).toBe(45674.86);
 expect(data.rounded_off_total).toBe(45675);
 const columns=getInvoicePdfTableColumns(data.pdf_columns,data.items,{quotationMode:true});
 expect(columns.map(column=>column.label)).toContain('Unit Price');
 expect(columns.some(column=>column.key==='calibration_charge'||column.key==='repair_new')).toBe(false);
 const html=renderToStaticMarkup(<InvoiceTemplate data={data}/>);
 expect(html).toContain('12707.50');expect(html).toContain('7600.00');expect(html).toContain('15.00%');expect(html).toContain('90173010');
 expect(html).not.toContain('>Calibration<');expect(html).not.toContain('>Repair<');
});
it('uses one captured specification without duplicated description/basic-size metadata or an invented mm unit',()=>{
 const text=quotationInvoiceSpecification(invoice.invoice_details.billing_items[2] as unknown as Record<string,unknown>);
 expect(text).toBe(equipment[2].spec);expect(text).not.toContain('mm');
});
it('keeps separate quotation rows with identical product names/specifications but different prices and discounts',()=>{
 const original=invoice.invoice_details.billing_items[0];
 const data=transformInvoiceToInvoiceData({...invoice,invoice_details:{...invoice.invoice_details,billing_items:[original,{...original,billing_components:[{...original.billing_components[0],rate:100,amount:100,discount_type:'flat',discount_value:25,discount_amount:25,net_amount:75}]}]}});
 expect(buildInvoicePdfDisplayRows(data.items,{quotationMode:true})).toHaveLength(2);
});
it('renders product price in its own cell and the specification once, without empty service columns or repeated HSN discount labels',()=>{
 const onRateChange=vi.fn();
 const props={rows:[{gaugeIndex:0,itemData:{gaugeItem:{id:'quote-row',source_type:'quotation' as const,master_gauge_name:'Surface Roughness Chart',serial_number:'R-1',make:'RUBERT',range_size:equipment[2].spec,specifications:{description:equipment[2].spec},unit:'mm'},hsnEntries:[]},amount:7600,quantity:1,otherEntries:[{id:'component',hsnCode:'90173010',hsnName:'Custom HSN',rate:'9500',quantity:1,discountType:'percentage' as const,discountValue:'20'}]}],
 totalRows:1,page:1,rowsPerPage:25,totalPages:1,onAddItem:vi.fn(),onPageChange:vi.fn(),onRowsPerPageChange:vi.fn(),onHsnSelectionChange:vi.fn(),onRemoveItem:vi.fn(),onRateChange,onQuantityChange:vi.fn(),onDiscountChange:vi.fn(),onGaugeFieldChange:vi.fn(),onManualSpecificationFieldChange:vi.fn(),onManualGaugeSelect:vi.fn()};
 render(<InvoiceItemsBillingTable {...props}/>);
 expect(screen.getByRole('columnheader',{name:'UNIT PRICE'})).toBeInTheDocument();
 expect(screen.queryByRole('columnheader',{name:'CALIBRATION'})).not.toBeInTheDocument();
 expect(screen.queryByRole('columnheader',{name:'REPAIR'})).not.toBeInTheDocument();
 expect(screen.getAllByText(equipment[2].spec)).toHaveLength(1);
 const price=screen.getByLabelText('Unit price');expect(price).toHaveValue(9500);
 fireEvent.change(price,{target:{value:'9600'}});expect(onRateChange).toHaveBeenCalledWith(0,'component','9600');
 const cells=screen.getAllByRole('gridcell');
 const hsn=cells.find(cell=>cell.textContent?.includes('90173010'));
 expect(hsn).toBeDefined();expect(within(hsn!).queryByLabelText('Unit price')).not.toBeInTheDocument();
 expect(screen.getByText('R-1')).toBeInTheDocument();expect(screen.getByText('RUBERT')).toBeInTheDocument();
});

it('preserves quantities, flat and full discounts and separate product rows in draft previews',()=>{
 const product={id:'same-product',source_type:'quotation',master_gauge_name:'Product',range_size:'Free text 10 µm',serial_number:'S-1',make:'Maker',instrument_quantity:2,inward_id:'',gauge_inward_id:'',gauge_id:'',inward_gauge_lab_id:'',identification_number:'',manf_serial_number:'',inward_date:'',process:'quotation',status:'draft'};
 const drafts: Parameters<typeof transformInvoiceItemsToInvoiceData>[0]=[
 {gaugeItem:product,hsnEntries:[{id:'one',hsnCode:'90173010',hsnName:'Product',rate:'100',quantity:2,discountType:'flat',discountValue:'25'}]},
 {gaugeItem:product,hsnEntries:[{id:'two',hsnCode:'90173010',hsnName:'Product',rate:'100',quantity:2,discountType:'percentage',discountValue:'100'}]},
 ];
 const data=transformInvoiceItemsToInvoiceData(drafts,invoice);
 const rows=buildInvoicePdfDisplayRows(data.items,{quotationMode:true});
 expect(rows).toHaveLength(2);
 expect(rows[0]).toMatchObject({amount:175,qty:2,unit_price:100,discount_amount:25,identification_number:'S-1',dc_no:'Maker',specification:'Free text 10 µm'});
 expect(rows[1]).toMatchObject({amount:0,qty:2,discount_percentage:100,discount_amount:200});
});
