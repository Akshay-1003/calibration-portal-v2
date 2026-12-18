import { axiosClient } from '../core/api/axiosClient';

export function gstExportSelection(year: number, months: number[], firmId: string) {
  if (!Number.isInteger(year) || year < 1900 || year > 3000 || !firmId || !months.length || months.some(month=>!Number.isInteger(month)||month<1||month>12)) throw new Error('Select a billing firm, year and at least one month.');
  const selected = [...new Set(months)].sort((a,b)=>a-b);
  const query = new URLSearchParams({year:String(year),billing_firm_id:firmId});
  selected.forEach(month=>query.append('months',String(month)));
  return { url:`/invoices/gst-export?${query}`, filename:`GST-Sales-${year}-${selected.map(month=>String(month).padStart(2,'0')).join('_')}.xlsx` };
}

export async function downloadInvoiceGst(year:number,months:number[],firmId:string) {
  const {url,filename}=gstExportSelection(year,months,firmId);
  let blob:Blob;
  try {
    const response=await axiosClient.getInstance().get<Blob>(url,{responseType:'blob',timeout:120000});
    blob=response.data;
  } catch(error) {
    const response=(error as {response?:{data?:unknown}}).response;
    if(response?.data instanceof Blob){
      let detail='';
      try{const body=JSON.parse(await response.data.text());detail=typeof body.detail==='string'?body.detail:'';}catch{/* Preserve the original error for non-JSON failures. */}
      if(detail)throw new Error(detail);
    }
    throw error;
  }
  if(!blob.size)throw new Error('The exported workbook is empty. Please try again.');
  const objectUrl=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=objectUrl;link.download=filename;
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
}
