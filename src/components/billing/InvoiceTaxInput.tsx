import { Checkbox, Input, Label } from '@heroui/react';
interface Props {
 label: string; enabled: boolean; rate: number; amount: number; disabled?: boolean;
 onEnabledChange:(value:boolean)=>void; onRateChange:(value:number)=>void; onAmountChange:(value:number)=>void;
}
export function InvoiceTaxInput({label,enabled,rate,amount,disabled=false,onEnabledChange,onRateChange,onAmountChange}:Props){
 return <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
  <Checkbox isSelected={enabled} isDisabled={disabled} onChange={onEnabledChange}><Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control><Label>{label}</Label></Checkbox.Content></Checkbox>
  <div className="grid grid-cols-2 gap-3">
   <label className="space-y-1 text-xs font-medium text-slate-600">Rate (%)<Input aria-label={label+' rate'} type="number" min="0" max="100" step="0.01" value={String(enabled?rate:0)} onChange={event=>onRateChange(Math.min(100,Math.max(0,Number(event.target.value)||0)))} disabled={disabled||!enabled} className="w-full"/></label>
   <label className="space-y-1 text-xs font-medium text-slate-600">Amount (₹)<Input aria-label={label+' amount'} type="number" min="0" step="0.01" value={String(enabled?amount:0)} onChange={event=>onAmountChange(Math.max(0,Number(event.target.value)||0))} disabled={disabled||!enabled} className="w-full"/></label>
  </div>
 </div>;
}
