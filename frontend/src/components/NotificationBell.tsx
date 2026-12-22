import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService";
import type { NotificationItem, Role } from "../types/portal";

export default function NotificationBell({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCount = useCallback(async () => {
    try {
      const result = await getUnreadNotificationCount();
      setUnreadCount(result.unread_count);
    } catch {
      // Keep the header usable if notification service is temporarily unavailable.
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [result, count] = await Promise.all([
        getNotifications({ page: 1, pageSize: 10 }),
        getUnreadNotificationCount(),
      ]);
      setItems(result.items);
      setUnreadCount(count.unread_count);
    } catch {
      setError("Unable to load notifications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCount();
  }, [refreshCount]);

  useEffect(() => {
    if (open) void loadNotifications();
  }, [open, loadNotifications]);

  const handleMarkRead = async (notification: NotificationItem) => {
    if (notification.is_read) return;
    try {
      await markNotificationRead(notification.id);
      setItems((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item,
        ),
      );
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch {
      setError("Unable to update notification status.");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
    } catch {
      setError("Unable to mark notifications as read.");
    }
  };

  const priorityClass: Record<NotificationItem["priority"], string> = {
    NORMAL: "text-slate-400",
    IMPORTANT: "text-amber-400",
    URGENT: "text-rose-400",
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative p-2 rounded-lg border border-slate-700 bg-slate-950 text-slate-300 hover:text-white hover:border-indigo-500/50"
        title="Notifications"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[min(92vw,380px)] rounded-xl border border-slate-700 bg-slate-900 shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">Notifications</h3>
              <p className="text-[11px] text-slate-400">
                {unreadCount} unread
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="text-[11px] text-indigo-300 hover:text-white flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white text-lg px-1"
                aria-label="Close notifications"
              >
                ×
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-6 flex justify-center text-slate-400">
              <LoaderCircle className="w-5 h-5 animate-spin" />
            </div>
          ) : error ? (
            <div className="p-4 text-xs text-rose-300">{error}</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              You're all caught up. No notifications.
            </div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-800">
              {items.map((item) => {
                const isExpanded = expandedIds.has(item.id);
                const isLong = item.message.length > 180;
                const displayedMessage =
                  isLong && !isExpanded
                    ? `${item.message.slice(0, 180).trimEnd()}…`
                    : item.message;

                return (
                <div
                  key={item.id}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-800/70 ${
                    item.is_read ? "opacity-70" : "bg-indigo-500/5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-100">
                      {item.title}
                    </span>
                    <span
                      className={`text-[9px] font-bold uppercase ${priorityClass[item.priority]}`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 whitespace-pre-wrap break-words">
                    {displayedMessage}
                  </p>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((current) => {
                          const next = new Set(current);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        })
                      }
                      className="mt-1 text-[11px] font-semibold text-indigo-300 hover:text-white"
                    >
                      {isExpanded ? "Show less" : "Read more"}
                    </button>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item)}
                        className="text-[10px] text-indigo-300 hover:text-white"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-slate-800 px-4 py-2">
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="text-[11px] text-indigo-300 hover:text-white"
            >
              Refresh notifications
            </button>
            <span className="float-right text-[10px] text-slate-500">
              {role.replace("_", " ")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
