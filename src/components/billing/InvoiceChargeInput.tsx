import { useState } from 'react';
import { Checkbox, Input, Label } from '@heroui/react';

interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function InvoiceChargeInput({ label, value, onChange, disabled = false }: Props) {
  const [selected, setSelected] = useState(false);
  const enabled = selected || value > 0;
  const toggle = (checked: boolean) => {
    setSelected(checked);
    if (!checked) onChange(0);
  };
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <Checkbox isSelected={enabled} isDisabled={disabled} onChange={toggle}>
        <Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control><Label>{label}</Label></Checkbox.Content>
      </Checkbox>
      <Input aria-label={label + ' amount'} type="number" min="0" step="0.01"
        value={String(value)} onChange={event => onChange(Math.max(0, Number(event.target.value) || 0))}
        disabled={disabled || !enabled} className="w-full" />
    </div>
  );
}
