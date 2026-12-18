export const lifecycleEventOptions = [["calibration.reminder", "Calibration due / overdue"], ["inward.confirmed", "Laboratory inward recorded"], ["calibration.completed", "Calibration completed"], ["certificate.published", "Certificates published"], ["certificate.revised", "Certificates revised"], ["outward.acceptance_ready", "Ready for acceptance"], ["acceptance.submitted", "Customer acceptance submitted"], ["planning.submitted", "Planning request submitted"], ["planning.acknowledged", "Planning request acknowledged"], ["planning.scheduled", "Planning request scheduled"], ["planning.in_progress", "Planning request started"], ["planning.cancelled", "Planning request cancelled"], ["planning.completed", "Planning request completed"]] as const;
export type NotificationChannel = "Portal" | "Email" | "WhatsApp";
export type ReminderType = "30_days" | "15_days" | "7_days" | "due_date" | "overdue";
export type DeliveryStatus = "upcoming" | "sent" | "failed" | "responded";
export type CustomerResponseStatus =
  | "pending"
  | "yes_plan_calibration"
  | "not_now"
  | "none";

export interface ReminderTimingSettings {
  thirty_days_before: boolean;
  fifteen_days_before: boolean;
  seven_days_before: boolean;
  on_due_date: boolean;
  overdue: boolean;
}

export interface OrganizationNotificationSettings {
  event_channels?: Record<string, NotificationChannel[]>;
  customer_event_opt_outs?: Record<string, NotificationChannel[]>;
  laboratory_id?: string | null;
  timezone?: string;
  delivery_time?: string;
  delivery_end_time?: string | null;
  customer_opt_outs?: NotificationChannel[];
  whatsapp_consents?: Record<string, boolean>;
  id?: string | null;
  organization_id: string;
  in_app_enabled: boolean;
  email_reminders_enabled: boolean;
  whatsapp_reminders_enabled: boolean;
  reminder_timing: ReminderTimingSettings;
  recipient_emails: string[];
  whatsapp_numbers: string[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface NotificationEvent {
  event_type?: string | null;
  gauge_ids?: string[];
  gauge_inward_ids?: string[];
  planning_request_id?: string | null;
  snapshots?: import("./planningTypes").ReminderSnapshot[];
  deliveries?: Array<{ channel: string; destination: string; status: string; reason?: string }>;
  id: string;
  organization_id: string;
  organization_name: string;
  title: string;
  message: string;
  gauge_count: number;
  reminder_type: ReminderType | null;
  channel: NotificationChannel;
  delivery_status: DeliveryStatus;
  response_status: CustomerResponseStatus;
  response_label?: string | null;
  response_at?: string | null;
  response_note?: string | null;
  scheduled_at?: string | null;
  sent_at?: string | null;
  read_by_customer: boolean;
  read_by_internal: boolean;
  action_url?: string | null;
  related_entity_type?: string | null;
  related_entity_id?: string | null;
  requires_customer_response: boolean;
  pending_calibration_request: boolean;
  priority: "low" | "normal" | "high";
  created_at?: string | null;
  updated_at?: string | null;
}

export interface NotificationListResponse {
  unread_count?: number;
  notifications: NotificationEvent[];
  total_count: number;
}

export const defaultNotificationSettings = (
  organizationId: string
): OrganizationNotificationSettings => ({
  organization_id: organizationId,
  in_app_enabled: true,
  email_reminders_enabled: true,
  whatsapp_reminders_enabled: false,
  reminder_timing: {
    thirty_days_before: true,
    fifteen_days_before: true,
    seven_days_before: true,
    on_due_date: true,
    overdue: true,
  },
  recipient_emails: [],
  whatsapp_numbers: [],
});

