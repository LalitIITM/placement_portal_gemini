// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function SharedModals({ ctx }: { ctx: any }) {
  const {
    previewSubmission,
    setPreviewSubmission,
    driveDocPreview,
    setDriveDocPreview,
  } = ctx;

  return (
    <>
        {previewSubmission && (
          <div className="fixed inset-0 z-50 bg-surface-2  flex items-center justify-center p-4">
            <div className="bg-white border border-line-strong rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-ink">Activity Submission Evidence ({previewSubmission.id})</h3>
                  <p className="text-xs text-muted">{previewSubmission.studentName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewSubmission(null)}
                  className="px-2.5 py-1 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink-2 text-xs font-semibold"
                >
                  Close ✕
                </button>
              </div>
              <div className="p-4 rounded-xl bg-surface-2 border border-line text-xs text-ink-2 space-y-2">
                {previewSubmission.studentName !== undefined && previewSubmission.studentName !== "" && (
                  <div><span className="text-muted">studentName: </span><span className="text-ink">{String(previewSubmission.studentName)}</span></div>
                )}
                {previewSubmission.studentEmail !== undefined && previewSubmission.studentEmail !== "" && (
                  <div><span className="text-muted">studentEmail: </span><span className="text-ink">{String(previewSubmission.studentEmail)}</span></div>
                )}
                {previewSubmission.activityId !== undefined && previewSubmission.activityId !== "" && (
                  <div><span className="text-muted">activityId: </span><span className="text-ink">{String(previewSubmission.activityId)}</span></div>
                )}
                {previewSubmission.evidenceFileName !== undefined && previewSubmission.evidenceFileName !== "" && (
                  <div><span className="text-muted">evidenceFileName: </span><span className="text-ink">{String(previewSubmission.evidenceFileName)}</span></div>
                )}
                {previewSubmission.evidenceFileType !== undefined && previewSubmission.evidenceFileType !== "" && (
                  <div><span className="text-muted">evidenceFileType: </span><span className="text-ink">{String(previewSubmission.evidenceFileType)}</span></div>
                )}
                {previewSubmission.evidenceFileSize !== undefined && previewSubmission.evidenceFileSize !== "" && (
                  <div><span className="text-muted">evidenceFileSize: </span><span className="text-ink">{String(previewSubmission.evidenceFileSize)}</span></div>
                )}
                {previewSubmission.proofUrl && (
                  <div><span className="text-muted">proofUrl: </span><a href={String(previewSubmission.proofUrl)} target="_blank" rel="noreferrer" className="text-maroon-700 hover:underline break-all font-mono">{String(previewSubmission.proofUrl)}</a></div>
                )}
                {previewSubmission.completedDate !== undefined && previewSubmission.completedDate !== "" && (
                  <div><span className="text-muted">completedDate: </span><span className="text-ink">{String(previewSubmission.completedDate)}</span></div>
                )}
                {previewSubmission.reviewStatus && (
                  <div><span className="text-muted">reviewStatus: </span><span className="text-ink">{String(previewSubmission.reviewStatus)}</span></div>
                )}
                {previewSubmission.reviewerNote !== undefined && previewSubmission.reviewerNote !== "" && (
                  <div><span className="text-muted">reviewerNote: </span><span className="text-ink">{String(previewSubmission.reviewerNote)}</span></div>
                )}
              </div>
            </div>
          </div>
        )}
        {driveDocPreview && (
          <div className="fixed inset-0 z-50 bg-surface-2  flex items-center justify-center p-4">
            <div className="bg-white border border-line-strong rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-ink">{driveDocPreview.title}</h3>
                  <p className="text-xs text-muted">{driveDocPreview.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDriveDocPreview(null)}
                  className="px-2.5 py-1 rounded-lg bg-[#efecea] hover:bg-line-strong text-ink-2 text-xs font-semibold"
                >
                  Close ✕
                </button>
              </div>
              <div className="p-4 rounded-xl bg-surface-2 border border-line text-xs text-ink-2 space-y-2">
                <p className="text-muted">Verified Document Link:</p>
                <a
                  href={driveDocPreview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-maroon-700 hover:underline break-all font-mono"
                >
                  {driveDocPreview.url}
                </a>
              </div>
            </div>
          </div>
        )}
    </>
  );
}
