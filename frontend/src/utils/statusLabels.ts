import type {
  AppStatusOption,
  HelpdeskTicketRecord,
  InterviewStatusOption,
  OfferStatusOption,
} from "../types/portal";

/**
 * One label and one colour per status, for every role.
 *   info = under way, warning = someone has to act, success = done or open,
 *   danger = failed or refused, plain badge = neutral.
 * Attributes such as role, domain or level use "badge plain".
 */
export type StatusBadge = { label: string; cls: string };

export const APP_STATUS: Record<AppStatusOption, StatusBadge> = {
  APPLIED: { label: "Applied", cls: "badge" },
  SHORTLISTED: { label: "Shortlisted", cls: "badge badge-info" },
  INTERVIEW_SCHEDULED: { label: "Interview scheduled", cls: "badge badge-info" },
  OFFERED: { label: "Offer: reply needed", cls: "badge badge-warning" },
  OFFER_ACCEPTED: { label: "Offer accepted", cls: "badge badge-success" },
  REJECTED: { label: "Not selected", cls: "badge badge-danger" },
  WITHDRAWN: { label: "Withdrawn", cls: "badge" },
};

export const INTERVIEW_STATUS: Record<InterviewStatusOption, StatusBadge> = {
  SCHEDULED: { label: "Scheduled", cls: "badge badge-info" },
  CONFIRMED: { label: "Confirmed", cls: "badge badge-info" },
  PASSED: { label: "Passed", cls: "badge badge-success" },
  FAILED: { label: "Not selected", cls: "badge badge-danger" },
};

export const OFFER_STATUS: Record<OfferStatusOption, StatusBadge> = {
  ISSUED: { label: "Awaiting reply", cls: "badge badge-warning" },
  ACCEPTED: { label: "Accepted", cls: "badge badge-success" },
  DECLINED: { label: "Declined", cls: "badge" },
};

export const TICKET_STATUS: Record<HelpdeskTicketRecord["status"], StatusBadge> = {
  OPEN: { label: "Waiting for a reply", cls: "badge badge-warning" },
  ASSIGNED: { label: "Assigned", cls: "badge badge-info" },
  IN_PROGRESS: { label: "In progress", cls: "badge badge-info" },
  ESCALATED: { label: "Escalated", cls: "badge badge-danger" },
  RESOLVED: { label: "Resolved", cls: "badge badge-success" },
  CLOSED: { label: "Closed", cls: "badge" },
};

export const EVIDENCE_STATUS: Record<string, StatusBadge> = {
  PENDING_COORDINATOR: { label: "In review", cls: "badge badge-warning" },
  APPROVED: { label: "Approved", cls: "badge badge-success" },
  REJECTED: { label: "Rejected", cls: "badge badge-danger" },
};

const WORDS: Record<string, string> = {
  BS_DATA_SCIENCE: "BS Data Science",
  BS_ELECTRONIC_SYSTEMS: "BS Electronic Systems",
  BS_AEROSPACE: "BS Aerospace",
  BS_DATA_SCIENCE_MANAGEMENT: "BS Data Science and Management",
  BSC: "BSc",
  BS: "BS",
  FULL_TIME: "Full-time",
  MNC_ENTERPRISE: "MNC or enterprise",
  CONSULTING_ANALYTICS: "Consulting or analytics",
  RESEARCH_PSU: "Research or PSU",
  ONSITE: "On-site",
  BOTH: "Both",
  IITM_FACULTY: "IITM faculty",
  IITM_RESEARCH_TA: "IITM researcher or TA",
  IITM_ALUMNI: "IITM alumni",
};

/** Turns a stored code such as GOOD_STANDING into words. */
export function humanize(value: unknown): string {
  const t = String(value ?? "").trim();
  if (!t) return "";
  if (WORDS[t]) return WORDS[t];
  if (!/^[A-Z0-9_]+$/.test(t)) return t;
  const words = t.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatDate(value: unknown): string {
  const t = String(value ?? "").trim();
  if (!t) return "";
  // Only parse ISO values: "05/12/2026" would be read month first.
  if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return t;
  const d = new Date(t.length === 10 ? `${t}T00:00:00` : t);
  return Number.isNaN(d.getTime())
    ? t
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: unknown): string {
  const t = String(value ?? "").trim();
  if (!t) return "";
  const d = new Date(t);
  return Number.isNaN(d.getTime())
    ? t
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** "₹ 9.5 LPA" and "₹9.5 LPA" are both in the data; show one form. */
export const formatPay = (value: unknown) => String(value ?? "").replace(/₹\s+/g, "₹");

/** A drive closes at the end of its deadline day. No deadline means it stays open. */
export function isJobClosed(deadline?: string): boolean {
  if (!deadline) return false;
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return false;
  d.setHours(23, 59, 59, 999);
  return d.getTime() < Date.now();
}
