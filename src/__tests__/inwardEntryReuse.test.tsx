import React, { createRef } from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InwardGaugeForm, type InwardGaugeFormRef } from '../components/form/InwardGaugeForm';
import { inwardEntryDefaults, nextInwardEntry, gaugeConditionOptions, gaugeMasterEntryDefaults } from '../utils/inwardEntryDefaults';
import type { GaugeRegistrationFormData } from '../lib/validations';
import type { GaugeMaster, CertificateType } from '../store/useStore';

vi.mock('@heroui/react', () => {
  const Wrap = ({ children }: React.PropsWithChildren) => <div>{children}</div>;
  const Combo = ({ inputValue, onInputChange, onSelectionChange, 'aria-label': label }: any) =>
    label === 'Gauge Condition' ? <div><input role="combobox" aria-label={label} value={inputValue} onChange={e => onInputChange(e.target.value)} />
      {gaugeConditionOptions.map(option => <button type="button" key={option} onClick={() => { onInputChange(option); onSelectionChange(option); }}>{option}</button>)}</div>
      : <button type="button" aria-label="Choose gauge master" onClick={() => onSelectionChange('gauge')}>Gauge Name</button>;
  const combo = Object.assign(Combo, { Trigger: Wrap, Filter: Wrap, Indicator: Wrap, Popover: Wrap, InputGroup: Wrap });
  const select = Object.assign(Wrap, { Trigger: Wrap, Value: Wrap, Indicator: Wrap, Popover: Wrap });
  const list = Object.assign(Wrap, { Item: Wrap, ItemIndicator: Wrap, Section: Wrap, Header: Wrap });
  const accordion = Object.assign(Wrap, { Item: Wrap, Heading: Wrap, Trigger: Wrap, Indicator: Wrap, Panel: Wrap, Body: Wrap });
  return {
    Input: React.forwardRef<HTMLInputElement, any>(({ errorMessage, isInvalid, ...props }, ref) => <input {...props} ref={ref} />),
    Button: ({ onPress, isDisabled, isLoading, color, variant, size, children, ...props }: any) =>
      <button {...props} disabled={isDisabled || isLoading} onClick={onPress}>{children}</button>,
    Select: select, SelectItem: Wrap, ListBox: list, ListboxSection: Wrap,
    Autocomplete: combo, ComboBox: combo, AutocompleteItem: Wrap, Accordion: accordion, AccordionItem: Wrap,
  };
});

vi.mock('../components/specifications/GaugeSpecificationRenderer', () => ({ GaugeSpecificationRenderer: () => <div>Specifications</div> }));
vi.mock('../services/api', () => ({ apiClient: { get: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
const values: GaugeRegistrationFormData = {
  ...inwardEntryDefaults, master_gauge_id: 'gauge', gauge_class: 'no_type', certificate_type_id: 'type',
  identification_number: 'ID-1', manf_serial_number: 'SERIAL-1', gauge_condition: 'Good',
  calibration_frequency: '12', unit: 'inch', make: 'Test Make',
  specifications: { range: { min: 18, max: 35 }, least_count: 0.01 },
};
const master = { id: 'gauge', name: 'Bore Gauge', certificate_type_id: 'type', unit: 'inch', gauge_class: 'dial' } as GaugeMaster;
function mount(onSubmit: (data: GaugeRegistrationFormData) => Promise<void>, key = 'inward-one') {
  const ref = createRef<InwardGaugeFormRef>();
  const props = { onSubmit, gaugeMasterList: [master], certificateTypes: [{ id: 'type', name: 'Fixed Range Gauge' } as CertificateType] };
  const view = render(<InwardGaugeForm key={key} ref={ref} {...props} />);
  act(() => Object.entries(values).forEach(([key, value]) => ref.current!.setValue(key as keyof GaugeRegistrationFormData, value)));
  return { ref, view, props };
}
describe('automatic Add & Next', () => {
  it('retains common values after success and clears gauge identity and configuration', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const { ref } = mount(submit);
    fireEvent.click(screen.getByRole('button', { name: 'Add & Next' }));
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(ref.current!.getValues().identification_number).toBe(''));
    expect(ref.current!.getValues()).toMatchObject({ calibration_frequency: '12', unit: 'mm',
      calibration_done_under: 'nabl', process: 'calibration', certificate_type_id: '', gauge_class: '',
      master_gauge_id: '', make: '', manf_serial_number: '', gauge_condition: '', specifications: {} });
    expect(screen.queryByText('Reset defaults')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add similar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
  it('preserves custom condition and all form data on API failure', async () => {
    const submit = vi.fn().mockRejectedValue(new Error('Scope validation failed'));
    const { ref } = mount(submit);
    fireEvent.change(screen.getByRole('combobox', { name: 'Gauge Condition' }), { target: { value: 'Loose protective cover' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add & Next' }));
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add & Next' })).not.toBeDisabled());
    expect(ref.current!.getValues()).toMatchObject({ ...values, gauge_condition: 'Loose protective cover' });
  });
  it('blocks concurrent submissions', async () => {
    let finish!: () => void;
    const submit = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    mount(submit);
    const button = screen.getByRole('button', { name: 'Add & Next' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    fireEvent.click(button);
    expect(submit).toHaveBeenCalledTimes(1);
    await act(async () => finish());
  });
  it('accepts a predefined condition and clears it after success', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const { ref } = mount(submit);
    fireEvent.click(screen.getByRole('button', { name: 'Visually OK' }));
    expect(ref.current!.getValues().gauge_condition).toBe('Visually OK');
    fireEvent.click(screen.getByRole('button', { name: 'Add & Next' }));
    await waitFor(() => expect(ref.current!.getValues().gauge_condition).toBe(''));
  });
  it('does not carry values into a different inward transaction', async () => {
    const { ref, view, props } = mount(vi.fn().mockResolvedValue(undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Add & Next' }));
    await waitFor(() => expect(ref.current!.getValues().identification_number).toBe(''));
    view.rerender(<InwardGaugeForm key="inward-two" ref={ref} {...props} />);
    expect(ref.current!.getValues()).toMatchObject(inwardEntryDefaults);
  });
  it('uses master defaults and invalidates old specifications on master selection', async () => {
    const { ref } = mount(vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'Choose gauge master' }));
    await waitFor(() => expect(ref.current!.getValues()).toMatchObject({ gauge_class: 'dial', unit: 'inch', certificate_type_id: 'type', specifications: {} }));
    expect(gaugeMasterEntryDefaults({ supported_units: ['inch'] }).unit).toBe('inch');
    expect(nextInwardEntry(values).calibration_frequency).toBe('12');
  });
  it('requires recalculation before saving limit-method inputs', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const { ref } = mount(submit);
    act(() => ref.current!.setValue('specifications', { inputs: { method: 'grade', inputs: { diameter: 25, grade: 'H7' } } }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Add & Next' })));
    expect(submit).not.toHaveBeenCalled();
  });
});
