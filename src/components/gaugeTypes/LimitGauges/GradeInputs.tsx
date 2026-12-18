import React from "react";
import { useFormContext } from "react-hook-form";
import { Input } from "../../ui/input";
import { Button } from "../../ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../../ui/select";
import type { UseFormSetValue } from "react-hook-form";
import type { Specifications } from "../../../types";
import { useISO286Options, isGradeAvailable } from "../../../services/iso286";

interface GradeInputsProps {
    watchedInputs?: NonNullable<Specifications["inputs"]>["inputs"];
    setValue: UseFormSetValue<any>;
    onUserInteraction?: () => void;
    onManualCalculate: () => Promise<void>;
    loading?: boolean;
    error?: string | null;
}
const GradeInputs: React.FC<GradeInputsProps> = ({ watchedInputs, setValue, onUserInteraction, onManualCalculate, loading, error }) => {
    const { watch } = useFormContext();
    const unit = String(watch('unit') || 'mm');
    const options = useISO286Options();
    const diameterId = React.useId();
    const gradeId = React.useId();
    const grade = watchedInputs?.grade ?? '';
    const diameter = Number(watchedInputs?.diameter);
    const millimetres = unit.trim().toLowerCase() === 'mm';
    const classes = [...(options.data?.classes.hole ?? []), ...(options.data?.classes.shaft ?? [])];
    const missing = [...(options.data?.library_audit?.not_covered.hole ?? []), ...(options.data?.library_audit?.not_covered.shaft ?? [])].filter(value => /^[Hh][1-3]$/.test(value));
    const values = Array.from(new Set([...classes, ...missing, ...(grade ? [grade] : [])])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, caseFirst: 'upper' }));
    const valid = millimetres && isGradeAvailable(options.data, grade, diameter);
    return <div className="mt-3 space-y-2">
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
            <div><label htmlFor={diameterId} className="mb-1 block text-sm font-medium text-gray-700">Nominal Diameter</label>
                <Input id={diameterId} type="number" step="any" value={watchedInputs?.diameter ?? ''} placeholder="Enter nominal diameter in mm"
                    onChange={event => { onUserInteraction?.(); setValue('specifications.inputs.inputs.diameter', event.target.value === '' ? undefined : Number(event.target.value), { shouldDirty: true }); }} />
            </div>
            <div><label htmlFor={gradeId} className="mb-1 block text-sm font-medium text-gray-700">Grade</label>
                <Select value={grade} onValueChange={(value: string | null) => { onUserInteraction?.(); setValue('specifications.inputs.inputs.grade', value ?? '', { shouldDirty: true }); }}>
                    <SelectTrigger id={gradeId} aria-label="Grade" className="w-full"><SelectValue placeholder="Select grade" /></SelectTrigger>
                    <SelectContent>{values.map(value => <SelectItem key={value} value={value} disabled={!classes.includes(value)}>{value}{!classes.includes(value) ? ' — reference unavailable' : ''}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            <div><Button type="button" disabled={!valid || loading} onClick={() => void onManualCalculate()} className="h-10 w-full bg-blue-600 text-white hover:bg-blue-700 md:w-auto">{loading ? 'Calculating…' : 'Calculate'}</Button></div>
        </div>
        {options.isLoading && <p role="status" className="text-sm">Loading ISO grades…</p>}
        {options.error && <div role="alert" className="text-sm text-red-700">Unable to load ISO grades. <Button type="button" onClick={() => void options.refetch()}>Retry</Button></div>}
        {!millimetres && <p role="alert" className="text-sm text-red-700">The Grade Method uses millimetres. Select mm before calculating.</p>}
        {grade && watchedInputs?.diameter !== undefined && options.data && !valid && millimetres && <p role="alert" className="text-sm text-red-700">No ISO reference data is loaded for this Grade and Nominal Diameter, or the combination has a known reference discrepancy.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>;
};
export default GradeInputs;
