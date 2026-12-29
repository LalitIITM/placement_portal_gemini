"""Marks, activity proof, slot times and coordinator accounts (issue #7)."""

from datetime import date, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.audit.models import AuditLog
from app.modules.portal_state.slot_times import overlaps_any, parse_slot_time
from app.modules.portal_state.viva_rules import INDIA
from app.modules.student.models import Student
from app.modules.training.models import Course, SkillBadge
from app.modules.training.seed import ensure_training_seed
from app.shared.database import AsyncSessionLocal
from tests.test_examiner_slot_booking import register_approved_examiner
from tests.test_viva_rules import login

ADMIN = ("placement.admin@iitm.ac.in", "ADMIN")
ROLL, EMAIL = "26F1005551", "26f1005551@ds.study.iitm.ac.in"
ROLL2, EMAIL2 = "26F1005552", "26f1005552@ds.study.iitm.ac.in"
STATE = "/api/v1/portal-state"
TODAY = datetime.now(INDIA).date()


@pytest.fixture(autouse=True)
async def setup_db(isolated_test_database):
    yield


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
async def admin(client):
    return await login(client, *ADMIN)


@pytest.fixture
async def student(client, admin, register_approved_student):
    await register_approved_student(client, admin, email=EMAIL, full_name="First Student", roll_number=ROLL)
    return await student_login(client, EMAIL)


@pytest.fixture
async def student2(client, admin, register_approved_student):
    await register_approved_student(client, admin, email=EMAIL2, full_name="Second Student", roll_number=ROLL2)
    return await student_login(client, EMAIL2)


async def student_login(client: AsyncClient, email: str) -> dict[str, str]:
    # The password set by the register_approved_student fixture.
    body = {"email": email, "password": "TestPassword123!", "role": "STUDENT"}
    res = await client.post("/api/v1/auth/sso-login", json=body)
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def link(name: str) -> str:
    return f"https://drive.google.com/file/d/{name}/view"


async def send(client, headers, activity="T1-CLD-1", url=None, day=None):
    body = {"activityId": activity, "proofUrl": url or link(activity), "completedDate": str(day or TODAY)}
    return await client.post(f"{STATE}/activity-submissions", headers=headers, json=body)


async def marks(client, headers, *results, reason=None, roll=ROLL):
    rows = [
        {"stageId": s, "attempt": a, **({"outcome": v} if isinstance(v, str) else {"marks": v})}
        for s, a, v in results
    ]
    body = {"studentRoll": roll, "results": rows, "reason": reason}
    return await client.post(f"{STATE}/training-results", headers=headers, json=body)


LEVEL_1 = [("L1-S1", 1, 18), ("L1-S2", 1, 18), ("L1-S3", 1, 18), ("L1-S4", 1, 36), ("L1-S5", 1, 18)]


# ---------------------------------------------------------------- activity proof


async def test_proof_is_stored_reviewed_once_and_can_be_sent_again(client, admin, student):
    first = await send(client, student)
    assert first.status_code == 201, first.text
    assert first.json()["reviewStatus"] == "PENDING_COORDINATOR"
    assert (await send(client, student, url=link("other"))).status_code == 409, "already waiting"

    review = f"{STATE}/activity-submissions/{first.json()['id']}/review"
    assert (await client.post(review, headers=student, json={"decision": "APPROVED"})).status_code == 403
    done = await client.post(review, headers=admin, json={"decision": "REJECTED", "note": "Not readable"})
    assert done.status_code == 200 and done.json()["reviewerNote"] == "Not readable"
    assert (await client.post(review, headers=admin, json={"decision": "APPROVED"})).status_code == 409

    again = await send(client, student)
    assert again.status_code == 201, "a rejected proof can be sent again"
    listed = (await client.get(f"{STATE}/bootstrap", headers=student)).json()["activitySubmissions"]
    assert [s["reviewStatus"] for s in listed] == ["PENDING_COORDINATOR", "REJECTED"], "newest first"


async def test_one_proof_counts_for_one_activity(client, student, student2):
    assert (await send(client, student, url=link("SAME"))).status_code == 201
    other_form = "https://drive.google.com/open?id=SAME"
    assert (await send(client, student, "T1-SYS-1", other_form)).status_code == 409
    assert (await send(client, student2, url=link("SAME"))).status_code == 409


@pytest.mark.parametrize(
    "change, status",
    [
        ({"day": TODAY + timedelta(days=1)}, 422),
        ({"activity": "T21-LNX-1"}, 422),  # software development activity, data science student
        ({"activity": "NOPE"}, 422),
        ({"url": "https://example.com/a.pdf"}, 422),
        ({"url": "https://drive.google.com.evil.example/file/d/x/view"}, 422),
    ],
)
async def test_unusable_proof_is_refused(client, student, change, status):
    assert (await send(client, student, **change)).status_code == status


async def test_sync_does_not_silently_drop_a_proof_with_a_used_id(client, student, student2):
    first = (await send(client, student)).json()
    clash = {**first, "activityId": "T1-SYS-1", "proofUrl": link("clash")}
    res = await client.put(f"{STATE}/sync", headers=student2, json={"studentRoll": ROLL2, "activitySubmissions": [clash]})
    assert res.status_code == 409


# ---------------------------------------------------------------- marks


async def test_levels_go_in_order(client, admin, student):
    assert (await marks(client, admin, ("L2-S1", 1, 18))).status_code == 409
    assert (await marks(client, admin, *LEVEL_1)).status_code == 200
    assert (await marks(client, admin, ("L2-S1", 1, 18))).status_code == 200
    assert (await marks(client, admin, ("L3-S1", 1, 20))).status_code == 409


async def test_two_attempts_and_a_reason_for_changes(client, admin, student):
    assert (await marks(client, admin, ("L1-S1", 1, 10))).status_code == 200
    assert (await marks(client, admin, ("L1-S1", 1, 10))).status_code == 200, "same result again is fine"
    assert (await marks(client, admin, ("L1-S1", 1, 15))).status_code == 409, "a change needs a reason"
    assert (await marks(client, admin, ("L1-S1", 2, 12))).status_code == 200
    assert (await marks(client, admin, ("L1-S1", 1, 20))).status_code == 409, "attempts cannot go back"
    assert (await marks(client, admin, ("L1-S1", 2, 20))).status_code == 409

    fixed = await marks(client, admin, ("L1-S1", 2, 20), reason="Typing mistake")
    stage = next(s for s in fixed.json()["trainingStages"] if s["id"] == "L1-S1")
    assert (stage["obtainedMarks"], stage["attemptsUsed"], stage["statusText"]) == (20, 2, "PASSED")

    async with AsyncSessionLocal() as db:
        rows = (await db.execute(select(AuditLog).where(AuditLog.action.like("TRAINING_MARKS_%")))).scalars().all()
    assert [r.action for r in rows].count("TRAINING_MARKS_RECORDED") == 2
    corrected = next(r for r in rows if r.action == "TRAINING_MARKS_CORRECTED")
    assert corrected.after_state["reason"] == "Typing mistake"
    assert corrected.before_state["marks"] == 12


async def test_no_second_attempt_after_a_pass_unless_the_level_total_is_short(client, admin, student):
    assert (await marks(client, admin, ("L1-S1", 1, 14))).status_code == 200
    assert (await marks(client, admin, ("L1-S1", 2, 20))).status_code == 409
    # Every stage at 70%: all passed, but Level 1 needs 80% in total.
    rest = [("L1-S2", 1, 14), ("L1-S3", 1, 14), ("L1-S4", 1, 28), ("L1-S5", 1, 14)]
    assert (await marks(client, admin, *rest)).status_code == 200
    assert (await marks(client, admin, ("L1-S4", 2, 40))).status_code == 200


async def test_a_refused_batch_saves_nothing_and_access_is_limited(client, admin, student):
    assert (await marks(client, admin, ("L1-S1", 1, 18), ("L1-S2", 1, 21))).status_code == 422
    boot = (await client.get(f"{STATE}/bootstrap", headers=admin, params={"student_roll": ROLL})).json()
    assert all(s["obtainedMarks"] == 0 for s in boot["trainingStages"])
    assert (await marks(client, student, ("L1-S1", 1, 18))).status_code == 403
    assert (await marks(client, admin, ("L3-S3", 1, 5))).status_code == 404
    assert (await marks(client, admin, ("L1-S1", 1, 18), roll="99F0000000")).status_code == 404


async def test_staff_dashboards_read_the_stored_marks(client, admin, student):
    await marks(client, admin, *LEVEL_1)
    by_roll = (await client.get(f"{STATE}/bootstrap", headers=admin)).json()["snapshot"]["trainingStagesByRoll"]
    assert sum(s["obtainedMarks"] for s in by_roll[ROLL]) == 108


async def test_staff_see_every_badge_and_students_do_not(client, admin, student):
    async with AsyncSessionLocal() as db:
        await ensure_training_seed(db)
        owner = (await db.execute(select(Student.id).where(Student.roll_number == ROLL))).scalar_one()
        course = (await db.execute(select(Course).limit(1))).scalar_one()
        db.add(
            SkillBadge(
                student_id=owner, course_id=course.id, verification_code="TEST-1", skill_name="Test badge", score_pct=80
            )
        )
        await db.commit()
    staff_view = (await client.get(f"{STATE}/bootstrap", headers=admin)).json()
    assert [(b["studentRoll"], b["courseCode"], b["scorePct"]) for b in staff_view["studentBadges"]] == [
        (ROLL, course.code, 80)
    ]
    assert (await client.get(f"{STATE}/bootstrap", headers=student)).json()["studentBadges"] == []


# ---------------------------------------------------------------- slots


@pytest.mark.parametrize(
    "text, expected",
    [
        ("10:00 AM - 10:30 AM", (600, 630)),
        ("12:15 pm-1:00 pm", (735, 780)),
        ("10:00 AM", (600, 630)),
        ("14:00 - 14:30", (840, 870)),
        ("whenever", None),
        ("10:30 AM - 10:00 AM", None),
        ("13:00 PM - 14:00 PM", None),
        ("10:75 AM", None),
    ],
)
def test_slot_time_text(text, expected):
    assert parse_slot_time(text) == expected


def test_touching_slots_do_not_overlap():
    assert not overlaps_any((600, 630), ["10:30 AM - 11:00 AM", "9:30 AM - 10:00 AM", "old text"])
    assert overlaps_any((600, 630), ["10:15 AM - 10:45 AM"])


async def test_overlapping_and_unreadable_slots_are_refused(client, admin):
    examiner = "records.examiner@test.iitm.ac.in"
    await register_approved_examiner(client, admin, email=examiner, full_name="Records Examiner")
    day = (date.today() + timedelta(days=20)).isoformat()

    async def add(*times):
        slots = [
            {"id": f"s-{i}-{t}"[:48], "instructorEmail": examiner, "date": day, "slotTime": t}
            for i, t in enumerate(times)
        ]
        url = f"{STATE}/examiner-slots/availability/bulk"
        return (await client.post(url, headers=admin, json={"slots": slots})).status_code

    assert await add("10:00 AM - 10:30 AM") in (200, 201)
    assert await add("10:15 AM - 10:45 AM") == 409
    assert await add("whenever") == 422
    assert await add("2:00 PM - 2:30 PM", "2:20 PM - 2:50 PM") == 409, "inside one batch"
    assert await add("10:30 AM - 11:00 AM") in (200, 201), "back to back is fine"


# ---------------------------------------------------------------- coordinator accounts


@pytest.mark.parametrize(
    "email, status",
    [
        ("new.coordinator@study.iitm.ac.in", 201),
        ("someone@gmail.com", 403),
        ("26f1009999@ds.study.iitm.ac.in", 403),
    ],
)
async def test_coordinator_registers_and_waits_for_the_admin(client, email, status):
    body = {"email": email, "password": "123456", "full_name": "New Coordinator", "role": "PLACEMENT_COORDINATOR"}
    res = await client.post("/api/v1/auth/register", json=body)
    assert res.status_code == status, res.text
    if status == 201:
        assert res.json()["approval_status"] == "PENDING"
        login_res = await client.post("/api/v1/auth/sso-login", json={k: body[k] for k in ("email", "password", "role")})
        assert login_res.status_code == 403
    admin_try = await client.post("/api/v1/auth/register", json={**body, "role": "ADMIN"})
    assert admin_try.status_code == 403
