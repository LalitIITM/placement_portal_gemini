import React, { useState } from "react";
import { LifeBuoy, Plus, Send } from "lucide-react";
import type { HelpdeskTicketRecord } from "../types/portal";

type Status = HelpdeskTicketRecord["status"];

const STATUS: Record<Status, { label: string; cls: string }> = {
  OPEN: { label: "Open", cls: "badge badge-warning" },
  ASSIGNED: { label: "Assigned", cls: "badge badge-info" },
  IN_PROGRESS: { label: "In progress", cls: "badge badge-info" },
  ESCALATED: { label: "Escalated", cls: "badge badge-danger" },
  RESOLVED: { label: "Resolved", cls: "badge badge-success" },
  CLOSED: { label: "Closed", cls: "badge" },
};

const CATEGORY: Record<string, string> = {
  PLACEMENT: "Drives",
  OFFER_VERIFICATION: "Offer letters",
  TRAINING: "Training",
  EVALUATION: "Viva",
  TECHNICAL: "Portal issue",
};

const ROLE: Record<string, string> = {
  STUDENT: "student",
  RECRUITER: "recruiter",
  EXAMINER: "examiner",
  PLACEMENT_COORDINATOR: "coordinator",
  ADMIN: "admin",
};

const isDone = (s: Status) => s === "RESOLVED" || s === "CLOSED";

function ago(iso?: string | null) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (mins < 60) return `${mins || 1}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  return days < 14 ? `${days}d` : `${Math.round(days / 7)}w`;
}

function stamp(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function HelpdeskPortal({ ctx }: { ctx: any }) {
  const {
    user,
    fullName,
    helpdeskTickets,
    setHelpdeskTickets,
    hdSubject,
    setHdSubject,
    hdCategory,
    setHdCategory,
    hdPriority,
    setHdPriority,
    hdDescription,
    setHdDescription,
    hdReplyDrafts,
    setHdReplyDrafts,
  } = ctx;

  const isStaff = user.role === "ADMIN" || user.role === "PLACEMENT_COORDINATOR";
  const mine: HelpdeskTicketRecord[] = helpdeskTickets.filter((t: HelpdeskTicketRecord) =>
    isStaff ? true : t.raisedByEmail.toLowerCase() === user.email.toLowerCase(),
  );

  const [filter, setFilter] = useState<"OPEN" | "DONE" | "ALL">("OPEN");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composing, setComposing] = useState<boolean>(!isStaff && mine.length === 0);

  const counts = {
    OPEN: mine.filter((t) => !isDone(t.status)).length,
    DONE: mine.filter((t) => isDone(t.status)).length,
    ALL: mine.length,
  };
  const visible = mine.filter((t) =>
    filter === "ALL" ? true : filter === "OPEN" ? !isDone(t.status) : isDone(t.status),
  );
  const selected = composing
    ? null
    : visible.find((t) => t.id === selectedId) || visible[0] || null;

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hdSubject.trim() || !hdDescription.trim()) return;
    const nowIso = new Date().toISOString();
    const newTicket: HelpdeskTicketRecord = {
      id: `TKT-${Date.now()}`,
      ticketNumber: `HD-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}${Math.floor(10 + Math.random() * 90)}`,
      raisedByEmail: user.email,
      raisedByName: user.name || fullName || user.email.split("@")[0],
      raisedByRole: user.role,
      category: hdCategory,
      priority: hdPriority,
      subject: hdSubject.trim(),
      description: hdDescription.trim(),
      status: "OPEN",
      assignedTo: null,
      escalationCount: 0,
      comments: [],
      createdAt: nowIso,
    };
    setHelpdeskTickets((prev: HelpdeskTicketRecord[]) => [newTicket, ...prev]);
    setHdSubject("");
    setHdDescription("");
    setFilter("OPEN");
    setSelectedId(newTicket.id);
    setComposing(false);
  };

  const updateTicket = (id: string, patch: (t: HelpdeskTicketRecord) => HelpdeskTicketRecord) =>
    setHelpdeskTickets((prev: HelpdeskTicketRecord[]) => prev.map((t) => (t.id === id ? patch(t) : t)));

  const handleAddReply = (ticketId: string, resolve = false) => {
    const draft = (hdReplyDrafts[ticketId] || "").trim();
    if (!draft && !resolve) return;
    updateTicket(ticketId, (t) => ({
      ...t,
      status: resolve ? "RESOLVED" : t.status === "OPEN" && isStaff ? "IN_PROGRESS" : t.status,
      assignedTo: resolve ? t.assignedTo || user.email : t.assignedTo,
      comments: draft
        ? [
            ...(t.comments || []),
            { author: user.name || user.email, role: user.role, text: draft, createdAt: new Date().toISOString() },
          ]
        : t.comments,
    }));
    setHdReplyDrafts((prev: Record<string, string>) => ({ ...prev, [ticketId]: "" }));
  };

  const setStatus = (ticketId: string, status: Status) =>
    updateTicket(ticketId, (t) => ({
      ...t,
      status,
      priority: status === "ESCALATED" ? "URGENT" : t.priority,
      escalationCount: status === "ESCALATED" ? (t.escalationCount || 0) + 1 : t.escalationCount,
      assignedTo: status === "RESOLVED" ? t.assignedTo || user.email : t.assignedTo,
    }));

  return (
    <div className="helpdesk-layout">
      <section className="card self-start">
        <div className="card-head">
          <h2>{isStaff ? "All tickets" : "Your tickets"}</h2>
          {!isStaff && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setComposing(true)}>
              <Plus />
              New ticket
            </button>
          )}
        </div>
        <div className="toolbar">
          <div className="row gap-sm flex-wrap">
            {(
              [
                ["OPEN", "Open"],
                ["DONE", "Resolved"],
                ["ALL", "All"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`chip${filter === key ? " on" : ""}`}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label} <span className="num">{counts[key]}</span>
              </button>
            ))}
          </div>
        </div>
        {visible.length === 0 ? (
          <div className="empty">
            <LifeBuoy />
            <p className="text-[12.5px]">
              {mine.length === 0 ? "No tickets yet." : "Nothing here."}
            </p>
          </div>
        ) : (
          <ul className="list" role="listbox" aria-label="Tickets">
            {visible.map((t) => (
              <li
                key={t.id}
                role="option"
                aria-selected={selected?.id === t.id}
                tabIndex={0}
                className={`list-row items-start cursor-pointer${selected?.id === t.id ? " selected" : ""}`}
                onClick={() => {
                  setSelectedId(t.id);
                  setComposing(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(t.id);
                    setComposing(false);
                  }
                }}
              >
                <div className="grow">
                  <div className="row-between gap-2">
                    <span className="list-title truncate">{t.subject}</span>
                    <span className="text-[11.5px] muted shrink-0">{ago(t.createdAt)}</span>
                  </div>
                  <div className="list-sub mt-1">
                    {isStaff ? `${t.raisedByName} · ` : ""}
                    {CATEGORY[t.category] ?? t.category}
                  </div>
                  <div className="row mt-2 gap-sm">
                    <span className={STATUS[t.status].cls}>{STATUS[t.status].label}</span>
                    {(t.priority === "HIGH" || t.priority === "URGENT") && (
                      <span className="badge badge-danger plain">
                        {t.priority === "URGENT" ? "Urgent" : "High"}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {composing ? (
        <section className="card self-start">
          <div className="card-head">
            <div>
              <h2>New ticket</h2>
              <p>The placement office usually replies within one working day.</p>
            </div>
          </div>
          <form onSubmit={handleCreateTicket} className="card-body stack">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="hd-category">Topic</label>
                <select id="hd-category" className="select" value={hdCategory} onChange={(e) => setHdCategory(e.target.value)}>
                  <option value="PLACEMENT">Drives and applications</option>
                  <option value="OFFER_VERIFICATION">Offer letters</option>
                  <option value="TRAINING">Training and activity points</option>
                  <option value="EVALUATION">Viva and evaluation</option>
                  <option value="TECHNICAL">Problem with the portal</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="hd-priority">How urgent is it?</label>
                <select
                  id="hd-priority"
                  className="select"
                  value={hdPriority}
                  onChange={(e) => setHdPriority(e.target.value as "LOW" | "MEDIUM" | "HIGH" | "URGENT")}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <div className="field full">
                <label htmlFor="hd-subject">Subject</label>
                <input
                  id="hd-subject"
                  name="subject"
                  className="input"
                  required
                  value={hdSubject}
                  onChange={(e) => setHdSubject(e.target.value)}
                  placeholder="Kaggle submission still in review"
                />
              </div>
              <div className="field full">
                <label htmlFor="hd-description">Details</label>
                <textarea
                  id="hd-description"
                  name="description"
                  className="input textarea"
                  required
                  value={hdDescription}
                  onChange={(e) => setHdDescription(e.target.value)}
                  placeholder="Add the drive, activity or slot this is about."
                />
              </div>
            </div>
            <div className="row justify-end">
              {mine.length > 0 && (
                <button type="button" className="btn btn-secondary" onClick={() => setComposing(false)}>
                  Cancel
                </button>
              )}
              <button type="submit" className="btn btn-primary">
                Submit ticket
              </button>
            </div>
          </form>
        </section>
      ) : selected ? (
        <section className="card self-start">
          <div className="card-head">
            <div className="min-w-0">
              <h2>{selected.subject}</h2>
              <p>
                {selected.ticketNumber} · {CATEGORY[selected.category] ?? selected.category}
                {selected.createdAt ? ` · opened ${stamp(selected.createdAt)}` : ""}
              </p>
            </div>
            {isStaff ? (
              <select
                className="select w-[150px] h-8"
                aria-label="Ticket status"
                value={selected.status}
                onChange={(e) => setStatus(selected.id, e.target.value as Status)}
              >
                {(Object.keys(STATUS) as Status[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS[s].label}
                  </option>
                ))}
              </select>
            ) : (
              <span className={STATUS[selected.status].cls}>{STATUS[selected.status].label}</span>
            )}
          </div>
          <div className="card-body">
            <div className="thread">
              <div className={`msg${selected.raisedByEmail.toLowerCase() === user.email.toLowerCase() ? " me" : ""}`}>
                <div className="msg-meta">
                  {selected.raisedByName}
                  {isStaff ? `, ${ROLE[selected.raisedByRole] ?? selected.raisedByRole}` : ""}
                  {selected.createdAt ? ` · ${stamp(selected.createdAt)}` : ""}
                </div>
                {selected.description}
              </div>
              {(selected.comments || []).map((c, idx) => (
                <div key={idx} className={`msg${c.author === (user.name || user.email) ? " me" : ""}`}>
                  <div className="msg-meta">
                    {c.author}, {ROLE[c.role] ?? c.role.toLowerCase()} · {stamp(c.createdAt)}
                  </div>
                  {c.text}
                </div>
              ))}
            </div>
          </div>
          {!isDone(selected.status) ? (
            <div className="card-foot block">
              <textarea
                className="input textarea min-h-[72px]"
                aria-label="Reply"
                placeholder="Write a reply"
                value={hdReplyDrafts[selected.id] || ""}
                onChange={(e) =>
                  setHdReplyDrafts((prev: Record<string, string>) => ({ ...prev, [selected.id]: e.target.value }))
                }
              />
              <div className="row justify-end mt-3 gap-sm">
                {isStaff ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleAddReply(selected.id, true)}>
                    Reply and resolve
                  </button>
                ) : (
                  selected.status !== "ESCALATED" && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(selected.id, "ESCALATED")}>
                      Escalate
                    </button>
                  )
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAddReply(selected.id)}>
                  <Send />
                  Reply
                </button>
              </div>
            </div>
          ) : (
            <div className="card-foot text-[12.5px] muted">
              This ticket is {STATUS[selected.status].label.toLowerCase()}.
              {!isStaff && " Open a new ticket if you still need help."}
            </div>
          )}
        </section>
      ) : (
        <section className="card self-start">
          <div className="empty">
            <LifeBuoy />
            <p className="text-[12.5px]">Pick a ticket to read it.</p>
          </div>
        </section>
      )}
    </div>
  );
}
