import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiErrorText, apiFetch } from "../services/apiClient";
import type { TrainingStageScore } from "../types/portal";
import { buildCsvContent } from "../utils/validation";

type ConfigStage = Pick<
  TrainingStageScore,
  | "id"
  | "level"
  | "stageNum"
  | "title"
  | "description"
  | "evaluationType"
  | "maxMarks"
  | "minRequired"
  | "levelPassPct"
>;

type Preview = {
  filename: string;
  valid: boolean;
  rows: Array<{
    stage_id: string;
    level: 1 | 2 | 3;
    stage_num: number;
    title: string;
    description: string;
    evaluation_type: ConfigStage["evaluationType"];
    max_marks: number;
    min_required: number;
    level_pass_pct: number;
  }>;
  errors: Array<{ row: number; message: string }>;
  studentsStarted: Record<string, number>;
};

const CONFIG_URL = "/api/v1/training/config";

const COLUMNS = [
  "stage_id",
  "level",
  "stage_num",
  "title",
  "description",
  "evaluation_type",
  "max_marks",
  "min_required",
  "level_pass_percent",
];

const RESULT_LABELS: Record<ConfigStage["evaluationType"], string> = {
  MARKS: "Marks",
  AI_MOCK: "Hire or No-Hire",
  ONE_ON_ONE: "Viva with examiner",
};

function saveFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function StageTable({ stages }: { stages: ConfigStage[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Stage</th>
            <th>ID</th>
            <th>Result</th>
            <th className="right">Pass mark</th>
            <th className="right">Level total needed</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((stage) => (
            <tr key={stage.id}>
              <td>
                <div className="cell-main">{stage.title}</div>
                <div className="cell-sub">
                  Level {stage.level}, stage {stage.stageNum}
                </div>
              </td>
              <td className="mono">{stage.id}</td>
              <td>{RESULT_LABELS[stage.evaluationType]}</td>
              <td className="right num">
                {stage.evaluationType === "MARKS" ? `${stage.minRequired} of ${stage.maxMarks}` : "None"}
              </td>
              <td className="right num">{stage.levelPassPct ? `${stage.levelPassPct}%` : "None"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Coordinators and admins replace the Level 1, 2 and 3 stages by uploading a CSV. */
export default function TrainingLevelsManagement({ onPublished }: { onPublished: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<{ versionNumber: number | null; stages: ConfigStage[] } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (fallback: string, action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : fallback });
    } finally {
      setBusy(false);
    }
  };

  const request = async (path: string, fallback: string, body?: FormData) => {
    const res = await apiFetch(`${CONFIG_URL}/${path}`, body ? { method: "POST", body } : undefined);
    if (!res.ok) throw new Error(await apiErrorText(res, fallback));
    return res;
  };

  const loadCurrent = async () =>
    setCurrent(await (await request("current", "The current levels could not be loaded.")).json());

  useEffect(() => {
    void run("The current levels could not be loaded.", loadCurrent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearFile = () => {
    setFile(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  const formWith = (chosen: File) => {
    const form = new FormData();
    form.append("file", chosen);
    return form;
  };

  const checkFile = (chosen: File | null) => {
    setFile(chosen);
    setPreview(null);
    if (!chosen) return;
    void run("The file could not be checked.", async () => {
      setPreview(await (await request("preview", "The file could not be checked.", formWith(chosen))).json());
    });
  };

  const publish = () => {
    if (!file) return;
    void run("The levels were not published.", async () => {
      const saved = await (await request("publish", "The levels were not published.", formWith(file))).json();
      clearFile();
      await loadCurrent();
      setMessage({ ok: true, text: `Version ${saved.versionNumber} is published with ${saved.stageCount} stages.` });
      onPublished();
    });
  };

  const downloadTemplate = () =>
    void run("The template could not be downloaded.", async () => {
      const res = await request("template", "The template could not be downloaded.");
      saveFile("training_levels_template.csv", await res.blob());
    });

  const downloadCurrent = () => {
    if (!current) return;
    const rows = current.stages.map((s) => [
      s.id,
      s.level,
      s.stageNum,
      s.title,
      s.description,
      s.evaluationType,
      s.maxMarks,
      s.minRequired,
      s.levelPassPct,
    ]);
    saveFile(
      `training_levels_v${current.versionNumber}.csv`,
      new Blob([buildCsvContent(COLUMNS, rows)], { type: "text/csv;charset=utf-8" }),
    );
  };

  const started = Object.entries(preview?.studentsStarted ?? {}).filter(([, count]) => count > 0);

  return (
    <div className="stack">
      {message && (
        <div className={`alert ${message.ok ? "alert-success" : "alert-danger"}`} role={message.ok ? "status" : "alert"}>
          {message.text}
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Upload new levels</h2>
            <p>The file replaces all three levels. Nothing changes until you publish.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={downloadTemplate}>
            <Download />
            Template
          </button>
        </div>
        <div className="card-body stack">
          <div className="field">
            <label htmlFor="training-levels-file">CSV file</label>
            <input
              id="training-levels-file"
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="input"
              disabled={busy}
              onChange={(e) => checkFile(e.target.files?.[0] ?? null)}
            />
          </div>

          {preview && !preview.valid && (
            <div className="alert alert-danger" role="alert">
              <div>
                <div className="alert-title">Fix these and choose the file again</div>
                <ul>
                  {preview.errors.map((error, index) => (
                    <li key={index}>
                      {error.row > 0 ? `Row ${error.row}: ` : ""}
                      {error.message}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {preview?.valid && (
            <>
              <StageTable
                stages={preview.rows.map((row) => ({
                  id: row.stage_id,
                  level: row.level,
                  stageNum: row.stage_num,
                  title: row.title,
                  description: row.description,
                  evaluationType: row.evaluation_type,
                  maxMarks: row.max_marks,
                  minRequired: row.min_required,
                  levelPassPct: row.level_pass_pct,
                }))}
              />
              <div className="alert alert-warning">
                {started.length > 0
                  ? `Students keep the version of a level they have already started (${started
                      .map(([level, count]) => `Level ${level}: ${count}`)
                      .join(", ")}). Everyone else moves to the new one.`
                  : "No student has started a level yet, so everyone moves to the new version."}
              </div>
              <div className="row gap-sm">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={publish}>
                  <Upload />
                  Publish levels
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={clearFile}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {current && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Current levels</h2>
              <p>{current.versionNumber ? `Version ${current.versionNumber}` : "Nothing is published yet."}</p>
            </div>
            {current.stages.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={downloadCurrent}>
                <Download />
                Download
              </button>
            )}
          </div>
          {current.stages.length > 0 && <StageTable stages={current.stages} />}
        </section>
      )}
    </div>
  );
}
