import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Clock,
  LoaderCircle,
  Mail,
  RefreshCw,
  Send,
  Users,
} from "lucide-react";
import {
  createNotification,
  getNotificationRecipientDirectory,
  getNotificationRecipients,
  getSentNotifications,
} from "../services/notificationService";
import type {
  NotificationAudienceGroup,
  NotificationDirectoryUser,
  NotificationPriority,
  NotificationRecipientItem,
  NotificationSentItem,
} from "../types/portal";

type View = "COMPOSE" | "SENT" | "REPORT";

const GROUPS: { value: NotificationAudienceGroup; label: string }[] = [
  { value: "ALL_STUDENTS", label: "All students" },
  { value: "DS_INTERNSHIP", label: "Data Science – Internship" },
  { value: "DS_FULL_TIME", label: "Data Science – Full-time" },
  {
    value: "SOFTWARE_DEVELOPMENT_INTERNSHIP",
    label: "Software Development – Internship",
  },
  {
    value: "SOFTWARE_DEVELOPMENT_FULL_TIME",
    label: "Software Development – Full-time",
  },
  { value: "ALL_RECRUITERS", label: "All recruiters" },
  { value: "ALL_EXAMINERS", label: "All examiners" },
];

export default function NotificationManagementPortal() {
  const [view, setView] = useState<View>("COMPOSE");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [groups, setGroups] = useState<NotificationAudienceGroup[]>([]);
  const [priority, setPriority] = useState<NotificationPriority>("NORMAL");
  const [deliveryChannel, setDeliveryChannel] = useState<
    "IN_APP" | "IN_APP_EMAIL"
  >("IN_APP_EMAIL");
  const [actionUrl, setActionUrl] = useState("");
  const [search, setSearch] = useState("");
  const [directory, setDirectory] = useState<NotificationDirectoryUser[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<
    NotificationDirectoryUser[]
  >([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [sentItems, setSentItems] = useState<NotificationSentItem[]>([]);
  const [sentLoading, setSentLoading] = useState(false);
  const [selectedNotification, setSelectedNotification] =
    useState<NotificationSentItem | null>(null);
  const [recipients, setRecipients] = useState<NotificationRecipientItem[]>([]);
  const [recipientTotal, setRecipientTotal] = useState(0);
  const [recipientLoading, setRecipientLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!success) return;

    const timeoutId = window.setTimeout(() => {
      setSuccess("");
    }, 10000);

    return () => window.clearTimeout(timeoutId);
  }, [success]);

  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    setError("");
    try {
      const result = await getNotificationRecipientDirectory({
        search: search.trim() || undefined,
      });
      setDirectory(result);
    } catch {
      setError("Unable to load the recipient directory.");
    } finally {
      setDirectoryLoading(false);
    }
  }, [search]);

  const loadSent = useCallback(async () => {
    setSentLoading(true);
    setError("");
    try {
      setSentItems(await getSentNotifications({ page: 1, pageSize: 50 }));
    } catch {
      setError("Unable to load sent notifications.");
    } finally {
      setSentLoading(false);
    }
  }, []);

  const loadRecipients = useCallback(
    async (notification: NotificationSentItem) => {
      setSelectedNotification(notification);
      setRecipientLoading(true);
      setError("");
      try {
        const result = await getNotificationRecipients(notification.id, {
          page: 1,
          pageSize: 100,
        });
        setRecipients(result.items);
        setRecipientTotal(result.total);
        setView("REPORT");
      } catch {
        setError("Unable to load the recipient report.");
      } finally {
        setRecipientLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (view === "SENT") void loadSent();
  }, [view, loadSent]);

  const toggleGroup = (group: NotificationAudienceGroup) => {
    setGroups((current) =>
      current.includes(group)
        ? current.filter((item) => item !== group)
        : [...current, group],
    );
  };

  const toggleUser = (person: NotificationDirectoryUser) => {
    setSelectedUsers((current) =>
      current.some((item) => item.user_id === person.user_id)
        ? current.filter((item) => item.user_id !== person.user_id)
        : [...current, person],
    );
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim() || !message.trim()) {
      setError("Enter both a notification title and message.");
      return;
    }
    if (groups.length === 0 && selectedUsers.length === 0) {
      setError("Select at least one audience group or individual recipient.");
      return;
    }

    setBusy(true);
    try {
      const result = await createNotification({
        title: title.trim(),
        message: message.trim(),
        recipient_groups: groups,
        recipient_user_ids: selectedUsers.map((person) => person.user_id),
        priority,
        delivery_channel: deliveryChannel,
        action_url: actionUrl.trim() || null,
      });

      setSuccess(
        `Notification sent successfully! ${result.recipient_count} recipient(s) notified.` +
          (deliveryChannel === "IN_APP_EMAIL"
            ? ` ${result.email_queued_count} email delivery record(s) queued; email sending is not yet connected.`
            : ""),
      );
      setTitle("");
      setMessage("");
      setGroups([]);
      setSelectedUsers([]);
      setActionUrl("");
      setPriority("NORMAL");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create notification.",
      );
    } finally {
      setBusy(false);
    }
  };

  const tabs: { value: View; label: string }[] = [
    { value: "COMPOSE", label: "Compose" },
    { value: "SENT", label: "Sent history" },
    { value: "REPORT", label: "Recipient report" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-400" />
            Notification Management
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Create and review placement-cell notifications.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setError("");
                setSuccess("");
                setView(tab.value);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                view === tab.value
                  ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                  : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {view === "COMPOSE" && (
        <form
          onSubmit={handleSend}
          className="grid grid-cols-1 xl:grid-cols-3 gap-5"
        >
          <div className="xl:col-span-2 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">
              Compose notification
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Title</label>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                placeholder="Notification title"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Message
              </label>
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={7}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                placeholder="Write the notification message..."
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Action URL (optional)
              </label>
              <input
                type="url"
                value={actionUrl}
                onChange={(event) => setActionUrl(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                placeholder="https://..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(event) =>
                    setPriority(event.target.value as NotificationPriority)
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="IMPORTANT">Important</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Delivery channel
                </label>
                <select
                  value={deliveryChannel}
                  onChange={(event) =>
                    setDeliveryChannel(
                      event.target.value as "IN_APP" | "IN_APP_EMAIL",
                    )
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="IN_APP_EMAIL">In-app + email queue</option>
                  <option value="IN_APP">In-app only</option>
                </select>
              </div>
            </div>

            <p className="text-[11px] text-amber-300/80">
              Email delivery is currently queued for future integration.
              Selecting the email option does not send an email yet.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {busy ? (
                  <LoaderCircle className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {busy ? "Creating..." : "Create notification"}
              </button>
              {success && (
                <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {success}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-indigo-400" />
                Audience groups
              </h3>
              <div className="space-y-2">
                {GROUPS.map((group) => (
                  <label
                    key={group.value}
                    className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={groups.includes(group.value)}
                      onChange={() => toggleGroup(group.value)}
                      className="mt-0.5 accent-indigo-500"
                    />
                    {group.label}
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <h3 className="text-sm font-bold text-white">
                Individual recipients
              </h3>
              <div className="flex gap-2">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void loadDirectory();
                    }
                  }}
                  placeholder="Search name or email"
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => void loadDirectory()}
                  disabled={directoryLoading}
                  className="rounded-lg border border-slate-700 px-2 text-slate-300 hover:text-white"
                  aria-label="Search recipients"
                >
                  {directoryLoading ? (
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </button>
              </div>
              <div className="max-h-52 overflow-y-auto space-y-1">
                {directory.map((person) => {
                  const selected = selectedUsers.some(
                    (item) => item.user_id === person.user_id,
                  );
                  return (
                    <label
                      key={person.user_id}
                      className="flex items-start gap-2 rounded-lg p-2 hover:bg-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleUser(person)}
                        className="mt-1 accent-indigo-500"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs text-slate-200">
                          {person.full_name}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {person.roles.join(", ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
                {!directoryLoading && directory.length === 0 && (
                  <p className="text-[11px] text-slate-500">
                    Search for approved, active recipients.
                  </p>
                )}
              </div>
              {selectedUsers.length > 0 && (
                <div className="border-t border-slate-800 pt-2">
                  <p className="text-[10px] text-indigo-300 mb-1">
                    {selectedUsers.length} individual recipient(s) selected
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedUsers.map((person) => (
                      <button
                        key={person.user_id}
                        type="button"
                        onClick={() => toggleUser(person)}
                        className="rounded-full bg-indigo-500/15 px-2 py-1 text-[10px] text-indigo-200"
                        title="Remove recipient"
                      >
                        {person.full_name} ×
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </form>
      )}

      {view === "SENT" && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white">Sent notifications</h3>
            <button
              type="button"
              onClick={() => void loadSent()}
              className="text-xs text-indigo-300 hover:text-white flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {sentLoading ? (
            <div className="p-8 flex justify-center text-slate-400">
              <LoaderCircle className="w-5 h-5 animate-spin" />
            </div>
          ) : sentItems.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No sent notifications found.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {sentItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {new Date(item.created_at).toLocaleString()} ·{" "}
                      {item.priority} · {item.recipient_count} recipients
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Email queue: {item.email_queued_count} queued ·{" "}
                      {item.email_sent_count} sent · {item.email_failed_count}{" "}
                      failed
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRecipients(item)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-indigo-300 hover:text-white"
                  >
                    View recipients
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {view === "REPORT" && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Recipient report</h3>
              <p className="text-xs text-slate-400 mt-1">
                {selectedNotification?.title ||
                  "Select a notification from sent history"}
                {selectedNotification ? ` · ${recipientTotal} recipients` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("SENT")}
              className="text-xs text-indigo-300 hover:text-white"
            >
              Back to sent history
            </button>
          </div>
          {recipientLoading ? (
            <div className="p-8 flex justify-center text-slate-400">
              <LoaderCircle className="w-5 h-5 animate-spin" />
            </div>
          ) : recipients.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No recipient records to display.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 text-slate-400">
                  <tr>
                    <th className="p-3 font-semibold">Recipient</th>
                    <th className="p-3 font-semibold">In-app status</th>
                    <th className="p-3 font-semibold">Email queue status</th>
                    <th className="p-3 font-semibold">Attempts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {recipients.map((recipient) => (
                    <tr key={recipient.user_id} className="text-slate-300">
                      <td className="p-3">{recipient.full_name}</td>
                      <td className="p-3">
                        {recipient.is_read ? (
                          <span className="text-emerald-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Read
                          </span>
                        ) : (
                          <span className="text-amber-300 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Unread
                          </span>
                        )}
                        {recipient.read_at && (
                          <span className="block text-[10px] text-slate-500 mt-1">
                            {new Date(recipient.read_at).toLocaleString()}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {recipient.email_status || "Not queued"}
                        </span>
                      </td>
                      <td className="p-3 tabular-nums">
                        {recipient.email_attempt_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {recipientTotal > recipients.length && (
            <p className="p-3 text-[11px] text-slate-500 border-t border-slate-800">
              Showing {recipients.length} of {recipientTotal} recipients.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
