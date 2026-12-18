import type { GaugeRegistrationFormData } from '../lib/validations';

export const inwardEntryDefaults: GaugeRegistrationFormData = {
  master_gauge_id: '', gauge_class: '', certificate_type_id: '', identification_number: '',
  calibration_frequency: '', calibration_frequency_unit: 'months', make: '', manf_serial_number: '',
  process: 'calibration', unit: 'mm', calibration_location_type: 'permanent_facility',
  calibration_location: '', calibration_done_under: 'nabl', gauge_condition: '', specifications: {}, subtype: [],
};

export const gaugeConditionOptions = [
  'Visually OK', 'Visually Not OK', 'Damaged', 'Broken', 'Worn Out',
  'Rusted', 'Not Working', 'Repaired', 'Adjusted', 'Incomplete',
];

/** Only transaction-level values survive Add & Next. */
export function nextInwardEntry(values: GaugeRegistrationFormData): GaugeRegistrationFormData {
  return { ...inwardEntryDefaults, specifications: {}, subtype: [],
    calibration_frequency: values.calibration_frequency,
    calibration_frequency_unit: values.calibration_frequency_unit,
    calibration_done_under: values.calibration_done_under,
    calibration_location_type: values.calibration_location_type,
    calibration_location: values.calibration_location,
    process: values.process,
  };
}

/** Use declared master defaults only; never infer a resolution or measuring range. */
export function gaugeMasterEntryDefaults(master: {
  certificate_type_id?: string; gauge_class?: string; unit?: string; supported_units?: string[];
}) {
  const unit = master.unit || (master.supported_units?.length === 1 ? master.supported_units[0] : master.supported_units?.length ? '' : inwardEntryDefaults.unit);
  return { certificate_type_id: master.certificate_type_id || '',
    gauge_class: master.gauge_class || '', unit };
}
