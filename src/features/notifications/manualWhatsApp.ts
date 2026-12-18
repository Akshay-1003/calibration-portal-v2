import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../../core/api/client";
import { useAuth } from "../auth";

export interface TestConfiguration {
  enabled: boolean; sandbox: boolean; sender: string; provider_enabled: boolean; sending_authorized: boolean; templates: string[];
}
export interface ConnectionReport {
  ready: boolean; checked_at: string; missing_configuration: string[];
  checks: Record<string, "PASS" | "FAIL" | "UNCONFIRMED">;
  templates: Array<{ name: string; language: string; status: string }>;
}
export interface TestInput { organization_id: string; destination: string; gauge_ids: string[]; idempotency_key?: string }
export interface TestPreview extends TestConfiguration {
  recipients: string[]; reason?: string | null;
  groups: Array<{ milestone: string; template: string; reason?: string | null;
    parameters: Array<{ text: string }>; gauges: Array<{ gauge_id: string; gauge_name: string; identification_number?: string; due_date: string }> }>;
}
export interface TestRun { id: string; sandbox: boolean; batches: Array<{
  notification: { id: string; response_status: string; gauge_count: number; title: string };
  deliveries: Array<{ id: string; status: string; reason?: string; provider_message_id?: string; attempt_number: number }>;
  responses: Array<{ id: string; response: string; status: string; reason?: string }>;
  request?: { id: string; status: string; workflow_status?: string; accepted_count: number } | null;
}> }
function testApi(base: string) { return {
  configuration: () => apiClient.get<TestConfiguration>(base + "/config"),
  preview: (data: TestInput) => apiClient.post<TestPreview>(base + "/preview", data),
  send: (data: TestInput) => apiClient.post<TestRun>(base + "/send", data),
  status: (id: string) => apiClient.get<TestRun>(`${base}/${id}`),
}; }
export const manualWhatsAppApi = { ...testApi("/notifications/whatsapp-test"),
  connection: () => apiClient.get<ConnectionReport>("/notifications/whatsapp-test/connection"),
};
export const manualEmailApi = testApi("/notifications/email-test");
export function useManualWhatsAppConfiguration(channel: "WhatsApp" | "Email" = "WhatsApp") {
  const { user } = useAuth();
  const admin = ["lab_admin", "org_admin", "super_admin", "superadmin"].includes(user?.role ?? "");
  const query = useQuery({ queryKey: ["notification-test-config", channel, user?.organization_id, user?.role], queryFn: (channel === "Email" ? manualEmailApi : manualWhatsAppApi).configuration,
    enabled: admin && Boolean(user?.organization_id), retry: false, staleTime: 30_000, refetchInterval: 30_000 });
  return { ...query, data: admin ? query.data : undefined };
}

export function whatsAppTestBlockers(config: TestConfiguration, connection?: ConnectionReport): string[] {
  const issues: string[] = [];
  if (!config.enabled) issues.push("Manual testing is disabled: WHATSAPP_MANUAL_TEST_UI_ENABLED must be true.");
  if (!config.provider_enabled) issues.push("The WhatsApp provider is disabled: WHATSAPP_ENABLED must be true.");
  if (!config.sending_authorized) issues.push("Live test sending is not authorized: WHATSAPP_MANUAL_TEST_SEND_ENABLED must be true after approval.");
  if (!config.sender) issues.push("No sender is configured: set WHATSAPP_PHONE_NUMBER_ID on the backend.");
  if (!config.templates.length) issues.push("No reminder template is configured: set WHATSAPP_REMINDER_TEMPLATE to an approved Utility template.");
  if (connection) {
    if (connection.missing_configuration.length) issues.push(`Missing backend settings: ${connection.missing_configuration.join(", ")}.`);
    else {
      for (const [name, status] of Object.entries(connection.checks)) {
        if (status !== "PASS") issues.push(`${name}: ${status === "FAIL" ? "failed" : "not confirmed"}. Verify it in Meta Dashboard, then check status again.`);
      }
      for (const template of connection.templates) {
        if (template.status !== "PASS") issues.push(`Template ${template.name} (${template.language}) is not verified as approved and compatible.`);
      }
      if (!connection.ready && !issues.length) issues.push("Meta connection is not ready. Verify the sender, subscriptions, and approved template, then check status again.");
    }
  }
  return issues;
}
