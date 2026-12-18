import type { Invoice } from '../../types/types';
export const equipment = [
 {name:'Digital Coating thickness Gauge',spec:'(0 - 1500) µm',make:'Metrix FN xL',serial:'-',price:10800,discount:0},
 {name:'Digital Micrometer',spec:'200 - 225 mm',make:'INSIZE',serial:'3109-225A',price:14950,discount:15},
 {name:'Surface Roughness Chart',spec:'Ra Range: 0.8–50 µm Rz Range: 2.5–250 µm',make:'RUBERT',serial:'-',price:9500,discount:20},
 {name:'Surface Roughness Comparator',spec:'Ra (µm) : 0.05 - 12.5',make:'RUBERT',serial:'-',price:9500,discount:20},
];
export const invoice = {
 invoice_type:'quotation',quotation_number:'26-27/0009',quotation_date:'2026-11-20',invoice_number:'26-27/0047',billing_date:'2026-11-20',
 client_details:{name:'Test Customer',address:{}},
 invoice_details:{discount_mode:'line',sub_total:38707.5,total_discount:6042.5,packing:0,courier:0,cgst:3483.68,sgst:3483.68,grand_total:45674.86,
 billing_items:equipment.map((item,index)=>({source_type:'quotation',gauge_id:null,inward_id:null,master_gauge_id:`master-${index}`,master_gauge_name:item.name,gauge_name:item.name,
 serial_number:item.serial,identification_number:item.serial,make:item.make,range_size:item.spec,quotation_label:item.spec,basic_size:item.spec,unit:'mm',
 specifications:{description:item.spec,make:item.make,range_size:item.spec,basic_size:item.spec,unit:'mm'},instrument_quantity:1,
 billing_components:[{process:'quotation',line_type:'custom',hsn_sac:'90173010',quantity:1,rate:item.price,amount:item.price,
 discount_type:item.discount?'percentage':'none',discount_value:item.discount,discount_amount:item.price*item.discount/100,net_amount:item.price*(1-item.discount/100)}],total:item.price*(1-item.discount/100)}))}
} as unknown as Invoice;
