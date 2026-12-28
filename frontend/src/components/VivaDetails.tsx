import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../services/apiClient";
import { formatDate } from "../utils/statusLabels";

type VivaCandidate = {
  userId: string;
  studentName: string;
  studentEmail: string;
  studentRoll: string;
  status: "NOT_BOOKED" | "REQUESTED" | "SCHEDULED" | "COMPLETED";
  date: string | null;
  slotTime: string | null;
  instructor: string | null;
  isPlacementReady: boolean | null;
};

function statusBadge(c: VivaCandidate): [string, string] {
  if (c.status === "REQUESTED") return ["Slot requested", "badge badge-warning"];
  if (c.status === "SCHEDULED") return ["Scheduled", "badge badge-info"];
  if (c.status === "COMPLETED")
    return c.isPlacementReady
      ? ["Placement ready", "badge badge-success"]
      : ["Needs another viva", "badge badge-warning"];
  return ["Not booked", "badge"];
}

/**
 * Students who meet every viva condition. The server decides who is on the list, so Admin and
 * Placement Coordinator see the same one. `syncStatus` reloads it after unsaved marks reach the server.
 */
export default function VivaDetails({ syncStatus }: { syncStatus?: string }) {
  const [rows, setRows] = useState<VivaCandidate[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const res = await apiFetch("/api/v1/portal-state/viva-candidates");
      const data = res.ok ? await res.json() : null;
      if (!isCurrent()) return;
      if (Array.isArray(data)) setRows(data);
      setFailed(!Array.isArray(data));
    } catch {
      if (isCurrent()) setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (syncStatus === "SYNCING") return;
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load, syncStatus]);

  return (
    <section className="card" aria-labelledby="viva-details-title">
      <div className="card-head">
        <div>
          <h2 id="viva-details-title">Viva details</h2>
          <p>Students who have passed all three levels, both Level 3 assessments and their activity points.</p>
        </div>
        {rows && <span className="badge plain">{rows.length} eligible</span>}
      </div>
      {failed && (
        <div className="alert alert-danger" role="alert">
          <span className="grow">Could not load the viva list.</span>
          <button type="button" className="link-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}
      {!rows ? (
        !failed && (
          <div className="empty">
            <p className="text-[12.5px]">Loading...</p>
          </div>
        )
      ) : rows.length === 0 ? (
        <div className="empty">
          <p className="text-[12.5px]">No student is eligible for the viva yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Status</th>
                <th>When</th>
                <th>Examiner</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const [label, cls] = statusBadge(c);
                return (
                  <tr key={c.userId}>
                    <td>
                      <div className="cell-main">{c.studentName}</div>
                      <div className="cell-sub mono">{c.studentRoll}</div>
                    </td>
                    <td>
                      <span className={cls}>{label}</span>
                    </td>
                    <td className="num">
                      {c.date ? formatDate(c.date) : <span className="muted">No date</span>}
                      {c.slotTime && <div className="cell-sub">{c.slotTime}</div>}
                    </td>
                    <td>{c.instructor || <span className="muted">Not assigned</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
