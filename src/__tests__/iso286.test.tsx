import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "../core/api/client";
import ISO286Calculator from "../pages/tools/ISO286Calculator";
import { iso286Api, type ISO286Options } from "../services/iso286";

const options: ISO286Options = { engine: "isofits==1.0", minimum_exclusive_mm: 3, maximum_inclusive_mm: 400,
  classes: { hole: ["H6", "H7", "K6"], shaft: ["h6", "h7"] },
  excluded_combinations: [{ feature_type: "hole", tolerance_class: "K6", over_mm: 6, through_mm: 10 }],
  reference_url: "https://www.iso.org/standard/54915.html", production_verified: false, validation_note: "Reference verification pending." };
const result = { nominal_diameter_mm: "20", feature_type: "hole" as const, tolerance_class: "H7", upper_deviation_um: "21", lower_deviation_um: "0", tolerance_um: "21", minimum_size_mm: "20", maximum_size_mm: "20.021", engine: "isofits==1.0", reference_validation: "zero_or_symmetric_zone_checked", standard_edition: "ISO 286-2:2010 + Cor.1:2013", calculation_source: "isofits==1.0", source_revision: "test-revision", verification_status: "reference_checked" as const, production_eligible: false, reason: null };
beforeEach(() => {
  Object.defineProperty(Element.prototype, "getAnimations", { configurable: true, value: () => [] });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(iso286Api, "options").mockResolvedValue(options);
  vi.spyOn(iso286Api, "calculate").mockResolvedValue(result);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><ISO286Calculator /></QueryClientProvider>); }
async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(label) }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

it("calculates workpiece limits with explicit units and hides stale results after input changes", async () => {
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  const region = await screen.findByRole("region", { name: "Calculation results" });
  expect(within(region).getByText("20.021")).toBeInTheDocument();
  expect(within(region).getByText(/Production certificate use blocked/)).toBeInTheDocument();
  expect(within(region).getByText("Upper deviation (µm)")).toBeInTheDocument();
  expect(iso286Api.calculate).toHaveBeenCalledWith({ nominal_diameter_mm: "20", tolerance_class: "H7" }, expect.anything());
  fireEvent.change(screen.getByLabelText("Nominal diameter (mm)"), { target: { value: "30" } });
  expect(screen.queryByRole("region", { name: "Calculation results" })).not.toBeInTheDocument();
});

it("uses shaft classes and sends a lowercase shaft designation", async () => {
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  await choose("Feature type", "Shaft");
  await choose("Tolerance class", "h7");
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  await waitFor(() => expect(iso286Api.calculate).toHaveBeenCalledWith({ nominal_diameter_mm: "20", tolerance_class: "h7" }, expect.anything()));
});

it("blocks invalid diameters and known bad library combinations without calling calculation", async () => {
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Nominal diameter (mm)"), { target: { value: "3" } });
  expect(screen.getByRole("button", { name: "Calculate" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Nominal diameter (mm)"), { target: { value: "8" } });
  await choose("Tolerance class", "K6");
  expect(screen.getByText(/known reference discrepancy/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Calculate" })).toBeDisabled();
  expect(iso286Api.calculate).not.toHaveBeenCalled();
});

it("displays an API failure without displaying a numeric result", async () => {
  vi.mocked(iso286Api.calculate).mockRejectedValue(new Error("Calculation unavailable"));
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Calculation unavailable");
  expect(screen.queryByRole("region", { name: "Calculation results" })).not.toBeInTheDocument();
});

it("explains a missing backend deployment instead of displaying an empty calculator form", async () => {
  vi.mocked(iso286Api.options).mockRejectedValue(new ApiError(404, "Not Found"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("configured backend does not have the ISO 286 calculator API");
  expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Calculate" })).not.toBeInTheDocument();
  expect(iso286Api.calculate).not.toHaveBeenCalled();
});

it("keeps unloaded diameter bands disabled based on server coverage metadata", async () => {
  vi.mocked(iso286Api.options).mockResolvedValue({ ...options, minimum_exclusive_mm: 0, maximum_inclusive_mm: 3150,
    availability: [{ feature_type: "hole", tolerance_class: "H7", over_mm: 3, through_mm: 400 }] });
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Nominal diameter (mm)"), { target: { value: "1000" } });
  expect(screen.getByRole("button", { name: "Calculate" })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("disabled until verified reference data is supplied");
  expect(iso286Api.calculate).not.toHaveBeenCalled();
});

it("flags library-only results as unverified and certificate-ineligible", async () => {
  vi.mocked(iso286Api.calculate).mockResolvedValue({ ...result, verification_status: "unverified", production_eligible: false,
    reason: "Fundamental deviation has not been independently verified." });
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  expect(await screen.findByText(/Unverified fundamental deviation/)).toHaveTextContent("Production certificate use blocked");
  expect(screen.getByText(/Fundamental deviation has not been independently verified/)).toBeInTheDocument();
});

it("does not display numerical results from an older reference revision", async () => {
  vi.mocked(iso286Api.options).mockResolvedValue({ ...options, source_revision: "new-reference" });
  mount();
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
  await waitFor(() => expect(iso286Api.calculate).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByRole("button", { name: "Calculate" })).toBeEnabled());
  expect(screen.queryByRole("region", { name: "Calculation results" })).not.toBeInTheDocument();
});
