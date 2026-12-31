"""Only students who meet every condition can have a viva or be listed for one (BRULE-05)."""

import asyncio
import itertools
import uuid
from datetime import date, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select, update

from app.main import app
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    OneOnOneSlotRecordModel,
    StudentTrainingStageRecord,
)
from app.modules.student.models import Student, StudentApplyingTrack
from app.shared.database import AsyncSessionLocal
from tests.test_examiner_slot_booking import qualify_for_viva, register_approved_examiner

ADMIN = ("placement.admin@iitm.ac.in", "ADMIN")
COORDINATOR = ("coordinator@study.iitm.ac.in", "PLACEMENT_COORDINATOR")
ROLL = "26F1004321"
EMAIL = "26f1004321@ds.study.iitm.ac.in"
SLOT_DATE = (date.today() + timedelta(days=30)).isoformat()
EXAMINER = "viva.rules@test.iitm.ac.in"


async def login(client: AsyncClient, email: str, role: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/sso-login",
        json={"email": email, "password": "123456", "full_name": "Test User", "role": role},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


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
    """An approved DIPLOMA student: CGPA 7.50, no backlogs, internship track, Data Science."""
    return await register_approved_student(
        client, admin, email=EMAIL, full_name="Rule Student", roll_number=ROLL
    )


async def open_slot(client, admin) -> str:
    await register_approved_examiner(client, admin, email=EXAMINER, full_name="Viva Rules Examiner")
    slot_id = f"rule-slot-{uuid.uuid4().hex[:8]}"
    res = await client.post(
        "/api/v1/portal-state/examiner-slots/availability/bulk",
        headers=admin,
        json={
            "slots": [
                {
                    "id": slot_id,
                    "instructorEmail": EXAMINER,
                    "date": SLOT_DATE,
                    "slotTime": "10:00 AM - 10:30 AM",
                }
            ]
        },
    )
    assert res.status_code in (200, 201), res.text
    async with AsyncSessionLocal() as db:
        return (
            await db.execute(
                select(OneOnOneSlotRecordModel.id).where(OneOnOneSlotRecordModel.instructor_email == EXAMINER)
            )
        ).scalar_one()


async def book(client, student, slot_id):
    return await client.post(
        f"/api/v1/portal-state/examiner-slots/{slot_id}/book", headers=student["headers"], json={}
    )


async def set_stage(stage_id: str, **values):
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(StudentTrainingStageRecord)
            .where(
                StudentTrainingStageRecord.student_roll == ROLL,
                StudentTrainingStageRecord.stage_id == stage_id,
            )
            .values(**values)
        )
        await db.commit()


async def set_points(**values):
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(ActivityPointSubmissionRecord)
            .where(ActivityPointSubmissionRecord.student_email == EMAIL)
            .values(**values)
        )
        await db.commit()


async def candidates(client, headers) -> list[dict]:
    res = await client.get("/api/v1/portal-state/viva-candidates", headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def allot(client, headers, slot_time: str = "10:00 AM - 10:30 AM"):
    return await client.post(
        "/api/v1/portal-state/examiner-slots/bulk-allot",
        headers=headers,
        json={
            "slots": [
                {
                    "student_email": EMAIL,
                    "instructor_email": EXAMINER,
                    "date": SLOT_DATE,
                    "slot_time": slot_time,
                }
            ]
        },
    )


async def evaluate(client, slot_id: str, ready: bool) -> None:
    examiner = {
        "Authorization": "Bearer "
        + (
            await client.post(
                "/api/v1/auth/sso-login",
                json={"email": EXAMINER, "password": "ExaminerPass_123!", "role": "EXAMINER"},
            )
        ).json()["access_token"]
    }
    res = await client.post(
        "/api/v1/training/examiner/evaluations",
        headers=examiner,
        json={
            "slot_id": slot_id,
            "student_roll_number": ROLL,
            "skillsets_observed": ["Python"],
            "programming_rating": 4,
            "data_science_rating": 4,
            "communication_rating": 4,
            "is_placement_ready": ready,
            "performing_exceptionally_good": False,
            "remedial_tasks": [] if ready else ["Practise SQL joins"],
            "examiner_notes": "Viva rules test",
        },
    )
    assert res.status_code in (200, 201), res.text


@pytest.mark.asyncio
async def test_viva_needs_every_condition(client, admin, student):
    slot_id = await open_slot(client, admin)

    refused = await book(client, student, slot_id)
    assert refused.status_code == 403, refused.text
    assert refused.json()["detail"]["reasons"] == [
        "Pass Level 1.",
        "Pass Level 2.",
        "Pass the Level 3 stages before the viva.",
        "Earn the activity points for your track.",
    ]

    await qualify_for_viva(EMAIL, ROLL)

    async def reasons():
        res = await book(client, student, slot_id)
        assert res.status_code == 403, res.text
        return res.json()["detail"]["reasons"]

    # Break one condition at a time, then restore it.
    await set_stage("L1-S1", obtained_marks=13)
    assert await reasons() == ["Pass Level 1."]
    await set_stage("L1-S1", obtained_marks=20)

    await set_stage("L3-S2", status_text="No Hire")
    assert await reasons() == ["Level 3: pass Technical AI Mock Interview."]
    await set_stage("L3-S2", status_text="Hire")

    await set_points(completed_date=(date.today() - timedelta(days=183)).isoformat())
    assert await reasons() == ["Earn the activity points for your track."]
    await set_points(completed_date=date.today().isoformat(), review_status="PENDING_COORDINATOR")
    assert await reasons() == ["Earn the activity points for your track."]
    await set_points(review_status="APPROVED")

    booked = await book(client, student, slot_id)
    assert booked.status_code == 200, booked.text


EXPIRED = (date.today() - timedelta(days=183)).isoformat()


async def fail_level_1():
    await set_stage("L1-S1", obtained_marks=13)


async def fail_level_2():
    await set_stage("L2-S1", obtained_marks=13)


async def fail_test():
    await set_stage("L3-S1", obtained_marks=14)


async def fail_mock():
    await set_stage("L3-S2", status_text="No-Hire")


async def fail_points():
    await set_points(review_status="PENDING_COORDINATOR")


CONDITIONS = [fail_level_1, fail_level_2, fail_test, fail_mock, fail_points]


@pytest.mark.asyncio
async def test_list_has_only_students_who_meet_every_condition(client, admin, student):
    """All 32 pass and fail combinations: listed only when nothing is missing."""
    for size in range(len(CONDITIONS) + 1):
        for missing in itertools.combinations(CONDITIONS, size):
            async with AsyncSessionLocal() as db:
                await db.execute(delete(ActivityPointSubmissionRecord))
                await db.commit()
            await qualify_for_viva(EMAIL, ROLL)
            for fail in missing:
                await fail()
            listed = [row["studentRoll"] for row in await candidates(client, admin)]
            assert listed == ([] if missing else [ROLL]), [fail.__name__ for fail in missing]


@pytest.mark.asyncio
async def test_levels_need_their_overall_percentage(client, admin, student):
    """Reaching each stage's own minimum is not enough for Level 1, which needs 80% overall."""
    await qualify_for_viva(EMAIL, ROLL)
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(StudentTrainingStageRecord)
            .where(StudentTrainingStageRecord.student_roll == ROLL, StudentTrainingStageRecord.level == 1)
            .values(obtained_marks=StudentTrainingStageRecord.min_required)
        )
        await db.commit()
    assert await candidates(client, admin) == []


@pytest.mark.asyncio
async def test_full_time_students_need_50_points(client, admin, student):
    await qualify_for_viva(EMAIL, ROLL)  # 25 points: enough for an internship only
    assert len(await candidates(client, admin)) == 1
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(Student).where(Student.roll_number == ROLL).values(applying_track=StudentApplyingTrack.FULL_TIME)
        )
        await db.commit()
    assert await candidates(client, admin) == []


@pytest.mark.asyncio
async def test_admin_and_coordinator_see_the_same_list_and_nobody_else_can(client, admin, student):
    await qualify_for_viva(EMAIL, ROLL)
    coordinator = await login(client, *COORDINATOR)
    listed = await candidates(client, admin)
    assert [row["studentEmail"] for row in listed] == [EMAIL]
    assert listed[0]["status"] == "NOT_BOOKED"
    assert await candidates(client, coordinator) == listed

    url = "/api/v1/portal-state/viva-candidates"
    assert (await client.get(url, headers=student["headers"])).status_code == 403
    client.cookies.clear()
    assert (await client.get(url)).status_code == 401


@pytest.mark.asyncio
async def test_list_follows_the_viva_from_request_to_result(client, admin, student):
    await qualify_for_viva(EMAIL, ROLL)
    slot_id = await open_slot(client, admin)

    async def only() -> dict:
        rows = await candidates(client, admin)
        assert len(rows) == 1
        return rows[0]

    assert (await book(client, student, slot_id)).status_code == 200
    row = await only()
    assert (row["status"], row["date"], row["slotTime"]) == ("REQUESTED", SLOT_DATE, "10:00 AM - 10:30 AM")

    # Points that expire after booking neither block the confirmation nor hide the student.
    await set_points(completed_date=EXPIRED)
    approved = await client.post(f"/api/v1/portal-state/examiner-slots/{slot_id}/approve", headers=admin)
    assert approved.status_code == 200, approved.text
    assert (await only())["status"] == "SCHEDULED"

    await evaluate(client, slot_id, ready=False)
    row = await only()
    assert (row["status"], row["isPlacementReady"], row["instructor"]) == (
        "COMPLETED",
        False,
        "Viva Rules Examiner",
    )

    # Another viva is a new booking, so the points must be current again.
    assert (await allot(client, admin, "2:00 PM - 2:30 PM")).status_code == 403
    await set_points(completed_date=date.today().isoformat())
    again = await allot(client, admin, "2:00 PM - 2:30 PM")
    assert again.status_code == 200, again.text
    row = await only()
    assert (row["status"], row["isPlacementReady"]) == ("SCHEDULED", None)

    # A viva does not make up for a missing condition, and hiding a student leaves the records alone.
    await fail_level_1()
    assert await candidates(client, admin) == []
    async with AsyncSessionLocal() as db:
        slots = await db.execute(
            select(OneOnOneSlotRecordModel.status).where(OneOnOneSlotRecordModel.student_email == EMAIL)
        )
        assert sorted(slots.scalars()) == ["ALLOTTED", "COMPLETED"]


@pytest.mark.asyncio
async def test_staff_cannot_give_a_viva_to_an_ineligible_student(client, admin, student):
    slot_id = await open_slot(client, admin)
    refused = await allot(client, admin)
    assert refused.status_code == 403, refused.text
    assert "Row 1: student is not eligible" in refused.json()["detail"]
    async with AsyncSessionLocal() as db:
        assert (await db.get(OneOnOneSlotRecordModel, slot_id)).status == "OPEN"

    # Eligible when booking, but a mark is corrected before staff confirm the slot.
    await qualify_for_viva(EMAIL, ROLL)
    assert (await book(client, student, slot_id)).status_code == 200
    await fail_test()
    refused = await client.post(f"/api/v1/portal-state/examiner-slots/{slot_id}/approve", headers=admin)
    assert refused.status_code == 403, refused.text
    assert "Level 3: pass Technical Comprehensive Test." in refused.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize("together", [False, True])
async def test_two_eligible_students_cannot_have_one_slot(
    client, admin, student, register_approved_student, together
):
    """The second student has no booking of their own, so only the taken slot can refuse them."""
    other_email, other_roll = "26f1004322@ds.study.iitm.ac.in", "26F1004322"
    other = await register_approved_student(
        client, admin, email=other_email, full_name="Other Student", roll_number=other_roll
    )
    await qualify_for_viva(EMAIL, ROLL)
    await qualify_for_viva(other_email, other_roll)
    slot_id = await open_slot(client, admin)

    if together:
        replies = await asyncio.gather(book(client, student, slot_id), book(client, other, slot_id))
    else:
        replies = [await book(client, student, slot_id), await book(client, other, slot_id)]

    assert sorted(r.status_code for r in replies) == [200, 409], [r.text for r in replies]
    refused = next(r for r in replies if r.status_code == 409)
    assert "already booked a 1-on-1 slot" not in refused.json()["detail"]
    async with AsyncSessionLocal() as db:
        slot = await db.get(OneOnOneSlotRecordModel, slot_id)
    winner = EMAIL if replies[0].status_code == 200 else other_email
    assert slot.student_email.lower() == winner
