import { invoice } from './quotationInvoice';
import type { Invoice } from '../../types/types';
export const customInvoice: Invoice = {...invoice,invoice_type:'standard',invoice_details:{...invoice.invoice_details,
 sub_total:475,total_discount:0,cgst:42.75,sgst:42.75,grand_total:560.5,
 pdf_columns:{sr_no:true,gauge_name:true,identification_number:false,dc_no:false,specification:false,hsn:false,calibration_charge:false,repair_new:false,qty:true,rate:true,discount:false,amount:true},
 pdf_columns_user_configured:true,
 billing_items:[['Spare Gear','',3,125],['Seal','M8 rubber',2,50]].map(([name,spec,qty,price])=>({
 ...invoice.invoice_details.billing_items[0],source_type:'manual',item_kind:'custom',master_gauge_id:null,gauge_name:null,range_size:null,quotation_label:null,serial_number:null,make:null,
 master_gauge_name:String(name),specifications:spec?{value:spec}:{},instrument_quantity:Number(qty),
 billing_components:[{process:'custom',line_type:'custom',quantity:Number(qty),rate:Number(price),amount:Number(qty)*Number(price),net_amount:Number(qty)*Number(price),discount_type:'none',discount_amount:0}],total:Number(qty)*Number(price),
 }))}};
