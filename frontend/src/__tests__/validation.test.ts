import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCsvContent,
  escapeCsvCell,
  normalizeStudentRoll,
  normalizePhoneNumber,
  parseCsvRows,
  parseGoogleDriveLink,
  toGoogleDriveEmbedUrl,
} from "../utils/validation.js";

test("parseGoogleDriveLink accepts canonical HTTPS drive.google.com and docs.google.com links", () => {
  const fileLink = parseGoogleDriveLink("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing");
  assert.equal(fileLink.isValid, true);
  assert.equal(fileLink.fileId, "1AbCdEfGhIjKlMnOpQrStUv");
  assert.equal(fileLink.previewUrl, "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview");

  const openQueryLink = parseGoogleDriveLink("https://docs.google.com/open?id=9ZyXwVuTsRqPoNmLkJiHg");
  assert.equal(openQueryLink.isValid, true);
  assert.equal(openQueryLink.fileId, "9ZyXwVuTsRqPoNmLkJiHg");
});

test("parseGoogleDriveLink rejects HTTP, non-Drive hosts, and domain-prefix spoofing", () => {
  assert.equal(parseGoogleDriveLink("http://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view").isValid, false);
  assert.equal(parseGoogleDriveLink("https://drive.google.com.attacker.tld/file/d/1AbCdEfGhIjKlMnOpQrStUv/view").isValid, false);
  assert.equal(parseGoogleDriveLink("https://evil.com/?redirect=drive.google.com").isValid, false);
  assert.equal(parseGoogleDriveLink("not-a-url").isValid, false);
});

test("toGoogleDriveEmbedUrl transforms valid Drive URLs to /preview and leaves invalid strings untouched", () => {
  assert.equal(
    toGoogleDriveEmbedUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view"),
    "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview"
  );
  assert.equal(toGoogleDriveEmbedUrl("https://example.com/cv.pdf"), "https://example.com/cv.pdf");
});

test("normalizeStudentRoll extracts uppercase roll from email or raw roll", () => {
  assert.equal(normalizeStudentRoll("22f3001234@ds.study.iitm.ac.in"), "22F3001234");
  assert.equal(normalizeStudentRoll("  23f2000999 "), "23F2000999");
  assert.equal(normalizeStudentRoll(""), "");
});

test("CSV serializer & parser preserve RFC-4180 quotes/commas/newlines and neutralize formula injection", () => {
  assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(escapeCsvCell("+1-800-555-0199"), "'+1-800-555-0199");

  const csv = buildCsvContent(
    ["Roll", "Notes", "Formula"],
    [["22F3001234", "Line 1, \"Quoted\"\nLine 2", "=SUM(A1:A5)"]]
  );
  assert.ok(csv.startsWith("\uFEFF"));

  const parsed = parseCsvRows(csv);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], ["Roll", "Notes", "Formula"]);
  assert.deepEqual(parsed[1], ["22F3001234", "Line 1, \"Quoted\"\nLine 2", "'=SUM(A1:A5)"]);
});


test("normalizePhoneNumber accepts and normalizes international E.164 numbers", () => {
  assert.equal(normalizePhoneNumber("+91 98765 43210"), "+919876543210");
  assert.equal(normalizePhoneNumber("+1 (202) 555-0123"), "+12025550123");
  assert.equal(normalizePhoneNumber("+44 7700 900123"), "+447700900123");
});

test("normalizePhoneNumber rejects invalid or incomplete international numbers", () => {
  assert.equal(normalizePhoneNumber("9876543210"), null);
  assert.equal(normalizePhoneNumber("+0123456789"), null);
  assert.equal(normalizePhoneNumber("+12345"), null);
  assert.equal(normalizePhoneNumber(""), null);
  assert.equal(normalizePhoneNumber("+91 ABCDE 12345"), null);
});
