import { toast } from "sonner";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SettingsNotifications } from "../pages/settings/notifications";
import { WhatsAppTestPanel } from "../features/notifications/WhatsAppTestPanel";
import { manualWhatsAppApi, manualEmailApi } from "../features/notifications/manualWhatsApp";

const fixture = vi.hoisted(() => ({ enabled: false, role: "lab_admin", provider: true, authorized: true }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../features/auth", () => ({ useAuth: () => ({ user: { role: fixture.role, organization_id: "lab" }, canEdit: () => true }) }));
vi.mock("../hooks/queries/organizations", () => ({ useOrganizationsQuery: () => ({ data: { total: 1, organizations: [{ id: "customer", name: "Test Customer", org_type: "customer" }] } }) }));
vi.mock("../features/notifications/PlanningRequests", () => ({ PlanningRequests: () => null }));
vi.mock("../features/notifications/hooks", () => ({
  useOrganizationNotificationSettings: () => ({ data: null, isLoading: false }),
  useUpdateOrganizationNotificationSettings: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("../features/notifications/manualWhatsApp", async importOriginal => ({
  ...(await importOriginal<typeof import("../features/notifications/manualWhatsApp")>()),
  useManualWhatsAppConfiguration: () => ({ data: { templates: ["calibration_due"], sandbox: true, enabled: fixture.enabled, sender: "123456", provider_enabled: fixture.provider, sending_authorized: fixture.authorized } }),
  manualWhatsAppApi: { configuration: vi.fn(), preview: vi.fn(), send: vi.fn(), status: vi.fn(), connection: vi.fn() },
  manualEmailApi: { preview: vi.fn(), send: vi.fn(), status: vi.fn() },
}));

const preview = { enabled: true, sandbox: true, sender: "123456", provider_enabled: true, sending_authorized: true,
  templates: ["calibration_due"], recipients: ["+919876543210"], reason: null,
  groups: [{ milestone: "7_days", template: "calibration_due", gauges: [{ gauge_id: "gauge", gauge_name: "Caliper", due_date: "2026-11-12" }],
    parameters: [{ text: "Customer" }, { text: "1" }, { text: "Due in seven days" }] }],
};
const run = { id: "test-run", sandbox: true, batches: [{ notification: { id: "notification", title: "Reminder", gauge_count: 1, response_status: "yes_plan_calibration" },
  deliveries: [{ id: "delivery", status: "delivered", attempt_number: 1 }], responses: [{ id: "reply", response: "yes_plan_calibration", status: "applied" }],
  request: { id: "sandbox-request", status: "submitted", workflow_status: "pending_lab_confirmation", accepted_count: 1 } }] };
function mount(component: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{component}</QueryClientProvider>);
}
beforeEach(() => {
  fixture.enabled = false;
  fixture.role = "lab_admin";
  fixture.provider = true; fixture.authorized = true;
  vi.mocked(manualWhatsAppApi.configuration).mockImplementation(async () => ({ ...preview, enabled: fixture.enabled, provider_enabled: fixture.provider, sending_authorized: fixture.authorized }));
  Object.defineProperty(Element.prototype, "getAnimations", { configurable: true, value: () => [] });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.mocked(manualWhatsAppApi.connection).mockResolvedValue({ ready: true, checked_at: "2026-11-07T00:00:00Z", missing_configuration: [],
    checks: { "Phone belongs to WABA": "PASS" }, templates: [{ name: "calibration_due", language: "en", status: "PASS" }] });
  vi.mocked(manualWhatsAppApi.preview).mockResolvedValue(preview);
  vi.mocked(manualWhatsAppApi.send).mockResolvedValue(run);
  vi.mocked(manualWhatsAppApi.status).mockResolvedValue(run);
  vi.mocked(manualEmailApi.preview).mockResolvedValue({ ...preview, sender: "sender@example.com", recipients: ["test@example.com"] });
  vi.mocked(manualEmailApi.send).mockResolvedValue(run);
  vi.mocked(manualEmailApi.status).mockResolvedValue(run);
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("Temporary WhatsApp UI over the shared engine", () => {
  it("keeps both test tabs visible while disabled and prevents sending", async () => {
    mount(<SettingsNotifications />);
    expect(screen.getByRole("tab", { name: "WhatsApp" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Email" }));
    expect(await screen.findByText("Email Test Panel")).toBeInTheDocument();
    expect(screen.getByText(/Email testing is disabled/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Test Reminder" })).toBeDisabled();
    expect(manualEmailApi.send).not.toHaveBeenCalled();
    expect(manualWhatsAppApi.preview).not.toHaveBeenCalled();
    expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
  });
  it("opens the WhatsApp form from its tab", async () => {
    fixture.enabled = true;
    mount(<SettingsNotifications />);
    fireEvent.click(screen.getByRole("tab", { name: "WhatsApp" }));
    expect(await screen.findByText("WhatsApp Test Panel")).toBeInTheDocument();
    expect(screen.getByLabelText("From")).toHaveValue("123456");
    expect(screen.getByLabelText("From")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("To")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Message" })).toBeEnabled();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Meta connection:/)).not.toBeInTheDocument();
  });
  it("resolves the recipient and actual gauges through the existing workflow and shows a submission toast", async () => {
    fixture.enabled = true;
    mount(<WhatsAppTestPanel />);
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "+91 98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
    await waitFor(() => expect(manualWhatsAppApi.send).toHaveBeenCalledWith({ organization_id: "customer", destination: "+919876543210", gauge_ids: ["gauge"], idempotency_key: expect.any(String) }));
    expect(manualWhatsAppApi.connection).toHaveBeenCalledOnce();
    expect(manualWhatsAppApi.preview).toHaveBeenCalledWith({ organization_id: "customer", destination: "+919876543210", gauge_ids: [] });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Test reminder submitted. Delivery confirmation is pending."));
    expect(manualEmailApi.send).not.toHaveBeenCalled();
  });
});

it("does not expose cached admin capabilities after switching to a read-only role", async () => {
  const actual = await vi.importActual<typeof import("../features/notifications/manualWhatsApp")>("../features/notifications/manualWhatsApp");
  const configuration = vi.spyOn(actual.manualWhatsAppApi, "configuration").mockResolvedValue(preview);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(() => actual.useManualWhatsAppConfiguration(), { wrapper });
  await waitFor(() => expect(hook.result.current.data?.enabled).toBe(true));
  fixture.role = "lab_viewer";
  hook.rerender();
  expect(hook.result.current.data).toBeUndefined();
  expect(configuration).toHaveBeenCalledTimes(1);
  configuration.mockRestore();
});

it("uses the Email service for a selected recipient and records delivery without invoking WhatsApp", async () => {
  fixture.enabled = true;
  mount(<SettingsNotifications />);
  fireEvent.click(screen.getByRole("tab", { name: "Email" }));
  await screen.findByText("Email Test Panel");
  fireEvent.click(screen.getByRole("button", { name: /Test customer organization/ }));
  fireEvent.click(await screen.findByRole("option", { name: "Test Customer" }));
  await screen.findByRole("checkbox", { name: /Caliper/ });
  fireEvent.click(screen.getByRole("button", { name: /Test recipient/ }));
  fireEvent.click(await screen.findByRole("option", { name: "test@example.com" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Caliper/ }));
  fireEvent.click(screen.getByRole("button", { name: "Preview Reminder" }));
  await screen.findByText(/Email template:/);
  fireEvent.click(screen.getByRole("button", { name: "Send Test Reminder" }));
  await waitFor(() => expect(manualEmailApi.send).toHaveBeenCalledWith({ organization_id: "customer", destination: "test@example.com", gauge_ids: ["gauge"], idempotency_key: expect.any(String) }));
  expect(await screen.findByText(/Delivery: delivered/)).toBeInTheDocument();
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
  expect(screen.queryByText(/Buttons: Yes/)).not.toBeInTheDocument();
});

it("shows failed connectivity as a toast without sending", async () => {
  fixture.enabled = true;
  vi.mocked(manualWhatsAppApi.connection).mockResolvedValue({ ready: false, checked_at: "2026-11-17T00:00:00Z", missing_configuration: ["WHATSAPP_APP_ID"], checks: {}, templates: [] });
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "+919876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Missing backend settings: WHATSAPP_APP_ID."));
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("does not send to a number without canonical consent and test authorization", async () => {
  fixture.enabled = true;
  vi.mocked(manualWhatsAppApi.preview).mockResolvedValue({ ...preview, recipients: [] });
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "+919876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No authorized, opted-in test customer was found for this number."));
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("keeps sending disabled when the provider or send authorization is off", async () => {
  fixture.enabled = true; fixture.authorized = false;
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "+919876543210" } });
  expect(screen.getByRole("button", { name: "Send Message" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Live test sending is not authorized: WHATSAPP_MANUAL_TEST_SEND_ENABLED must be true after approval."));
  expect(screen.getByText(/Live test sending is not authorized:/, { selector: "li" })).toBeInTheDocument();
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("blocks suppressed or stale reminders using the existing preview validation", async () => {
  fixture.enabled = true;
  vi.mocked(manualWhatsAppApi.preview).mockResolvedValue({ ...preview, reason: "customer_opted_out" });
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "+919876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Unable to send: customer opted out."));
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("retains the idempotency key on a failed send retry", async () => {
  fixture.enabled = true;
  vi.mocked(manualWhatsAppApi.send).mockRejectedValueOnce(new Error("Network timeout"));
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "+919876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Network timeout"));
  await waitFor(() => expect(screen.getByRole("button", { name: "Send Message" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(manualWhatsAppApi.send).toHaveBeenCalledTimes(2));
  expect(vi.mocked(manualWhatsAppApi.send).mock.calls[0][0].idempotency_key).toEqual(vi.mocked(manualWhatsAppApi.send).mock.calls[1][0].idempotency_key);
});

it("shows exact disabled switches and lets an administrator run read-only checks", async () => {
  fixture.enabled = false; fixture.provider = false; fixture.authorized = false;
  mount(<WhatsAppTestPanel />);
  expect(screen.getByText(/WHATSAPP_MANUAL_TEST_UI_ENABLED must be true/)).toBeInTheDocument();
  expect(screen.getByText(/WHATSAPP_ENABLED must be true/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Check status" }));
  await waitFor(() => expect(manualWhatsAppApi.connection).toHaveBeenCalledOnce());
  expect(manualWhatsAppApi.preview).not.toHaveBeenCalled();
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("rejects a local mobile number without country code with actionable feedback", async () => {
  fixture.enabled = true;
  mount(<WhatsAppTestPanel />);
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "9876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Include the country code, e.g. +91 followed by the mobile number."));
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});

it("refreshes configuration after a failed check instead of leaving the form permanently blocked", async () => {
  fixture.enabled = true; fixture.authorized = false;
  mount(<WhatsAppTestPanel />);
  fireEvent.click(screen.getByRole("button", { name: "Check status" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  fixture.authorized = true;
  fireEvent.click(screen.getByRole("button", { name: "Check status" }));
  expect(await screen.findByText(/Connection and sending settings are ready/)).toBeInTheDocument();
  expect(manualWhatsAppApi.send).not.toHaveBeenCalled();
});
