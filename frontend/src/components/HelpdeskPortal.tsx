import React from "react";
import {
  AlertTriangle,
  Plus,
  Send,
} from "lucide-react";
import type { HelpdeskTicketRecord } from "../types/portal";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function HelpdeskPortal({ ctx }: { ctx: any }) {
  const {
    user,
    fullName,
    helpdeskTickets,
    setHelpdeskTickets,
    hdFilterStatus,
    setHdFilterStatus,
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
          const visibleTickets = helpdeskTickets
            .filter((t: HelpdeskTicketRecord) =>
              isStaff ? true : t.raisedByEmail.toLowerCase() === user.email.toLowerCase()
            )
            .filter((t: HelpdeskTicketRecord) => (hdFilterStatus === "ALL" ? true : t.status === hdFilterStatus));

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
          };

          const handleAddReply = (ticketId: string) => {
            const draft = (hdReplyDrafts[ticketId] || "").trim();
            if (!draft) return;
            setHelpdeskTickets((prev: HelpdeskTicketRecord[]) =>
              prev.map((t: HelpdeskTicketRecord) =>
                t.id === ticketId
                  ? {
                      ...t,
                      status: t.status === "OPEN" ? "IN_PROGRESS" : t.status,
                      comments: [
                        ...(t.comments || []),
                        {
                          author: user.name || user.email,
                          role: user.role,
                          text: draft,
                          createdAt: new Date().toISOString(),
                        },
                      ],
                    }
                  : t
              )
            );
            setHdReplyDrafts((prev: Record<string, string>) => ({ ...prev, [ticketId]: "" }));
          };

          const handleEscalateTicket = (ticketId: string) => {
            setHelpdeskTickets((prev: HelpdeskTicketRecord[]) =>
              prev.map((t: HelpdeskTicketRecord) =>
                t.id === ticketId
                  ? {
                      ...t,
                      status: "ESCALATED",
                      priority: "URGENT",
                      escalationCount: (t.escalationCount || 0) + 1,
                    }
                  : t
              )
            );
          };

          const handleResolveTicket = (ticketId: string) => {
            setHelpdeskTickets((prev: HelpdeskTicketRecord[]) =>
              prev.map((t: HelpdeskTicketRecord) =>
                t.id === ticketId
                  ? {
                      ...t,
                      status: "RESOLVED",
                      assignedTo: t.assignedTo || user.email,
                    }
                  : t
              )
            );
          };

          return (
            <div className="space-y-6">
              <div className="bg-white border border-line rounded-2xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-ink flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-maroon-700" />
                      Placement &amp; Training Helpdesk Desk
                    </h2>
                    <p className="text-xs text-muted mt-1">
                      Raise support queries, track coordinator resolutions, and sync ticket threads directly to PostgreSQL.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#efecea] text-ink-2 font-semibold">
                      Total: {visibleTickets.length}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-warning-bg text-warning border border-[#f1d9a8] font-semibold">
                      Open/Active: {visibleTickets.filter((t: HelpdeskTicketRecord) => t.status !== "RESOLVED" && t.status !== "CLOSED").length}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleCreateTicket} className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-surface-2 p-4 rounded-xl border border-line">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                      Category
                    </label>
                    <select
                      value={hdCategory}
                      onChange={(e) => setHdCategory(e.target.value)}
                      className="w-full bg-white border border-line-strong rounded-lg px-3 py-2 text-xs text-ink"
                    >
                      <option value="PLACEMENT">Placement &amp; Drives</option>
                      <option value="OFFER_VERIFICATION">Offer Letter Verification</option>
                      <option value="TRAINING">Training &amp; Activity Points</option>
                      <option value="EVALUATION">1-on-1 Viva &amp; Evaluation</option>
                      <option value="TECHNICAL">Portal Technical Issue</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                      Priority
                    </label>
                    <select
                      value={hdPriority}
                      onChange={(e) => setHdPriority(e.target.value as "LOW" | "MEDIUM" | "HIGH" | "URGENT")}
                      className="w-full bg-white border border-line-strong rounded-lg px-3 py-2 text-xs text-ink"
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={hdSubject}
                      onChange={(e) => setHdSubject(e.target.value)}
                      placeholder="e.g., Requesting CGPA verification update before shortlist freeze"
                      className="w-full bg-white border border-line-strong rounded-lg px-3 py-2 text-xs text-ink"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
                      Detailed Description
                    </label>
                    <input
                      type="text"
                      required
                      value={hdDescription}
                      onChange={(e) => setHdDescription(e.target.value)}
                      placeholder="Include roll number, drive code, or slot ID for faster resolution..."
                      className="w-full bg-white border border-line-strong rounded-lg px-3 py-2 text-xs text-ink"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full px-4 py-2 rounded-lg bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Raise Ticket
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-line rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-ink">
                    {isStaff ? "All Support Tickets Queue" : "My Support Tickets"}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {["ALL", "OPEN", "IN_PROGRESS", "ESCALATED", "RESOLVED"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setHdFilterStatus(st)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                          hdFilterStatus === st
                            ? "bg-maroon-700 text-white"
                            : "bg-[#efecea] text-muted hover:text-ink"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {visibleTickets.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-dashed border-line text-xs text-muted">
                    No helpdesk tickets match the selected filter.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {visibleTickets.map((ticket: HelpdeskTicketRecord) => (
                      <div
                        key={ticket.id}
                        className="p-4 rounded-xl bg-surface-2 border border-line space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-bold text-maroon-700">
                                {ticket.ticketNumber}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#efecea] text-ink-2 text-[10px] font-semibold">
                                {ticket.category}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  ticket.priority === "URGENT" || ticket.priority === "HIGH"
                                    ? "bg-danger-bg text-danger"
                                    : "bg-[#efecea] text-ink-2"
                                }`}
                              >
                                {ticket.priority}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  ticket.status === "RESOLVED"
                                    ? "bg-success-bg text-success"
                                    : ticket.status === "ESCALATED"
                                    ? "bg-warning-bg text-warning"
                                    : "bg-maroon-50 text-maroon-700"
                                }`}
                              >
                                {ticket.status}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-ink mt-1.5">{ticket.subject}</h4>
                            <p className="text-xs text-ink-2 mt-1">{ticket.description}</p>
                            <p className="text-[11px] text-faint mt-1">
                              Raised by {ticket.raisedByName} ({ticket.raisedByEmail}) • Escalations: {ticket.escalationCount || 0}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {ticket.status !== "RESOLVED" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEscalateTicket(ticket.id)}
                                  className="px-2.5 py-1 rounded-lg bg-warning-bg hover:bg-warning-bg text-warning border border-[#f1d9a8] text-[11px] font-semibold"
                                >
                                  Escalate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResolveTicket(ticket.id)}
                                  className="px-2.5 py-1 rounded-lg bg-success-bg hover:bg-success-bg text-success border border-[#bfe0cd] text-[11px] font-semibold"
                                >
                                  Mark Resolved
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {(ticket.comments || []).length > 0 && (
                          <div className="pl-3 border-l-2 border-line space-y-2">
                            {ticket.comments.map((c: HelpdeskTicketRecord["comments"][number], idx: number) => (
                              <div key={idx} className="text-xs bg-white rounded-lg p-2.5">
                                <span className="font-semibold text-maroon-700">{c.author}</span>{" "}
                                <span className="text-[10px] text-faint">({c.role})</span>
                                <p className="text-ink-2 mt-0.5">{c.text}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {ticket.status !== "RESOLVED" && (
                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={hdReplyDrafts[ticket.id] || ""}
                              onChange={(e) =>
                                setHdReplyDrafts((prev: Record<string, string>) => ({ ...prev, [ticket.id]: e.target.value }))
                              }
                              placeholder="Write an update or coordinator note..."
                              className="flex-1 bg-white border border-line-strong rounded-lg px-3 py-1.5 text-xs text-ink"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddReply(ticket.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink text-xs font-semibold flex items-center gap-1.5"
                            >
                              <Send className="w-3 h-3" />
                              Reply
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
}
