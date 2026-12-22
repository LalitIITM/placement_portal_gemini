import { apiFetch } from "./apiClient";
import type {
  NotificationCreateRequest,
  NotificationCreatedResponse,
  NotificationDirectoryUser,
  NotificationListResponse,
  NotificationReadResponse,
  NotificationRecipientListResponse,
  NotificationSentItem,
  NotificationUnreadCountResponse,
} from "../types/portal";

const BASE = "/api/v1/notifications";

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Notification API error (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export async function createNotification(
  payload: NotificationCreateRequest,
): Promise<NotificationCreatedResponse> {
  return request<NotificationCreatedResponse>("", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getNotifications(params?: {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
}): Promise<NotificationListResponse> {
  const query = new URLSearchParams();

  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.pageSize !== undefined)
    query.set("page_size", String(params.pageSize));
  if (params?.unreadOnly !== undefined)
    query.set("unread_only", String(params.unreadOnly));

  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<NotificationListResponse>(suffix);
}

export async function getUnreadNotificationCount(): Promise<NotificationUnreadCountResponse> {
  return request<NotificationUnreadCountResponse>("/unread-count");
}

export async function markNotificationRead(
  notificationId: string,
): Promise<NotificationReadResponse> {
  return request<NotificationReadResponse>(
    `/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH" },
  );
}

export async function markAllNotificationsRead(): Promise<{ updated_count: number }> {
  return request<{ updated_count: number }>("/read-all", {
    method: "PATCH",
  });
}

export async function getSentNotifications(params?: {
  page?: number;
  pageSize?: number;
}): Promise<NotificationSentItem[]> {
  const query = new URLSearchParams();

  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.pageSize !== undefined)
    query.set("page_size", String(params.pageSize));

  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<NotificationSentItem[]>(`/sent${suffix}`);
}

export async function getNotificationRecipients(
  notificationId: string,
  params?: { page?: number; pageSize?: number },
): Promise<NotificationRecipientListResponse> {
  const query = new URLSearchParams();

  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.pageSize !== undefined)
    query.set("page_size", String(params.pageSize));

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request<NotificationRecipientListResponse>(
    `/${encodeURIComponent(notificationId)}/recipients${suffix}`,
  );
}

export async function getNotificationRecipientDirectory(params?: {
  search?: string;
  role?: string;
}): Promise<NotificationDirectoryUser[]> {
  const query = new URLSearchParams();

  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.role) query.set("role", params.role);

  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<NotificationDirectoryUser[]>(`/recipient-directory${suffix}`);
}
