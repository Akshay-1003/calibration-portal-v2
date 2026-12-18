import { useState } from "react";
import { ApiError } from "../../core/api/client";
import { Button, Input, Select, ListBox } from "@heroui/react";
import { useISO286Options, useISO286Calculation, type FeatureType } from "../../services/iso286";

function Choice({ label, value, items, onChange, disabled = false }: { label: string; value: string; items: { value: string; label: string }[]; onChange: (value: string) => void; disabled?: boolean }) {
  return <Select aria-label={label} selectedKey={value || null} onSelectionChange={key => key !== null && onChange(String(key))} isDisabled={disabled}>
    <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
    <Select.Popover><ListBox>{items.map(item => <ListBox.Item key={item.value} id={item.value} textValue={item.label}>{item.label}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
  </Select>;
}

export default function ISO286Calculator() {
  const options = useISO286Options();
  const calculation = useISO286Calculation();
  const [nominal, setNominal] = useState("20");
  const [feature, setFeature] = useState<FeatureType>("hole");
  const [fit, setFit] = useState("H7");
  const classes = options.data?.classes[feature] ?? [];
  const diameter = Number(nominal);
  const validDiameter = nominal.trim() !== "" && Number.isFinite(diameter) && diameter > (options.data?.minimum_exclusive_mm ?? 0) && diameter <= (options.data?.maximum_inclusive_mm ?? 3150);
  const available = options.data?.availability
    ? options.data.availability.some(item => item.feature_type === feature && item.tolerance_class === fit && diameter > item.over_mm && diameter <= item.through_mm)
    : !options.data?.excluded_combinations.some(item => item.feature_type === feature && item.tolerance_class === fit && diameter > item.over_mm && diameter <= item.through_mm);
  const current = calculation.variables?.nominal_diameter_mm === nominal && calculation.variables.tolerance_class === fit;
  const result = current && (!options.data?.source_revision || calculation.data?.source_revision === options.data.source_revision) ? calculation.data : undefined;
  return <div className="space-y-5 p-4 md:p-6">
    <header><h1 className="text-2xl font-semibold">ISO 286 Fits &amp; Tolerances Calculator</h1>
      <p className="mt-1 text-sm text-gray-600">Hole and shaft workpiece limits. GO/NO-GO gauge manufacturing tolerances and wear allowances are calculated separately.</p>
    </header>
    <section className="rounded-lg border border-gray-200 bg-white p-5">
      {options.isLoading && <p role="status">Loading supported sizes and tolerance classes…</p>}
      {options.error && <div role="alert" className="space-y-3">
        <p>{options.error instanceof ApiError && options.error.status === 404
          ? "The configured backend does not have the ISO 286 calculator API. Deploy the updated backend with isofits==1.0, or set VITE_API_BASE_URL to an updated local backend and restart the frontend."
          : "Unable to load calculator options. Check the backend connection and your laboratory session."}</p>
        <Button onPress={() => void options.refetch()}>Retry</Button>
      </div>}
      {options.data && <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (validDiameter && classes.includes(fit) && available) calculation.mutate({ nominal_diameter_mm: nominal, tolerance_class: fit });
      }}>
        <div className="grid gap-4 md:grid-cols-3">
          <div><label className="mb-2 block text-sm font-medium" htmlFor="iso286-diameter">Nominal diameter (mm)</label>
            <Input className="w-full" id="iso286-diameter" aria-label="Nominal diameter (mm)" type="number" step="any" required value={nominal} onChange={event => setNominal(event.target.value)} />
          </div>
          <div><p className="mb-2 text-sm font-medium">Feature type</p><Choice label="Feature type" value={feature} items={[{ value: "hole", label: "Hole" }, { value: "shaft", label: "Shaft" }]} onChange={value => { setFeature(value as FeatureType); setFit(value === "hole" ? "H7" : "h6"); }} /></div>
          <div><p className="mb-2 text-sm font-medium">Tolerance class</p><Choice label="Tolerance class" value={fit} items={classes.map(value => ({ value, label: value }))} onChange={setFit} disabled={!classes.length} /></div>
        </div>
        <p className="text-sm text-gray-600">Nominal domain: greater than 0 mm through 3150 mm. Only loaded reference classes are listed. Missing class/size bands stay disabled; uppercase denotes a hole and lowercase a shaft.</p>
        {!validDiameter && <p role="alert" className="text-sm text-red-700">Enter a finite diameter greater than 0 mm and no greater than 3150 mm.</p>}
        {validDiameter && !available && <p role="alert" className="text-sm text-red-700">This class/size band is unavailable or has a known reference discrepancy. It is disabled until verified reference data is supplied.</p>}
        <Button variant="primary" type="submit" isDisabled={!options.data || !validDiameter || !classes.includes(fit) || !available || calculation.isPending}>{calculation.isPending ? "Calculating…" : "Calculate"}</Button>
        {current && calculation.error && <p role="alert" className="text-sm text-red-700">{calculation.error instanceof Error ? calculation.error.message : "Unable to calculate these limits."}</p>}
      </form>}
    </section>
    {result && <section aria-label="Calculation results" className="rounded-lg border border-gray-200 bg-white p-5">
      <h2 className="mb-4 text-lg font-semibold">{result.nominal_diameter_mm} mm · {result.tolerance_class} · {result.feature_type === "hole" ? "Hole" : "Shaft"}</h2>
      <div className="mb-4 space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <p className="font-semibold">{result.verification_status === "reference_checked" ? "Reference-checked" : result.verification_status === "unavailable" ? "Unavailable" : "Unverified fundamental deviation"} · {result.production_eligible ? "Approved source for certificate use" : "Production certificate use blocked"}</p>
        {result.reason && <p>{result.reason}</p>}
        <p>{result.standard_edition}</p><p>Source: {result.calculation_source} · Revision: {result.source_revision}</p>
      </div>
      {result.upper_deviation_um !== null && <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[["Upper deviation (µm)", result.upper_deviation_um], ["Lower deviation (µm)", result.lower_deviation_um], ["Tolerance (µm)", result.tolerance_um], ["Minimum size (mm)", result.minimum_size_mm], ["Maximum size (mm)", result.maximum_size_mm]].map(([label, value]) => <div key={label} className="rounded-md bg-gray-50 p-3"><dt className="text-sm text-gray-600">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}
      </dl>}
    </section>}
    {options.data?.library_audit && <details className="rounded-md border border-gray-200 bg-white p-4 text-sm">
      <summary className="cursor-pointer font-medium">Coverage and reference-data gaps</summary>
      <p className="mt-3">isofits {options.data.library_audit.version}: {options.data.library_audit.classes.hole.length} hole classes and {options.data.library_audit.classes.shaft.length} shaft classes, greater than 3 mm through 400 mm.</p>
      <p className="mt-2">The reference adapter adds H/h and JS/js classes using loaded tolerance widths. Additional diameter ranges and grades remain disabled unless controlled data is loaded.</p>
      <p className="mt-2">{options.data.library_audit.applicability_note}</p>
      <Button className="mt-3" onPress={() => void options.refetch()}>Refresh reference data</Button>
    </details>}
    {options.data && <aside className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p>{options.data.validation_note}</p><a href={options.data.reference_url} target="_blank" rel="noreferrer" className="mt-2 inline-block underline">ISO 286-2 reference</a>
    </aside>}
  </div>;
}
