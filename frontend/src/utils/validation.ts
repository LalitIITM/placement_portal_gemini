export interface ParsedGoogleDriveLink {
  isValid: boolean;
  fileId: string | null;
  previewUrl: string;
  viewUrl: string;
}

const ALLOWED_DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,}$/;

/**
 * Strictly validates Google Drive / Google Docs HTTPS links using exact hostname matching
 * (preventing domain-prefix spoofing such as drive.google.com.attacker.tld) and extracts
 * canonical /preview and /view URLs.
 */
export function parseGoogleDriveLink(rawUrl: string): ParsedGoogleDriveLink {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    return { isValid: false, fileId: null, previewUrl: "", viewUrl: "" };
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();

    if (protocol !== "https:" || !ALLOWED_DRIVE_HOSTS.has(host)) {
      return { isValid: false, fileId: null, previewUrl: trimmed, viewUrl: trimmed };
    }

    const pathMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    const queryId = parsed.searchParams.get("id");
    const candidateId = pathMatch?.[1] || (queryId && DRIVE_ID_RE.test(queryId) ? queryId : null);

    if (candidateId) {
      return {
        isValid: true,
        fileId: candidateId,
        previewUrl: `https://drive.google.com/file/d/${candidateId}/preview`,
        viewUrl: `https://drive.google.com/file/d/${candidateId}/view`,
      };
    }

    return { isValid: true, fileId: null, previewUrl: trimmed, viewUrl: trimmed };
  } catch {
    return { isValid: false, fileId: null, previewUrl: trimmed, viewUrl: trimmed };
  }
}

export function toGoogleDriveEmbedUrl(rawUrl: string): string {
  const parsed = parseGoogleDriveLink(rawUrl);
  return parsed.isValid ? parsed.previewUrl : String(rawUrl || "").trim();
}

/**
 * Normalizes an IITM student roll number from an explicit roll string or student email.
 */
export function normalizeStudentRoll(rollOrEmail: string | undefined | null): string {
  const raw = String(rollOrEmail || "").trim();
  if (!raw) return "";
  const localPart = raw.includes("@") ? raw.split("@")[0] : raw;
  return localPart.trim().toUpperCase().slice(0, 32);
}

/**
 * RFC-4180 compliant CSV cell serializer with formula-injection neutralization.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvContent(headers: string[], rows: unknown[][], withBom = true): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return (withBom ? "\uFEFF" : "") + lines.join("\n");
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes (""), and embedded newlines.
 */
export function parseCsvRows(text: string): string[][] {
  const input = String(text || "").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Normalizes an international phone number to E.164 format.
 * Accepts formatting spaces, hyphens, and parentheses, but requires
 * an explicit international country-code prefix (+).
 * Returns null when the number is invalid.
 */
export function normalizePhoneNumber(raw: string | undefined | null): string | null {
  const input = String(raw || "").trim();

  if (!input || !/^\+[0-9\s().-]+$/.test(input)) {
    return null;
  }

  const normalized = `+${input.slice(1).replace(/[\s().-]/g, "")}`;

  return /^\+[1-9]\d{7,14}$/.test(normalized)
    ? normalized
    : null;
}
