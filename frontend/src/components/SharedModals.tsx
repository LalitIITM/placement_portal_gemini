import { ExternalLink, X } from "lucide-react";
import { ACTIVITY_CATALOG } from "../data/seedCatalog";
import { EVIDENCE_STATUS, formatDate } from "../utils/statusLabels";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function SharedModals({ ctx }: { ctx: any }) {
  const { previewSubmission: sub, setPreviewSubmission, driveDocPreview, setDriveDocPreview } = ctx;
  const activity = sub && ACTIVITY_CATALOG.find((a) => a.id === sub.activityId);
  const status = sub && EVIDENCE_STATUS[sub.reviewStatus];
  const rows: Array<[string, string]> = sub
    ? ([
        ["Student", sub.studentName],
        ["Email", sub.studentEmail],
        ["File", sub.evidenceFileName],
        ["Size", sub.evidenceFileSize],
        ["Completed", sub.completedDate ? formatDate(sub.completedDate) : ""],
        ["Reviewer note", sub.reviewerNote],
      ] as Array<[string, unknown]>)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => [k, String(v)])
    : [];

  return (
    <>
      {sub && (
        <div className="modal-backdrop open" role="dialog" aria-modal="true" aria-label="Activity evidence">
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2>{activity?.title.replace(/\s+—\s+/g, ": ") || "Activity evidence"}</h2>
                {activity && (
                  <p>
                    {activity.points} point{activity.points === 1 ? "" : "s"}
                  </p>
                )}
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setPreviewSubmission(null)}>
                <X />
              </button>
            </div>
            <div className="modal-body">
              <dl className="kv">
                {rows.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt>{k}</dt>
                    <dd className="break-words min-w-0">{v}</dd>
                  </div>
                ))}
                {status && (
                  <div className="contents">
                    <dt>Status</dt>
                    <dd>
                      <span className={status.cls}>{status.label}</span>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            {sub.proofUrl && (
              <div className="modal-foot">
                <a href={String(sub.proofUrl)} target="_blank" rel="noreferrer" className="btn btn-primary">
                  <ExternalLink />
                  Open file
                </a>
              </div>
            )}
          </div>
        </div>
      )}
      {driveDocPreview && (
        <div className="modal-backdrop open" role="dialog" aria-modal="true" aria-label={driveDocPreview.title}>
          <div className="modal">
            <div className="modal-head">
              <div>
                <h2>{driveDocPreview.title}</h2>
                {driveDocPreview.subtitle && <p>{driveDocPreview.subtitle}</p>}
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setDriveDocPreview(null)}>
                <X />
              </button>
            </div>
            <div className="modal-foot">
              <a href={driveDocPreview.url} target="_blank" rel="noreferrer" className="btn btn-primary">
                <ExternalLink />
                Open file
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
