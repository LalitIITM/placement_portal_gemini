import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import {
  createNotification,
  getNotificationRecipientDirectory,
  getNotificationRecipients,
  getSentNotifications,
} from "../services/notificationService";
import { formatDateTime, humanize } from "../utils/statusLabels";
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
  { value: "DS_INTERNSHIP", label: "Data Science, Internship" },
  { value: "DS_FULL_TIME", label: "Data Science, Full-time" },
  {
    value: "SOFTWARE_DEVELOPMENT_INTERNSHIP",
    label: "Software Development, Internship",
  },
  {
    value: "SOFTWARE_DEVELOPMENT_FULL_TIME",
    label: "Software Development, Full-time",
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
        delivery_channel: "IN_APP",
        action_url: actionUrl.trim() || null,
      });

      setSuccess(
        `Sent to ${result.recipient_count} ${result.recipient_count === 1 ? "person" : "people"}.`,
      );
      setTitle("");
      setMessage("");
      setGroups([]);
      setSelectedUsers([]);
      setActionUrl("");
      setPriority("NORMAL");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The notification could not be sent.",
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
      <div className="tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={view === tab.value}
            onClick={() => {
              setError("");
              setSuccess("");
              setView(tab.value);
            }}
            className={`tab${view === tab.value ? " active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-danger">
          {error}
        </div>
      )}

      {view === "COMPOSE" && (
        <form
          onSubmit={handleSend}
          className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start"
        >
          <div className="xl:col-span-2 card card-body stack">
            <h3 className="text-[15px] font-semibold text-ink">
              New notification
            </h3>

            <div>
              <label className="label block mb-1.5">Title</label>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                className="input"
                placeholder="Mock interviews start on Monday"
              />
            </div>

            <div>
              <label className="label block mb-1.5">
                Message
              </label>
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={7}
                required
                className="textarea"
                placeholder="What people need to know or do"
              />
            </div>

            <div>
              <label className="label block mb-1.5">
                Link (optional)
              </label>
              <input
                type="url"
                value={actionUrl}
                onChange={(event) => setActionUrl(event.target.value)}
                className="input"
                placeholder="https://..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label block mb-1.5">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(event) =>
                    setPriority(event.target.value as NotificationPriority)
                  }
                  className="select"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="IMPORTANT">Important</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>

            <p className="hint">
              People see this in the portal. Email is not connected yet.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="btn btn-primary"
              >
                {busy ? (
                  <LoaderCircle className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {busy ? "Sending..." : "Send"}
              </button>
              {success && (
                <span className="inline-flex items-center gap-2 text-sm font-medium text-success">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {success}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <section className="card card-body">
              <h3 className="text-[15px] font-semibold text-ink flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-maroon-700" />
                Audience groups
              </h3>
              <div className="space-y-2">
                {GROUPS.map((group) => (
                  <label
                    key={group.value}
                    className="flex items-start gap-2 text-[13px] text-ink-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={groups.includes(group.value)}
                      onChange={() => toggleGroup(group.value)}
                      className="mt-0.5 accent-maroon-700"
                    />
                    {group.label}
                  </label>
                ))}
              </div>
            </section>

            <section className="card card-body space-y-3">
              <h3 className="text-[15px] font-semibold text-ink">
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
                  className="input min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => void loadDirectory()}
                  disabled={directoryLoading}
                  className="btn btn-secondary"
                  aria-label="Search recipients"
                >
                  {directoryLoading ? (
                    <LoaderCircle className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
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
                      className="flex items-start gap-2 rounded-lg p-2 hover:bg-[#efecea] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleUser(person)}
                        className="mt-1 accent-maroon-700"
                      />
                      <span className="min-w-0">
                        <span className="block text-[13px] text-ink">
                          {person.full_name}
                        </span>
                        <span className="block text-[12px] text-muted">
                          {person.roles.map(humanize).join(", ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
                {!directoryLoading && directory.length === 0 && (
                  <p className="text-[12.5px] text-muted">
                    Search for approved, active recipients.
                  </p>
                )}
              </div>
              {selectedUsers.length > 0 && (
                <div className="border-t border-line pt-2">
                  <p className="text-[12px] text-muted mb-1.5">
                    {selectedUsers.length} selected
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedUsers.map((person) => (
                      <button
                        key={person.user_id}
                        type="button"
                        onClick={() => toggleUser(person)}
                        className="chip"
                        title="Remove recipient"
                      >
                        {person.full_name}
                        <X className="w-3 h-3" />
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
        <section className="card">
          <div className="flex items-center justify-between p-4 border-b border-line">
            <h3 className="text-[15px] font-semibold text-ink">Sent notifications</h3>
            <button
              type="button"
              onClick={() => void loadSent()}
              className="btn btn-ghost btn-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {sentLoading ? (
            <div className="p-8 flex justify-center text-muted">
              <LoaderCircle className="w-5 h-5 animate-spin" />
            </div>
          ) : sentItems.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-muted">
              No sent notifications found.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {sentItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="row wrap gap-sm text-[14px] font-semibold text-ink">
                      {item.title}
                      {item.priority !== "NORMAL" && (
                        <span className={item.priority === "URGENT" ? "badge badge-danger" : "badge badge-warning"}>
                          {humanize(item.priority)}
                        </span>
                      )}
                    </p>
                    <p className="text-[12.5px] text-muted mt-1">
                      {formatDateTime(item.created_at)} · {item.recipient_count}{" "}
                      {item.recipient_count === 1 ? "recipient" : "recipients"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRecipients(item)}
                    className="btn btn-secondary btn-sm"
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
        <section className="card">
          <div className="p-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Recipient report</h3>
              <p className="text-xs text-muted mt-1">
                {selectedNotification?.title ||
                  "Select a notification from sent history"}
                {selectedNotification ? ` · ${recipientTotal} recipients` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("SENT")}
              className="btn btn-ghost btn-sm"
            >
              Back to sent history
            </button>
          </div>
          {recipientLoading ? (
            <div className="p-8 flex justify-center text-muted">
              <LoaderCircle className="w-5 h-5 animate-spin" />
            </div>
          ) : recipients.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-muted">
              No recipient records to display.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Recipient</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recipients.map((recipient) => (
                    <tr key={recipient.user_id} className="text-ink-2">
                      <td>{recipient.full_name}</td>
                      <td>
                        {recipient.is_read ? (
                          <span className="badge badge-success">Read
                          </span>
                        ) : (
                          <span className="badge">Unread
                          </span>
                        )}
                        {recipient.read_at && (
                          <span className="block text-[12px] text-muted mt-1">
                            {formatDateTime(recipient.read_at)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {recipientTotal > recipients.length && (
            <p className="p-3 text-[12.5px] text-muted border-t border-line">
              Showing {recipients.length} of {recipientTotal} recipients.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
