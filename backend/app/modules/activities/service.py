import csv
import hashlib
import io
from typing import Any


EXPECTED_HEADERS = [
    "activity_id",
    "domain",
    "type",
    "topic",
    "title",
    "description",
    "points",
    "platform_url",
    "is_active",
]

VALID_DOMAINS = {
    "COMMON",
    "DATA_SCIENCE",
    "SOFTWARE_DEVELOPMENT",
}

VALID_TYPES = {
    "INTERNSHIP",
    "FULL_TIME",
}


def parse_activity_csv(content: bytes) -> dict[str, Any]:
    """Parse and validate an activity catalogue CSV without database writes."""

    checksum = hashlib.sha256(content).hexdigest()
    errors: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []

    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return {
            "valid": False,
            "checksum": checksum,
            "rows": [],
            "errors": [{"row": 0, "message": "File must use UTF-8 encoding."}],
        }

    try:
        reader = csv.DictReader(io.StringIO(decoded))
        headers = [header.strip() for header in (reader.fieldnames or [])]

        if headers != EXPECTED_HEADERS:
            return {
                "valid": False,
                "checksum": checksum,
                "rows": [],
                "errors": [{
                    "row": 1,
                    "message": (
                        "Invalid CSV headers or column order. Expected: "
                        + ", ".join(EXPECTED_HEADERS)
                    ),
                }],
            }

        seen_ids: set[str] = set()

        for row_number, raw_row in enumerate(reader, start=2):
            if None in raw_row:
                errors.append({
                    "row": row_number,
                    "message": "Too many columns in this row.",
                })
                continue

            row = {
                (key or "").strip(): (value or "").strip()
                for key, value in raw_row.items()
            }

            if not any(row.values()):
                continue

            activity_id = row["activity_id"]
            domain = row["domain"].upper()
            activity_type = row["type"].upper()
            topic = row["topic"]
            title = row["title"]
            description = row["description"]
            platform_url = row["platform_url"]

            row_errors: list[str] = []

            if not activity_id:
                row_errors.append("activity_id is required.")
            elif len(activity_id) > 32:
                row_errors.append("activity_id cannot exceed 32 characters.")
            elif activity_id in seen_ids:
                row_errors.append(f"Duplicate activity_id: {activity_id}.")
            else:
                seen_ids.add(activity_id)

            if domain not in VALID_DOMAINS:
                row_errors.append(
                    "domain must be COMMON, DATA_SCIENCE or SOFTWARE_DEVELOPMENT."
                )

            if activity_type not in VALID_TYPES:
                row_errors.append(
                    "type must be INTERNSHIP or FULL_TIME."
                )

            if domain == "COMMON" and activity_type != "INTERNSHIP":
                row_errors.append(
                    "COMMON activities must have type INTERNSHIP."
                )

            if not topic:
                row_errors.append("topic is required.")
            elif len(topic) > 160:
                row_errors.append("topic cannot exceed 160 characters.")

            if not title:
                row_errors.append("title is required.")
            elif len(title) > 255:
                row_errors.append("title cannot exceed 255 characters.")

            if not description:
                row_errors.append("description is required.")

            try:
                points = int(row["points"])
                if points < 0:
                    row_errors.append("points cannot be negative.")
            except ValueError:
                points = 0
                row_errors.append("points must be a whole number (zero is allowed).")

            active_value = row["is_active"].upper()
            if active_value not in {"TRUE", "FALSE"}:
                row_errors.append("is_active must be TRUE or FALSE.")

            if row_errors:
                errors.extend(
                    {"row": row_number, "message": message}
                    for message in row_errors
                )
                continue

            rows.append({
                "activity_id": activity_id,
                "domain": domain,
                "activity_type": activity_type,
                "topic": topic,
                "title": title,
                "description": description,
                "points": points,
                "platform_url": platform_url or None,
                "is_active": active_value == "TRUE",
            })

    except csv.Error as exc:
        errors.append({
            "row": 0,
            "message": f"CSV parsing error: {exc}",
        })

    if not rows and not errors:
        errors.append({
            "row": 0,
            "message": "The CSV contains no activity records.",
        })

    return {
        "valid": not errors and bool(rows),
        "checksum": checksum,
        "rows": rows,
        "errors": errors,
    }
