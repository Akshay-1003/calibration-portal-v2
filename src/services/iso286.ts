import { apiClient } from "../core/api/client";
import { useMutation, useQuery } from "@tanstack/react-query";

export type FeatureType = "hole" | "shaft";
export interface ISO286Input { nominal_diameter_mm: string; feature_type?: FeatureType; tolerance_class: string }
export interface ISO286Result extends ISO286Input {
  feature_type: FeatureType;
  upper_deviation_um: string | null; lower_deviation_um: string | null; tolerance_um: string | null;
  minimum_size_mm: string | null; maximum_size_mm: string | null; engine: string;
  standard_edition: string; calculation_source: string; source_revision: string; verification_status: "reference_checked" | "unverified" | "unavailable"; production_eligible: boolean; reason: string | null;
  reference_validation: string;
}
export interface ISO286Options {
  engine: string; minimum_exclusive_mm: number; maximum_inclusive_mm: number;
  classes: Record<FeatureType, string[]>; reference_url: string; production_verified: boolean; validation_note: string;
  availability?: Array<{ feature_type: FeatureType; tolerance_class: string; over_mm: number; through_mm: number }>;
  source_revision?: string; standard_edition?: string;
  library_audit?: { version: string; classes: Record<FeatureType, string[]>; not_covered: Record<FeatureType, string[]>; applicability_note: string };
  excluded_combinations: Array<{ feature_type: FeatureType; tolerance_class: string; over_mm: number; through_mm: number }>;
}
export const iso286Api = {
  options: () => apiClient.get<ISO286Options>("/calculators/iso286/options"),
  calculate: (data: ISO286Input) => apiClient.post<ISO286Result>("/calculators/iso286/calculate", data),
};
export const useISO286Options = (enabled = true) => useQuery({ enabled, queryKey: ["iso286-options", "reference-v2"], queryFn: iso286Api.options, staleTime: 5 * 60_000, retry: false });
export const useISO286Calculation = () => useMutation({ mutationFn: iso286Api.calculate });

export function isGradeAvailable(options: ISO286Options | undefined, grade: string, diameter: number): boolean {
  if (!options || !Number.isFinite(diameter) || diameter <= 0 || diameter > 500 ||
      ![...options.classes.hole, ...options.classes.shaft].includes(grade)) return false;
  if (options.excluded_combinations.some(band => band.tolerance_class === grade && band.over_mm < diameter && diameter <= band.through_mm)) return false;
  return options.availability
    ? options.availability.some(band => band.tolerance_class === grade && band.over_mm < diameter && diameter <= band.through_mm)
    : diameter > options.minimum_exclusive_mm && diameter <= options.maximum_inclusive_mm;
}
