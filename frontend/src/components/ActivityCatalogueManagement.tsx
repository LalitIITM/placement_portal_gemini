import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from "lucide-react";
import { apiErrorText, apiFetch } from "../services/apiClient";

type CatalogueRow = {
  activity_id: string;
  domain: string;
  type: string;
  topic: string;
  title: string;
  description: string;
  points: number;
  platform_url: string | null;
  is_active: boolean;
};

type PreviewResult = {
  filename: string;
  valid: boolean;
  checksum: string;
  rows: CatalogueRow[];
  errors: { row: number; message: string }[];
};

type CurrentCatalogue = {
  version_number: number | null;
  activities: CatalogueRow[];
};

const HEADERS = [
  "activity_id",
  "domain",
  "type",
  "topic",
  "title",
  "description",
  "points",
  "platform_url",
  "is_active",
];

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadText(filename: string, content: string): void {
  const blob = new Blob(["\uFEFF", content], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function catalogueToCsv(rows: CatalogueRow[]): string {
  return [
    HEADERS.join(","),
    ...rows.map((row) =>
      [
        row.activity_id,
        row.domain,
        row.type,
        row.topic,
        row.title,
        row.description,
        row.points,
        row.platform_url ?? "",
        row.is_active ? "TRUE" : "FALSE",
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
}

export default function ActivityCatalogueManagement() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [currentCatalogue, setCurrentCatalogue] =
    useState<CurrentCatalogue | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function downloadTemplate() {
    setLoading("template");
    setError("");
    setSuccess("");
    try {
      const response = await apiFetch("/api/v1/activities/catalogue/template");
      if (!response.ok) {
        throw new Error(
          await apiErrorText(response, "Unable to download the CSV template."),
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "activity_catalogue_template.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setSuccess("Template CSV downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Template download failed.");
    } finally {
      setLoading(null);
    }
  }

  async function downloadCurrent() {
    setLoading("current");
    setError("");
    setSuccess("");
    try {
      const response = await apiFetch("/api/v1/activities/catalogue/current");
      if (!response.ok) {
        throw new Error(
          await apiErrorText(response, "Unable to load the current catalogue."),
        );
      }
      const data = (await response.json()) as CurrentCatalogue;
      setCurrentCatalogue(data);

      if (!data.activities.length) {
        setError("No published catalogue is available yet.");
        return;
      }

      downloadText(
        `activity_catalogue_v${data.version_number ?? "current"}.csv`,
        catalogueToCsv(data.activities),
      );
      setSuccess(
        `Downloaded catalogue version ${data.version_number} (${data.activities.length} activities).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Catalogue download failed.");
    } finally {
      setLoading(null);
    }
  }

  async function previewFile() {
    if (!selectedFile) {
      setError("Choose a CSV file first.");
      return;
    }

    setLoading("preview");
    setError("");
    setSuccess("");
    setPreview(null);

    try {
      const form = new FormData();
      form.append("file", selectedFile);
      const response = await apiFetch(
        "/api/v1/activities/catalogue/preview",
        { method: "POST", body: form },
      );

      if (!response.ok) {
        throw new Error(
          await apiErrorText(response, "CSV preview failed."),
        );
      }

      const data = (await response.json()) as PreviewResult;
      setPreview(data);
      setSuccess(
        data.valid
          ? `Validation successful: ${data.rows.length} valid activities.`
          : "Validation completed. Correct the errors before publishing.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV preview failed.");
    } finally {
      setLoading(null);
    }
  }

  async function publishCatalogue() {
    if (!selectedFile || !preview?.valid) return;

    const confirmed = window.confirm(
      `Publish ${selectedFile.name} as a new catalogue version?\n\n` +
        "This replaces the currently active catalogue. Existing student submissions retain their saved snapshots.",
    );
    if (!confirmed) return;

    setLoading("publish");
    setError("");
    setSuccess("");

    try {
      const form = new FormData();
      form.append("file", selectedFile);
      const response = await apiFetch(
        "/api/v1/activities/catalogue/publish",
        { method: "POST", body: form },
      );

      if (!response.ok) {
        throw new Error(
          await apiErrorText(response, "Catalogue publication failed."),
        );
      }

      const result = (await response.json()) as {
        message: string;
        version_number: number;
        activity_count: number;
      };

      setSuccess(
        `Published version ${result.version_number} successfully with ${result.activity_count} activities.`,
      );
      setPreview(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setCurrentCatalogue(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Catalogue publication failed.");
    } finally {
      setLoading(null);
    }
  }

  const busy = loading !== null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">
          Activity Catalogue Management
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Download, validate and publish the activity catalogue used for
          student activity-point submissions.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-slate-600" />
            <h3 className="font-semibold text-slate-900">Download CSV</h3>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Download the blank template or the currently published catalogue.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={downloadTemplate}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {loading === "template" ? "Downloading..." : "Download template"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={downloadCurrent}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {loading === "current" ? "Loading..." : "Download current CSV"}
            </button>
          </div>
          {currentCatalogue && (
            <p className="mt-3 text-xs text-slate-500">
              Current version: {currentCatalogue.version_number ?? "Not published"}
              {" · "}
              {currentCatalogue.activities.length} active activities
            </p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-slate-600" />
            <h3 className="font-semibold text-slate-900">Upload and validate</h3>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Select a UTF-8 CSV file (maximum 2 MB), then preview validation.
            Preview does not change the database.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setError("");
              setSuccess("");
            }}
            className="mt-4 block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium"
          />
          {selectedFile && (
            <p className="mt-2 text-xs text-slate-500">
              Selected: {selectedFile.name} (
              {(selectedFile.size / 1024).toFixed(1)} KB)
            </p>
          )}
          <button
            type="button"
            disabled={busy || !selectedFile}
            onClick={previewFile}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50"
          >
            {loading === "preview" ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {loading === "preview" ? "Validating..." : "Preview validation"}
          </button>
        </section>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {preview && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">Validation preview</h3>
              <p className="mt-1 text-sm text-slate-600">
                {preview.filename} · {preview.rows.length} valid rows ·{" "}
                {preview.errors.length} errors
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                preview.valid
                  ? "bg-green-100 text-green-800"
                  : "bg-red-100 text-red-800"
              }`}
            >
              {preview.valid ? "VALID" : "INVALID"}
            </span>
          </div>

          {preview.errors.length > 0 && (
            <div className="max-h-72 overflow-auto rounded-lg border border-red-100">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-red-50 text-red-900">
                  <tr>
                    <th className="px-3 py-2">CSV row</th>
                    <th className="px-3 py-2">Validation error</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.errors.map((item, index) => (
                    <tr key={`${item.row}-${index}`} className="border-t border-red-100">
                      <td className="whitespace-nowrap px-3 py-2">{item.row}</td>
                      <td className="px-3 py-2">{item.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {preview.valid && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Activity ID</th>
                    <th className="px-3 py-2">Domain</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Title</th>
                    <th className="px-3 py-2">Points</th>
                    <th className="px-3 py-2">Active</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.activity_id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-mono text-xs">{row.activity_id}</td>
                      <td className="px-3 py-2">{row.domain}</td>
                      <td className="px-3 py-2">{row.type}</td>
                      <td className="px-3 py-2">{row.title}</td>
                      <td className="px-3 py-2">{row.points}</td>
                      <td className="px-3 py-2">{row.is_active ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              SHA-256: <span className="font-mono">{preview.checksum}</span>
            </p>
            <button
              type="button"
              disabled={busy || !preview.valid}
              onClick={publishCatalogue}
              className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading === "publish" ? "Publishing..." : "Publish new catalogue version"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
