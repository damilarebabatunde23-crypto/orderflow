import { apiClient } from "@/lib/apiClient";
import type {
  ChannelIntegrationItem,
  CustomerSegment,
  FollowupAudienceItem,
  MessageLogItem,
  NotificationItem,
  PaginatedResponse,
  WhatsAppTemplateItem,
} from "@/types/api";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results;
}

export async function fetchIntegrations(): Promise<ChannelIntegrationItem[]> {
  const { data } = await apiClient.get<
    PaginatedResponse<ChannelIntegrationItem> | ChannelIntegrationItem[]
  >("/integrations/");
  return unwrapList(data);
}

export async function saveWhatsAppIntegrationRequest(payload: {
  is_enabled: boolean;
  is_authorized: boolean;
  phone_number_id: string;
  waba_id: string;
  webhook_verify_token: string;
  access_token?: string;
}): Promise<ChannelIntegrationItem> {
  const { data } = await apiClient.post<ChannelIntegrationItem>("/integrations/", {
    channel: "WHATSAPP_BUSINESS_API",
    ...payload,
  });
  return data;
}

export async function fetchWhatsAppTemplates(): Promise<WhatsAppTemplateItem[]> {
  const { data } = await apiClient.get<WhatsAppTemplateItem[]>("/integrations/templates/");
  return data;
}

export async function fetchMessageLogs(): Promise<MessageLogItem[]> {
  const { data } = await apiClient.get<MessageLogItem[]>("/integrations/message-logs/");
  return data;
}

export async function fetchFollowupAudience(
  segment?: CustomerSegment | ""
): Promise<FollowupAudienceItem[]> {
  const params = segment ? { segment } : undefined;
  const { data } = await apiClient.get<FollowupAudienceItem[]>(
    "/integrations/followup-audience/",
    { params }
  );
  return data;
}

export async function sendFollowupRequest(customerId: string, message: string): Promise<{
  mode: string;
  sent: boolean;
  detail?: string;
  whatsapp_link?: string;
}> {
  const { data } = await apiClient.post("/integrations/send-followup/", {
    customer: customerId,
    message,
  });
  return data;
}

export async function sendEmailNotificationRequest(payload: {
  email: string;
  subject: string;
  message: string;
}): Promise<{ sent: boolean; email: string; subject: string }> {
  const { data } = await apiClient.post("/integrations/send-email-notification/", payload);
  return data;
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const { data } = await apiClient.get<
    PaginatedResponse<NotificationItem> | NotificationItem[]
  >("/notifications/");
  return unwrapList(data);
}

export async function fetchUnreadCount(): Promise<number> {
  const { data } = await apiClient.get<{ unread_count: number }>(
    "/notifications/unread-count/"
  );
  return data.unread_count;
}

export async function markNotificationReadRequest(id: string): Promise<NotificationItem> {
  const { data } = await apiClient.post<NotificationItem>(`/notifications/${id}/mark-read/`);
  return data;
}

export async function markAllNotificationsReadRequest(): Promise<void> {
  await apiClient.post("/notifications/mark-all-read/");
}
