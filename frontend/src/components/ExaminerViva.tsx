import { useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Star } from "lucide-react";
import type { ExaminerEvaluationRecord, OneOnOneSlotRecord, RegistrationRequestRecord } from "../types/portal";

type Props = {
  slots: OneOnOneSlotRecord[];
  evaluations: ExaminerEvaluationRecord[];
  registrations: RegistrationRequestRecord[];
  /** The profile loaded for the picked student; an examiner's account list has no academic details. */
  loadedStudent: {
    roll: string;
    cgpa: string;
    activeBacklogs: number;
    programLevel: string;
    targetDomain: string;
    applyingTrack: string;
  } | null;
  selectedSlotId: string;
  onSelectSlot: (slot: OneOnOneSlotRecord) => void;
  skillsets: string;
  setSkillsets: (v: string) => void;
  progRating: number;
  setProgRating: (n: number) => void;
  dsRating: number;
  setDsRating: (n: number) => void;
  commRating: number;
  setCommRating: (n: number) => void;
  isReady: boolean;
  setIsReady: (v: boolean) => void;
  exceptional: boolean;
  setExceptional: (v: boolean) => void;
  remedial: string;
  setRemedial: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  banner: { type: "OK" | "ERR"; text: string } | null;
  onSubmit: (e: React.FormEvent) => void;
};

const LEVEL: Record<string, string> = { FOUNDATION: "Foundation", DIPLOMA: "Diploma", BSC: "BSc", BS: "BS" };
const DOMAIN: Record<string, string> = { DATA_SCIENCE: "Data science", SOFTWARE_DEVELOPMENT: "Software development" };

const rollOf = (email: string) => String(email || "").split("@")[0].trim().toUpperCase();
const initials = (name: string | null) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

function slotDate(slot: OneOnOneSlotRecord) {
  const d = new Date(`${slot.date}T00:00:00`);
  const day = Number.isNaN(d.getTime())
    ? slot.date
    : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  return `${day} · ${slot.slotTime}`;
}

function Rating({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="rating" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? "on" : ""} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

export default function ExaminerViva(p: Props) {
  const [view, setView] = useState<"UP" | "DONE">("UP");
  // Slots nobody has booked yet come back without a student, so they are not sessions.
  const booked = p.slots.filter((s) => s.studentEmail);
  const openCount = p.slots.length - booked.length;
  const upcoming = booked.filter((s) => s.status !== "COMPLETED");
  const done = booked.filter((s) => s.status === "COMPLETED");
  const list = view === "UP" ? upcoming : done;
  const today = new Date().toISOString().slice(0, 10);
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const todays = upcoming.filter((s) => s.date === today);
  const thisWeek = upcoming.filter((s) => s.date >= today && s.date <= weekEnd).length;
  const due = upcoming.filter((s) => s.date < today).length;

  // A session picked under Upcoming must not stay open beside the Done list.
  const selected = list.find((s) => s.id === p.selectedSlotId);
  const reg = selected
    ? p.registrations.find((r) => r.role === "STUDENT" && r.email.toLowerCase() === selected.studentEmail?.toLowerCase())
    : undefined;
  const det =
    selected && p.loadedStudent?.roll === rollOf(selected.studentEmail) ? p.loadedStudent : reg?.studentProfileDetails;
  const pastEval = selected ? p.evaluations.find((e) => e.slotId === selected.id) : undefined;

  return (
    <div className="stack">
      <div className="grid-4">
        <div className="card stat">
          <div className="stat-label">Today</div>
          <div className="stat-value">{todays.length}</div>
          {todays[0] && <div className="stat-meta">Next at {todays[0].slotTime}</div>}
        </div>
        <div className="card stat">
          <div className="stat-label">This week</div>
          <div className="stat-value">{thisWeek}</div>
          {openCount > 0 && (
            <div className="stat-meta">
              {openCount} open {openCount === 1 ? "slot" : "slots"} not booked yet
            </div>
          )}
        </div>
        <div className="card stat">
          <div className="stat-label">Evaluations due</div>
          <div className="stat-value">{due}</div>
          {due > 0 && <div className="stat-meta">Session over, not yet scored</div>}
        </div>
        <div className="card stat">
          <div className="stat-label">Completed</div>
          <div className="stat-value">{done.length}</div>
        </div>
      </div>

      {p.banner && !selected && (
        <div className={`alert ${p.banner.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
          {p.banner.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
          <span>{p.banner.text.replace(/^BRULE-\d+:\s*/, "")}</span>
        </div>
      )}

      <div className="helpdesk-layout">
        <section className="card self-start">
          <div className="card-head">
            <h2>Sessions</h2>
            <div className="segmented">
              <button type="button" className={view === "UP" ? "on" : ""} onClick={() => setView("UP")}>
                Upcoming
              </button>
              <button type="button" className={view === "DONE" ? "on" : ""} onClick={() => setView("DONE")}>
                Done
              </button>
            </div>
          </div>
          {list.length === 0 ? (
            <div className="empty">
              <CalendarClock />
              <p className="text-[12.5px]">
                {view === "UP" ? "No vivas booked with you yet. The coordinator allots them." : "No completed vivas yet."}
              </p>
            </div>
          ) : (
            <ul className="list">
              {list.map((slot) => (
                <li key={slot.id}>
                  <button
                    type="button"
                    className={`list-row w-full text-left${slot.id === p.selectedSlotId ? " selected" : ""}`}
                    onClick={() => p.onSelectSlot(slot)}
                  >
                    <span className="avatar">{initials(slot.studentName)}</span>
                    <div className="grow min-w-0">
                      <div className="list-title">{slot.studentName}</div>
                      <div className="list-sub">{slotDate(slot)}</div>
                    </div>
                    {slot.status !== "COMPLETED" && slot.date < today && <span className="badge badge-warning plain">Due</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!selected ? (
          <section className="card">
            <div className="empty">
              <h3>Pick a session</h3>
              <p className="text-[12.5px]">The student's record and the scoring form open here.</p>
            </div>
          </section>
        ) : (
          <div className="stack">
            <section className="card">
              <div className="detail-head">
                <span className="avatar avatar-lg">{initials(selected.studentName)}</span>
                <div className="grow min-w-0">
                  <h2>{selected.studentName}</h2>
                  <div className="text-[13px] muted">
                    {[rollOf(selected.studentEmail), det && LEVEL[det.programLevel], det && DOMAIN[det.targetDomain], det && (det.applyingTrack === "FULL_TIME" ? "full-time track" : "internship track")]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </div>
              <div className="card-body">
                <dl className="kv" style={{ gridTemplateColumns: "120px 1fr" }}>
                  <dt>When</dt>
                  <dd>{slotDate(selected)}</dd>
                  <dt>CGPA</dt>
                  <dd>{det?.cgpa || "Not given"}</dd>
                  <dt>Active backlogs</dt>
                  <dd>{det?.activeBacklogs ?? "Not given"}</dd>
                </dl>
              </div>
            </section>

            {selected.status === "COMPLETED" ? (
              <section className="card">
                <div className="card-head">
                  <div>
                    <h2>Evaluation</h2>
                    <p>Submitted. Ask the coordinator if it has to change.</p>
                  </div>
                  <span className={selected.isPlacementReady ? "badge badge-success" : "badge badge-warning"}>
                    {selected.isPlacementReady ? "Placement ready" : "Needs another viva"}
                  </span>
                </div>
                <div className="card-body">
                  <dl className="kv" style={{ gridTemplateColumns: "120px 1fr" }}>
                    <dt>Programming</dt>
                    <dd>{selected.programmingRating ?? "-"} of 5</dd>
                    <dt>Data science</dt>
                    <dd>{selected.dataScienceRating ?? "-"} of 5</dd>
                    <dt>Communication</dt>
                    <dd>{selected.communicationRating ?? "-"} of 5</dd>
                    <dt>Skills you saw</dt>
                    <dd>{pastEval?.skillsets.join(", ") || "None listed"}</dd>
                    <dt>Remarks</dt>
                    <dd>{selected.instructorFeedback || pastEval?.notes || "None"}</dd>
                    {(selected.remedialTasks?.length ?? 0) > 0 && (
                      <>
                        <dt>To work on</dt>
                        <dd>{selected.remedialTasks?.join(", ")}</dd>
                      </>
                    )}
                  </dl>
                </div>
              </section>
            ) : (
            <form className="card" onSubmit={p.onSubmit}>
              <div className="card-head">
                <div>
                  <h2>Evaluation</h2>
                  <p>The student and recruiters see your ratings and remarks.</p>
                </div>
              </div>
              <div className="card-body stack">
                {p.banner && (
                  <div className={`alert ${p.banner.type === "OK" ? "alert-success" : "alert-danger"}`} role="status">
                    {p.banner.type === "OK" ? <CheckCircle2 /> : <AlertTriangle />}
                    <span>{p.banner.text.replace(/^BRULE-\d+:\s*/, "")}</span>
                  </div>
                )}
                <table className="table">
                  <thead>
                    <tr>
                      <th>Skill</th>
                      <th>Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <div className="cell-main">Programming</div>
                        <div className="cell-sub">Writing and reading code</div>
                      </td>
                      <td>
                        <Rating label="Programming" value={p.progRating} onChange={p.setProgRating} />
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <div className="cell-main">Data science</div>
                        <div className="cell-sub">Statistics, ML concepts, evaluation</div>
                      </td>
                      <td>
                        <Rating label="Data science" value={p.dsRating} onChange={p.setDsRating} />
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <div className="cell-main">Communication</div>
                        <div className="cell-sub">Clarity and structure of answers</div>
                      </td>
                      <td>
                        <Rating label="Communication" value={p.commRating} onChange={p.setCommRating} />
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div className="form-grid">
                  <div className="field full">
                    <label htmlFor="ev-skills">Skills you saw</label>
                    <input id="ev-skills" className="input" value={p.skillsets} onChange={(e) => p.setSkillsets(e.target.value)} placeholder="Python, SQL, machine learning" />
                    <span className="hint">Separate with commas.</span>
                  </div>
                  <div className="field full">
                    <label htmlFor="ev-notes">Remarks</label>
                    <textarea id="ev-notes" className="input textarea" value={p.notes} onChange={(e) => p.setNotes(e.target.value)} placeholder="What went well and what to work on" />
                  </div>
                  <div className="field">
                    <span className="label">Placement readiness</span>
                    <div className="segmented self-start">
                      <button type="button" className={p.isReady ? "on" : ""} onClick={() => p.setIsReady(true)}>
                        Ready
                      </button>
                      <button type="button" className={!p.isReady ? "on" : ""} onClick={() => p.setIsReady(false)}>
                        Not ready
                      </button>
                    </div>
                  </div>
                  <div className="field justify-end">
                    <label className="check">
                      <input type="checkbox" checked={p.exceptional} onChange={(e) => p.setExceptional(e.target.checked)} />
                      <Star className="w-3.5 h-3.5 text-[#8f6a0a]" />
                      Exceptional performance
                    </label>
                  </div>
                  {!p.isReady && (
                    <div className="field full">
                      <label htmlFor="ev-remedial">What the student should work on</label>
                      <textarea
                        id="ev-remedial"
                        className="input textarea"
                        rows={3}
                        required
                        value={p.remedial}
                        onChange={(e) => p.setRemedial(e.target.value)}
                        placeholder="One task per line"
                      />
                      <span className="hint">Required when the student is not ready. They see this list.</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="card-foot justify-end">
                <button type="submit" className="btn btn-primary">
                  Submit evaluation
                </button>
              </div>
            </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
