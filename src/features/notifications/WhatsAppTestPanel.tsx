import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useOrganizationsQuery } from "../../hooks/queries/organizations";
import { useAuth } from "../auth";
import { manualWhatsAppApi, manualEmailApi, useManualWhatsAppConfiguration, type TestPreview, whatsAppTestBlockers } from "./manualWhatsApp";
import { Button, Input, Checkbox, Select, ListBox, Label } from "@heroui/react";

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string }[]; onChange: (value: string) => void }) {
  return <Select aria-label={label} selectedKey={value || null} onSelectionChange={key => key !== null && onChange(String(key))}>
    <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
    <Select.Popover><ListBox>{options.map(option => <ListBox.Item key={option.id} id={option.id} textValue={option.label}>{option.label}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></Select.Popover>
  </Select>;
}
function GaugeCheck({ selected, change, children }: { selected: boolean; change: (value: boolean) => void; children: React.ReactNode }) {
  return <Checkbox isSelected={selected} onChange={change}><Checkbox.Content><Checkbox.Control className="border border-blue-300 shadow-none"><Checkbox.Indicator /></Checkbox.Control><Label>{children}</Label></Checkbox.Content></Checkbox>;
}

function DetailedNotificationTestPanel({ channel = "WhatsApp" }: { channel?: "WhatsApp" | "Email" }) {
  const api = channel === "Email" ? manualEmailApi : manualWhatsAppApi;
  const configuration = useManualWhatsAppConfiguration(channel);
  const enabled = Boolean(configuration.data?.enabled);
  const { user } = useAuth();
  const connection = useQuery({ queryKey: ["whatsapp-connection", user?.organization_id, user?.role],
    queryFn: manualWhatsAppApi.connection, enabled: false, retry: false, staleTime: 60_000 });
  const organizations = useOrganizationsQuery().data?.organizations ?? [];
  const [organization, setOrganization] = useState("");
  const [destination, setDestination] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<TestPreview | null>(null);
  const [runId, setRunId] = useState("");
  const [view, setView] = useState("status");
  const requestKey = useRef<{ fingerprint: string; id: string } | null>(null);
  useEffect(() => {
    setOrganization(""); setDestination(""); setSelected([]); setPreview(null); setRunId(""); requestKey.current = null;
  }, [user?.organization_id, user?.role, channel]);
  const eligible = useQuery({ queryKey: ["notification-test-gauges", channel, user?.organization_id, organization], enabled: enabled && Boolean(organization), retry: false,
    queryFn: () => api.preview({ organization_id: organization, destination: "", gauge_ids: [] }) });
  const config = enabled ? eligible.data : undefined;
  const input = { organization_id: organization, destination, gauge_ids: selected };
  const refreshPreview = useMutation({ mutationFn: () => api.preview(input), onSuccess: setPreview });
  const send = useMutation({ mutationFn: () => {
    const fingerprint = JSON.stringify(input);
    if (!requestKey.current || requestKey.current.fingerprint !== fingerprint) requestKey.current = { fingerprint, id: crypto.randomUUID() };
    return api.send({ ...input, idempotency_key: requestKey.current.id });
  }, onSuccess: result => { setRunId(result.id); setView("status"); } });
  const run = useQuery({ queryKey: ["notification-test-run", channel, user?.organization_id, runId], queryFn: () => api.status(runId),
    enabled: enabled && Boolean(runId), retry: false, refetchInterval: 3000 });
  const gauges = config?.groups.flatMap(group => group.gauges) ?? [];
  const error = connection.error || configuration.error || eligible.error || refreshPreview.error || send.error || run.error;
  return <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
    <h3 className="text-lg font-semibold">{channel} Test Panel</h3>
    {channel === "WhatsApp" && <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">Meta connection: {configuration.data && connection.data ? (connection.data.ready ? "Verified" : "Needs attention") : "Not checked"}</p>
        <Button onPress={() => void connection.refetch()} isDisabled={!configuration.data || connection.isFetching}>Check Meta connection</Button>
      </div>
      {configuration.data && connection.data && <>
        {connection.data.missing_configuration.length > 0 && <p>Missing backend configuration: {connection.data.missing_configuration.join(", ")}</p>}
        {Object.entries(connection.data.checks).map(([name, status]) => <p key={name}>{name}: {status}</p>)}
        {connection.data.templates.map(template => <p key={`${template.name}-${template.language}`}>Template {template.name} ({template.language}): {template.status}</p>)}
        {!connection.data.templates.length && <p>No approved reminder template has been verified.</p>}
        <p>Checked: {new Date(connection.data.checked_at).toLocaleString()}. Sending and end-to-end delivery are separate checks.</p>
      </>}
    </div>}
    {!enabled && <p role="status" className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
      {configuration.isLoading ? "Checking test configuration…" : `${channel} testing is disabled or unavailable. An administrator must configure and enable testing on the backend.`}
    </p>}
    <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Sandbox: uses actual eligible gauges and the production queue/provider. Test requests and notifications are isolated from customer portals and real reminder cycles. Live test sending requires backend authorization and an allowlisted, opted-in recipient.</p>
    <div className="grid gap-4 md:grid-cols-2">
      <label>Customer organization<Choice label="Test customer organization" value={organization}
        options={organizations.filter(org => org.org_type !== "laboratory").map(org => ({ id: org.id, label: org.name }))}
        onChange={value => { setOrganization(value); setDestination(""); setSelected([]); setPreview(null); setRunId(""); }} /></label>
      <label>From (configured sender)<Input aria-label={`Configured ${channel} sender`} readOnly value={config?.sender ?? configuration.data?.sender ?? ""} /></label>
      <label>To (authorized test recipient)<Choice label="Test recipient" value={destination}
        options={(config?.recipients ?? []).map(number => ({ id: number, label: number }))}
        onChange={value => { setDestination(value); setPreview(null); }} /></label>
    </div>
    {eligible.isLoading && <p role="status">Loading eligible gauges…</p>}
    <div className="max-h-64 space-y-2 overflow-auto rounded border border-gray-200 p-3" aria-label="Eligible test gauges">
      {gauges.map(gauge => <GaugeCheck key={gauge.gauge_id} selected={selected.includes(gauge.gauge_id)}
        change={checked => { setSelected(values => checked ? [...values, gauge.gauge_id].slice(0, 100) : values.filter(id => id !== gauge.gauge_id)); setPreview(null); }}>
        {gauge.gauge_name} · {gauge.identification_number || "—"} · Due {gauge.due_date}
      </GaugeCheck>)}
      {enabled && organization && !eligible.isLoading && !gauges.length && <p>No eligible gauges in an enabled reminder window.</p>}
    </div>
    <p className="text-sm">{selected.length} selected · Maximum 100 per test</p>
    <div className="flex flex-wrap gap-3">
      <Button variant="primary" onPress={() => refreshPreview.mutate()} isDisabled={!enabled || !destination || !selected.length || refreshPreview.isPending}>Preview Reminder</Button>
      <Button variant="primary" onPress={() => send.mutate()} isDisabled={!enabled || (channel === "WhatsApp" && !connection.data?.ready) || !preview || Boolean(preview.reason) || !preview.provider_enabled || !preview.sending_authorized || send.isPending}>Send Test Reminder</Button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error instanceof Error ? error.message : "Unable to complete this test action."}</p>}
    {enabled && preview && <div className="space-y-3 rounded border border-blue-200 bg-blue-50 p-3">
      {(!preview.sending_authorized || !preview.provider_enabled) && <p>Live test sending is disabled in backend configuration.</p>}
      {preview.reason && <p role="alert">Blocked: {preview.reason.replaceAll("_", " ")}</p>}
      {preview.groups.map(group => <div key={group.milestone}>
        <p className="font-semibold">{channel === "Email" ? "Email template" : "Approved template"}: {group.template || "Not configured"} · {group.milestone.replaceAll("_", " ")}</p>
        <p className="whitespace-pre-wrap">{group.parameters.slice(0, 3).map(parameter => parameter.text).join("\n")}</p>
        {channel === "WhatsApp" && <p className="text-sm">Buttons: Yes, Plan Calibration · Not Now</p>}
      </div>)}
    </div>}
    {enabled && runId && <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap gap-2">
        <Button onPress={() => { requestKey.current = null; setRunId(""); setPreview(null); }}>New test</Button>
        <Button onPress={() => { setView("status"); void run.refetch(); }}>View Message Status</Button>
        {channel === "WhatsApp" && <Button onPress={() => setView("response")}>View Customer Response</Button>}
        {channel === "WhatsApp" && <Button onPress={() => setView("request")}>View Created Planning Request</Button>}
      </div>
      {run.data?.batches.map(batch => <div key={batch.notification.id} className="rounded border p-3 text-sm">
        <p className="font-semibold">{batch.notification.gauge_count} gauges · Sandbox</p>
        {view === "status" && batch.deliveries.map(delivery => <p key={delivery.id}>
          Delivery: {delivery.status} · Attempt {delivery.attempt_number}{delivery.reason && ` · ${delivery.reason}`}
          {delivery.provider_message_id && ` · Message ${delivery.provider_message_id}`}
        </p>)}
        {view === "response" && <><p>Customer response: {batch.notification.response_status}</p>
          {batch.responses.map(response => <p key={response.id}>{response.response} · {response.status}{response.reason && ` · ${response.reason}`}</p>)}</>}
        {view === "request" && <p>{batch.request ? `Sandbox request ${batch.request.id} · ${batch.request.workflow_status ?? batch.request.status} · ${batch.request.accepted_count} gauges` : "No planning request created."}</p>}
      </div>)}
    </div>}
  </section>;
}

function SimpleWhatsAppTestPanel() {
  const configuration = useManualWhatsAppConfiguration();
  const { user } = useAuth();
  const [destination, setDestination] = useState("");
  const requestKey = useRef<{ fingerprint: string; id: string } | null>(null);
  const admin = ["lab_admin", "org_admin", "super_admin", "superadmin"].includes(user?.role ?? "");
  const check = useMutation({
    mutationFn: async () => {
      const [config, connection] = await Promise.all([manualWhatsAppApi.configuration(), manualWhatsAppApi.connection()]);
      return { config, issues: whatsAppTestBlockers(config, connection) };
    },
  });
  const organizations = useOrganizationsQuery({ directory: "customers", enabled: Boolean(check.data?.config.enabled ?? configuration.data?.enabled) });
  const blockers = check.data?.issues ?? (configuration.data ? whatsAppTestBlockers(configuration.data) : []);
  const checkStatus = async () => {
    try {
      const result = await check.mutateAsync();
      if (result.issues.length) toast.error(result.issues[0]);
      else toast.success("WhatsApp is ready. Enter an opted-in, allowlisted test number and click Send Message.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to check WhatsApp status. Try again.");
    }
  };
  const send = useMutation({
    mutationFn: async () => {
      const readiness = await check.mutateAsync();
      if (readiness.issues.length) throw new Error(readiness.issues[0]);
      let directory = organizations.data;
      if (!directory || organizations.isError) {
        const refreshed = await organizations.refetch();
        if (refreshed.error) throw refreshed.error;
        directory = refreshed.data;
      }
      if (!directory || directory.total > directory.organizations.length) {
        throw new Error("Unable to load the customer directory. Please refresh and try again.");
      }
      const normalized = destination.replace(/[\s()+-]/g, "");
      if (!destination.trim().startsWith("+") || !/^[1-9]\d{6,14}$/.test(normalized)) throw new Error("Include the country code, e.g. +91 followed by the mobile number.");
      let match: { organization_id: string; destination: string } | undefined;
      for (const organization of directory.organizations.filter(org => org.org_type !== "laboratory")) {
        const available = await manualWhatsAppApi.preview({ organization_id: organization.id, destination: "", gauge_ids: [] });
        const recipient = available.recipients.find(number => number.replace(/[\s()+-]/g, "") === normalized);
        if (!recipient) continue;
        if (match) throw new Error("This number matches multiple customers. Configure a unique test recipient.");
        match = { organization_id: organization.id, destination: recipient };
      }
      if (!match) throw new Error("No authorized, opted-in test customer was found for this number.");
      const preview = await manualWhatsAppApi.preview({ ...match, gauge_ids: [] });
      if (preview.reason) throw new Error(`Unable to send: ${preview.reason.replaceAll("_", " ")}.`);
      if (!preview.enabled || !preview.provider_enabled || !preview.sending_authorized ||
          !preview.groups.length || preview.groups.some(group => !group.template || group.reason)) {
        throw new Error("No eligible calibration reminder is available for this recipient.");
      }
      const gauge_ids = Array.from(new Set(preview.groups.flatMap(group => group.gauges.map(gauge => gauge.gauge_id))));
      if (!gauge_ids.length || gauge_ids.length > 100) throw new Error("A test reminder must contain between 1 and 100 eligible gauges.");
      const input = { ...match, gauge_ids };
      const fingerprint = JSON.stringify(input);
      if (!requestKey.current || requestKey.current.fingerprint !== fingerprint) requestKey.current = { fingerprint, id: crypto.randomUUID() };
      return manualWhatsAppApi.send({ ...input, idempotency_key: requestKey.current.id });
    },
    onSuccess: () => { requestKey.current = null; toast.success("Test reminder submitted. Delivery confirmation is pending."); },
    onError: error => toast.error(error instanceof Error ? error.message : "Unable to send the test reminder."),
  });
  useEffect(() => {
    setDestination(""); requestKey.current = null; check.reset(); send.reset();
  }, [user?.organization_id, user?.role, check.reset, send.reset]);
  const actionError = send.error || check.error || configuration.error;
  return <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-semibold">WhatsApp Test Panel</h3>
      <Button onPress={() => void checkStatus()} isDisabled={!admin || check.isPending || send.isPending}>
        {check.isPending ? "Checking…" : "Check status"}
      </Button>
    </div>
    <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
      <div><label htmlFor="whatsapp-test-from" className="mb-1 block text-sm font-medium">From</label>
        <Input id="whatsapp-test-from" aria-label="From" className="w-full" readOnly value={check.data?.config.sender ?? configuration.data?.sender ?? ""} placeholder="Configured sender" />
      </div>
      <div><label htmlFor="whatsapp-test-to" className="mb-1 block text-sm font-medium">To</label>
        <Input id="whatsapp-test-to" aria-label="To" className="w-full" aria-describedby="whatsapp-test-number-help" type="tel" value={destination} disabled={send.isPending}
          onChange={event => setDestination(event.target.value)} placeholder="Number with country code" />
      </div>
      <div><Button variant="primary" onPress={() => send.mutate()}
        isDisabled={!admin || check.isPending || send.isPending}>
        {check.isPending ? "Checking…" : send.isPending ? "Submitting…" : "Send Message"}
      </Button></div>
    </div>
    <p id="whatsapp-test-number-help" className="text-sm text-gray-600">From is your configured Meta sender ID. For To, include the country code (India: +91 followed by the mobile number). The number must have WhatsApp consent and be allowlisted for testing.</p>
    {configuration.isLoading && <p role="status" className="text-sm text-gray-500">Loading configuration…</p>}
    {actionError && <p role="alert" className="text-sm text-red-700">{actionError instanceof Error ? actionError.message : "Unable to load test configuration. Click Check status to retry."}</p>}
    {blockers.length > 0 && <div role="status" className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-medium">Sending is blocked by backend configuration:</p>
      <ul className="list-disc space-y-1 pl-5">{blockers.map(issue => <li key={issue}>{issue}</li>)}</ul>
      <p>An administrator must apply the listed settings to the production backend and recreate the FastAPI container. Keep WHATSAPP_AUTOMATIC_REMINDERS_ENABLED=false. Then click Check status.</p>
    </div>}
    {check.data && !blockers.length && <p role="status" className="text-sm text-green-700">Connection and sending settings are ready. Click Send Message to submit a test calibration reminder.</p>}
  </section>;
}

export function WhatsAppTestPanel({ channel = "WhatsApp" }: { channel?: "WhatsApp" | "Email" }) {
  return channel === "WhatsApp" ? <SimpleWhatsAppTestPanel /> : <DetailedNotificationTestPanel channel="Email" />;
}
