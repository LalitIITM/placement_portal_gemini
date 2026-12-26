import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, LoaderCircle, X } from "lucide-react";
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService";
import { formatDateTime } from "../utils/statusLabels";
import type { NotificationItem } from "../types/portal";

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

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

  const priorityBadge: Record<NotificationItem["priority"], string> = {
    NORMAL: "badge",
    IMPORTANT: "badge badge-warning",
    URGENT: "badge badge-danger",
  };
  const priorityLabel: Record<NotificationItem["priority"], string> = {
    NORMAL: "Normal",
    IMPORTANT: "Important",
    URGENT: "Urgent",
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="icon-btn"
        title="Notifications"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
      >
        <Bell />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-maroon-700 text-white text-[10.5px] font-bold grid place-items-center border-2 border-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="card fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px] z-50 overflow-hidden shadow-lg">
          <div className="card-head">
            <div>
              <h3>Notifications</h3>
              <p>{unreadCount === 0 ? "No unread notifications" : `${unreadCount} unread`}</p>
            </div>
            <div className="row gap-sm">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="btn btn-ghost btn-sm"
                >
                  <CheckCheck />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-ghost btn-sm"
                aria-label="Close notifications"
              >
                <X />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="empty">
              <LoaderCircle className="animate-spin" />
            </div>
          ) : error ? (
            <div className="p-4">
              <div className="alert alert-danger">{error}</div>
            </div>
          ) : items.length === 0 ? (
            <div className="empty">
              <Bell />
              <h3>You're all caught up</h3>
              <p className="text-[12.5px]">New notices from the placement office will show here.</p>
            </div>
          ) : (
            <ul className="list max-h-[420px] overflow-y-auto">
              {items.map((item) => {
                const isExpanded = expandedIds.has(item.id);
                const isLong = item.message.length > 180;
                const displayedMessage =
                  isLong && !isExpanded
                    ? `${item.message.slice(0, 180).trimEnd()}…`
                    : item.message;

                return (
                  <li
                    key={item.id}
                    className={`list-row items-start${item.is_read ? "" : " bg-maroon-50/60"}`}
                  >
                    <div className="grow">
                      <div className="row-between items-start">
                        <span className="list-title">{item.title}</span>
                        {item.priority !== "NORMAL" && (
                          <span className={priorityBadge[item.priority]}>{priorityLabel[item.priority]}</span>
                        )}
                      </div>
                      <p className="list-sub mt-1 whitespace-pre-wrap break-words">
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
                          className="mt-1 text-[12px] font-semibold text-maroon-700 hover:underline"
                        >
                          {isExpanded ? "Show less" : "Read more"}
                        </button>
                      )}
                      <div className="row-between mt-2">
                        <span className="text-[11.5px] text-muted">
                          {formatDateTime(item.created_at)}
                        </span>
                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(item)}
                            className="text-[12px] font-semibold text-maroon-700 hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="card-foot justify-between">
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="btn btn-ghost btn-sm"
            >
              Refresh
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
