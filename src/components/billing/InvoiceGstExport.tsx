import { useEffect, useState } from 'react';
import { Button, Checkbox, Input, Modal, Select, ListBox, Label } from '@heroui/react';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { useAccountDetailsQuery } from '../../hooks/queries/accountDetails';
import { downloadInvoiceGst } from '../../utils/invoiceGstExport';

const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function InvoiceGstExport(){
 const [open,setOpen]=useState(false),[year,setYear]=useState(new Date().getFullYear()),[months,setMonths]=useState<number[]>([new Date().getMonth()+1]),[firm,setFirm]=useState(''),[busy,setBusy]=useState(false);
 const {data,isLoading,isError}=useAccountDetailsQuery({enabled:open});
 const firms=data?.accountDetails??[];
 useEffect(()=>{if(firms.length===1&&!firm)setFirm(firms[0].id);},[firms,firm]);
 const toggle=(month:number,checked:boolean)=>setMonths(current=>checked?[...new Set([...current,month])]:current.filter(value=>value!==month));
 const download=async()=>{
  setBusy(true);
  try{await downloadInvoiceGst(year,months,firm);toast.success('GST sales Excel downloaded.');setOpen(false);}
  catch(error){toast.error(error instanceof Error?error.message:'Unable to download GST sales Excel.');}
  finally{setBusy(false);}
 };
 const fields=<div className="space-y-5">
  <p className="text-sm text-slate-500">Download the sales register in the provided Excel format. Issued and paid invoices are included; cancelled bills show their original amounts marked CANCEL and are excluded from GST totals. Drafts are excluded.</p>
  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
   <div className="space-y-1"><Label>Billing firm</Label><Select aria-label="Billing firm" placeholder="Select billing firm" selectedKey={firm||null} onSelectionChange={key=>setFirm(String(key||''))} isDisabled={busy||isLoading}>
    <Select.Trigger className="w-full"><Select.Value/><Select.Indicator/></Select.Trigger>
    <Select.Popover><ListBox>{firms.map(item=><ListBox.Item key={item.id} id={item.id} textValue={item.firm_name}>{item.firm_name}<ListBox.ItemIndicator/></ListBox.Item>)}</ListBox></Select.Popover>
   </Select></div>
   <label className="space-y-1 text-sm font-medium text-slate-700">Year<Input aria-label="Year" type="number" min="1900" max="3000" value={String(year)} onChange={event=>setYear(Number(event.target.value))} disabled={busy}/></label>
  </div>
  {isLoading&&<p className="text-sm text-slate-500">Loading billing firms…</p>}
  {isError&&<p role="alert" className="text-sm text-red-600">Unable to load billing firms. Close and reopen to retry.</p>}
  {!isLoading&&!isError&&firms.length===0&&<p role="alert" className="text-sm text-red-600">No billing firms are available.</p>}
  <div className="space-y-3">
   <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">Months · {months.length} selected</span><div className="flex gap-3"><Button size="sm" variant="ghost" onPress={()=>setMonths(MONTHS.map((_,index)=>index+1))} isDisabled={busy}>Select all</Button><Button size="sm" variant="ghost" onPress={()=>setMonths([])} isDisabled={busy}>Clear</Button></div></div>
   <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
    {MONTHS.map((month,index)=><Checkbox key={month} isSelected={months.includes(index+1)} onChange={checked=>toggle(index+1,checked)} isDisabled={busy}><Checkbox.Content><Checkbox.Control><Checkbox.Indicator/></Checkbox.Control><Label>{month}</Label></Checkbox.Content></Checkbox>)}
   </div>
  </div>
 </div>;
 const actions=<><Button variant="outline" onPress={()=>setOpen(false)} isDisabled={busy}>Cancel</Button><Button variant="primary" onPress={download} isDisabled={busy||isLoading||isError||!firm||!months.length||!Number.isInteger(year)||year<1900||year>3000}>{busy?'Preparing Excel…':'Download Excel'}</Button></>;
 return <>
  <Button variant="outline" onPress={()=>setOpen(true)} className="flex items-center gap-2"><ArrowDownTrayIcon className="h-4 w-4"/>Download Excel</Button>
  <Modal.Root isOpen={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><Modal.Backdrop><Modal.Container size="lg"><Modal.Dialog><Modal.CloseTrigger isDisabled={busy}/><Modal.Header><Modal.Heading>GST Sales Register</Modal.Heading></Modal.Header><Modal.Body>{fields}</Modal.Body><Modal.Footer>{actions}</Modal.Footer></Modal.Dialog></Modal.Container></Modal.Backdrop></Modal.Root>
 </>;
}
