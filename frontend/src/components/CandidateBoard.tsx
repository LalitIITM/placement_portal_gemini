import { useState, type DragEvent } from "react";
import { UserX } from "lucide-react";
import type { AppStatusOption, JobApplicationRecord } from "../types/portal";

type Column = { status: AppStatusOption; label: string };

const COLUMNS: Column[] = [
  { status: "APPLIED", label: "Applied" },
  { status: "SHORTLISTED", label: "Shortlisted" },
  { status: "INTERVIEW_SCHEDULED", label: "Interview" },
  { status: "OFFERED", label: "Offered" },
  { status: "OFFER_ACCEPTED", label: "Accepted" },
];

// Moves a recruiter can make by hand. They follow the backend's application
// transitions (recruitment/status_transitions.py). Offers are issued from the
// interviews and offers page, and only the student can accept one.
const MANUAL_MOVES: Partial<Record<AppStatusOption, AppStatusOption[]>> = {
  APPLIED: ["SHORTLISTED", "INTERVIEW_SCHEDULED", "REJECTED"],
  SHORTLISTED: ["INTERVIEW_SCHEDULED", "REJECTED"],
  INTERVIEW_SCHEDULED: ["REJECTED"],
};

const STATUS_LABEL: Record<AppStatusOption, string> = {
  APPLIED: "Applied",
  SHORTLISTED: "Shortlisted",
  INTERVIEW_SCHEDULED: "Interview",
  OFFERED: "Offered",
  OFFER_ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export function canMove(from: AppStatusOption, to: AppStatusOption) {
  return (MANUAL_MOVES[from] || []).includes(to);
}

type Props = {
  applications: JobApplicationRecord[];
  onMove: (appId: string, next: AppStatusOption) => void;
  onOpenCandidate: (roll: string, name: string) => void;
};

export default function CandidateBoard({ applications, onMove, onOpenCandidate }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<AppStatusOption | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dragged = applications.find((a) => a.id === dragId) || null;
  const closed = applications.filter(
    (a) => a.status === "REJECTED" || a.status === "WITHDRAWN",
  );

  const drop = (target: AppStatusOption) => (event: DragEvent) => {
    event.preventDefault();
    setOverStatus(null);
    const app = applications.find((a) => a.id === event.dataTransfer.getData("text/plain"));
    setDragId(null);
    if (!app || app.status === target) return;
    if (!canMove(app.status, target)) {
      setNotice(
        target === "OFFERED"
          ? "Send offers from Interviews and offers. The card moves here once the offer is issued."
          : target === "OFFER_ACCEPTED"
            ? "Only the student can accept an offer."
            : `${app.studentName} can't move from ${STATUS_LABEL[app.status]} to ${STATUS_LABEL[target]}.`,
      );
      return;
    }
    setNotice(null);
    onMove(app.id, target);
  };

  const allowOver = (target: AppStatusOption) => (event: DragEvent) => {
    if (dragged && canMove(dragged.status, target)) {
      event.preventDefault();
      setOverStatus(target);
    }
  };

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Candidate board</h2>
          <p>
            Drag a card to shortlist, invite to interview or reject. You can also use the
            menu on each card.
          </p>
        </div>
        <span className="badge plain">{applications.length} candidates</span>
      </div>

      <div className="card-body stack-sm">
        {notice && (
          <div className="alert alert-info" role="status">
            {notice}
          </div>
        )}

        <div className="kanban">
          {COLUMNS.map((col) => {
            const cards = applications.filter((a) => a.status === col.status);
            const droppable = dragged ? canMove(dragged.status, col.status) : false;
            return (
              <section
                key={col.status}
                className={`kcol${overStatus === col.status ? " outline-2 outline-maroon-700" : ""}${
                  dragged && !droppable && dragged.status !== col.status ? " opacity-60" : ""
                }`}
                aria-label={`${col.label} column`}
                onDragOver={allowOver(col.status)}
                onDragLeave={() => setOverStatus(null)}
                onDrop={drop(col.status)}
              >
                <div className="kcol-head">
                  {col.label} <span className="count">{cards.length}</span>
                </div>
                {cards.length === 0 && (
                  <p className="text-[12px] text-faint px-1">No candidates</p>
                )}
                {cards.map((app) => {
                  const moves = MANUAL_MOVES[app.status] || [];
                  return (
                    <article
                      key={app.id}
                      className="kcard"
                      draggable={moves.length > 0}
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", app.id);
                        event.dataTransfer.effectAllowed = "move";
                        setDragId(app.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverStatus(null);
                      }}
                      style={{ cursor: moves.length > 0 ? "grab" : "default" }}
                    >
                      <button
                        type="button"
                        className="kcard-name text-left hover:underline"
                        onClick={() => onOpenCandidate(app.studentRoll, app.studentName)}
                      >
                        {app.studentName}
                      </button>
                      <div className="kcard-meta">
                        {app.studentRoll} · CGPA {app.studentCgpa}
                      </div>
                      <div className="kcard-meta mt-1">
                        {app.companyName} · {app.jobTitle}
                      </div>
                      <div className="kcard-foot">
                        <span className={`badge plain ${app.roleType === "FULL_TIME" ? "badge-brand" : "badge-info"}`}>
                          {app.roleType === "FULL_TIME" ? "Full-time" : "Internship"}
                        </span>
                        {moves.length > 0 && (
                          <select
                            aria-label={`Move ${app.studentName}`}
                            className="select h-[28px] w-auto text-[12px] py-0 pl-2"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) onMove(app.id, e.target.value as AppStatusOption);
                            }}
                          >
                            <option value="">Move to</option>
                            {moves.map((m) => (
                              <option key={m} value={m}>
                                {STATUS_LABEL[m]}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>

        <div
          className={`dropzone flex-row justify-center${overStatus === "REJECTED" ? " border-danger text-danger" : ""}`}
          onDragOver={allowOver("REJECTED")}
          onDragLeave={() => setOverStatus(null)}
          onDrop={drop("REJECTED")}
        >
          <UserX />
          <span>
            Drop a card here to reject the application.{" "}
            {closed.length > 0 && (
              <strong className="text-ink-2">
                {closed.length} rejected or withdrawn so far.
              </strong>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
