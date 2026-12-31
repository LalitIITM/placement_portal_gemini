from datetime import date, datetime, timezone
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from app.main import app
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    PortalStateSnapshot,
    StudentTrainingStageRecord,
)
from app.modules.training_config.service import new_student_stage, published_config
from app.shared.database import AsyncSessionLocal


@pytest.fixture(autouse=True)
async def setup_db(isolated_test_database):
    yield


async def qualify_for_viva(email: str, roll: str, completed: str | None = None) -> None:
    """Full marks in every stage, a cleared mock interview, and the internship activity points."""
    async with AsyncSessionLocal() as session:
        await session.execute(
            delete(StudentTrainingStageRecord).where(StudentTrainingStageRecord.student_roll == roll)
        )
        for stage in (await published_config(session))[1]:
            row = new_student_stage(roll, stage)
            session.add(
                StudentTrainingStageRecord(
                    **{
                        **row,
                        "obtained_marks": row["max_marks"],
                        "status_text": "Hire" if row["stage_id"] == "L3-S2" else row["status_text"],
                    },
                )
            )
        # 10 points from Table 1 and 15 from Table 2 (Data Science).
        for activity_id in ("T1-PDSA-3", "T1-SYS-1", "T1-CLD-1", "T22-MLC-1"):
            session.add(
                ActivityPointSubmissionRecord(
                    id=uuid4().hex,
                    student_name="Test Student",
                    student_email=email,
                    activity_id=activity_id,
                    evidence_file_name="evidence.pdf",
                    evidence_file_type="GDRIVE",
                    evidence_file_size="Google Drive",
                    completed_date=completed or date.today().isoformat(),
                    review_status="APPROVED",
                )
            )
        await session.commit()


async def register_approved_student(
    client: AsyncClient,
    admin_headers: dict[str, str],
    *,
    email: str,
    full_name: str,
    roll_number: str,
) -> dict[str, str]:
    """Create a Student through the real signup and approval workflow."""
    registration = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "role": "STUDENT",
            "password": "TestPassword123!",
            "organization_or_dept": "IITM BS DS",
            "student_profile": {
                "roll_number": roll_number,
                "program": "BS_DATA_SCIENCE",
                "current_level": "DIPLOMA",
                "degree_type": "STANDALONE",
                "cgpa": "7.50",
                "active_backlogs": 0,
                "gender": "Not specified",
                "personal_email": email,
                "mobile_number": "9876543210",
                "state": "Tamil Nadu",
                "category": "GENERAL",
                "is_working_professional": False,
                "applying_track": "INTERNSHIP",
                "target_domain": "DATA_SCIENCE",
            },
        },
    )
    assert registration.status_code == 201, registration.text

    approval = await client.post(
        f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
        headers=admin_headers,
        json={"decision": "APPROVED"},
    )
    assert approval.status_code == 200, approval.text

    login = await client.post(
        "/api/v1/auth/sso-login",
        json={
            "email": email,
            "password": "TestPassword123!",
            "role": "STUDENT",
        },
    )
    assert login.status_code == 200, login.text

    student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # GET /me is intentionally read-only: it verifies the Student record
    # created by the explicit signup workflow above.
    workspace = await client.get(
        "/api/v1/students/me",
        headers=student_headers,
    )
    assert workspace.status_code == 200, workspace.text
    assert workspace.json().get("roll_number") == roll_number

    return student_headers


async def register_approved_examiner(
    client: AsyncClient,
    admin_headers: dict[str, str],
    *,
    email: str,
    full_name: str,
) -> None:
    registration = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "role": "EXAMINER",
            "password": "ExaminerPass_123!",
            "organization_or_dept": "Test Panel",
        },
    )
    assert registration.status_code == 201, registration.text

    approval = await client.post(
        f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
        headers=admin_headers,
        json={"decision": "APPROVED"},
    )
    assert approval.status_code == 200, approval.text


@pytest.mark.asyncio
async def test_single_student_slot_locking():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]
    test_slot_id = f"test-lock-slot-{suffix}"
    second_test_slot_id = f"test-lock-slot-b-{suffix}"

    student_a_email = f"slotlock.a.{suffix}@ds.study.iitm.ac.in"
    student_b_email = f"slotlock.b.{suffix}@ds.study.iitm.ac.in"
    student_a_roll = f"SLA{suffix.upper()}"
    student_b_roll = f"SLB{suffix.upper()}"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Unauthenticated booking must be rejected
        unauth_book = await client.post(
            f"/api/v1/portal-state/examiner-slots/{test_slot_id}/book",
            json={},
        )
        assert unauth_book.status_code == 401

        # Login as ADMIN
        login_res = await client.post(
            "/api/v1/auth/sso-login",
            json={"email": "placement.admin@iitm.ac.in", "password": "123456", "role": "ADMIN"},
        )
        assert login_res.status_code == 200
        admin_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # Register two examiners
        examiner_a_email = f"slotlock.examiner.a.{suffix}@test.iitm.ac.in"
        examiner_b_email = f"slotlock.examiner.b.{suffix}@test.iitm.ac.in"

        async def register_examiner(email: str, name: str) -> dict:
            registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "full_name": name,
                    "role": "EXAMINER",
                    "password": "ExaminerPass_123!",
                    "organization_or_dept": "Test Panel",
                },
            )
            assert registration.status_code == 201, registration.text

            approval = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert approval.status_code == 200, approval.text

            login = await client.post(
                "/api/v1/auth/sso-login",
                json={
                    "email": email,
                    "password": "ExaminerPass_123!",
                    "role": "EXAMINER",
                },
            )
            assert login.status_code == 200, login.text

            return {"Authorization": f"Bearer {login.json()['access_token']}"}

        examiner_a_headers = await register_examiner(examiner_a_email, "Slot Lock Examiner A")
        examiner_b_headers = await register_examiner(examiner_b_email, "Slot Lock Examiner B")

        # Create canonical Student records through explicit signup.
        headers_a = await register_approved_student(
            client,
            admin_headers,
            email=student_a_email,
            full_name="Student A",
            roll_number=student_a_roll,
        )
        headers_b = await register_approved_student(
            client,
            admin_headers,
            email=student_b_email,
            full_name="Student B",
            roll_number=student_b_roll,
        )

        await qualify_for_viva(student_a_email, student_a_roll)
        await qualify_for_viva(student_b_email, student_b_roll)

        # ADMIN cannot book a student slot
        admin_book = await client.post(
            f"/api/v1/portal-state/examiner-slots/{test_slot_id}/book",
            headers=admin_headers,
            json={},
        )
        assert admin_book.status_code == 403

        try:
            # Create examiner availability through the dedicated endpoint.
            availability_res = await client.post(
                "/api/v1/portal-state/examiner-slots/availability/bulk",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            "id": test_slot_id,
                            "instructorEmail": examiner_a_email,
                            "date": "2027-06-15",
                            "slotTime": "10:00 AM - 10:30 AM",
                        },
                        {
                            "id": second_test_slot_id,
                            "instructorEmail": examiner_b_email,
                            "date": "2027-06-16",
                            "slotTime": "11:00 AM - 11:30 AM",
                        },
                    ]
                },
            )
            assert availability_res.status_code == 200, availability_res.text
            assert availability_res.json()["created"] == 2

            # Verify availability was persisted in the normalized table.
            async with AsyncSessionLocal() as session:
                normalized_a = await session.get(
                    OneOnOneSlotRecordModel,
                    test_slot_id,
                )
                normalized_b = await session.get(
                    OneOnOneSlotRecordModel,
                    second_test_slot_id,
                )

                for normalized in (normalized_a, normalized_b):
                    assert normalized is not None
                    assert normalized.status == "OPEN"
                    assert normalized.student_email is None
                    assert normalized.student_name is None

                assert normalized_a.instructor_email == examiner_a_email
                assert normalized_a.date == "2027-06-15"
                assert normalized_a.slot_time == "10:00 AM - 10:30 AM"

                assert normalized_b.instructor_email == examiner_b_email
                assert normalized_b.date == "2027-06-16"
                assert normalized_b.slot_time == "11:00 AM - 11:30 AM"

            # Verify the availability is present in the staff bootstrap.
            check_res = await client.get(
                f"/api/v1/portal-state/bootstrap?student_roll={student_a_roll}",
                headers=admin_headers,
            )
            assert check_res.status_code == 200

            bootstrap_slots = check_res.json().get("snapshot", {}).get("examinerSlots", [])
            bootstrap_slot_ids = {slot.get("id") for slot in bootstrap_slots}
            assert test_slot_id in bootstrap_slot_ids
            assert second_test_slot_id in bootstrap_slot_ids

            # Student must not be able to modify the shared examiner slot pool.
            student_state = await client.get(
                f"/api/v1/portal-state/bootstrap?student_roll={student_a_roll}",
                headers=headers_a,
            )
            assert student_state.status_code == 200

            student_payload = student_state.json()
            student_snap = dict(student_payload.get("snapshot") or {})
            student_slots = list(student_snap.get("examinerSlots") or [])

            # Attempt to delete the legitimate slot and inject a forged slot.
            student_snap["examinerSlots"] = [s for s in student_slots if s.get("id") != test_slot_id]
            forged_slot_id = f"forged-slot-{suffix}"
            student_snap["examinerSlots"].append(
                {
                    "id": forged_slot_id,
                    "instructor": "Forged Examiner",
                    "date": "2027-06-16",
                    "slotTime": "11:00 AM - 11:30 AM",
                    "status": "OPEN",
                }
            )

            student_payload["snapshot"] = student_snap

            tamper_res = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers_a,
                json=student_payload,
            )
            assert tamper_res.status_code == 403, tamper_res.text

            # Verify the authoritative slot pool remains unchanged.
            admin_check = await client.get(
                f"/api/v1/portal-state/bootstrap?student_roll={student_a_roll}",
                headers=admin_headers,
            )
            assert admin_check.status_code == 200

            admin_slots = admin_check.json().get("snapshot", {}).get("examinerSlots", [])
            admin_slot_ids = {s.get("id") for s in admin_slots}

            assert test_slot_id in admin_slot_ids
            assert forged_slot_id not in admin_slot_ids

            # Student B cannot book the same slot
            # Student B books a different slot.
            book_b_second = await client.post(
                f"/api/v1/portal-state/examiner-slots/{second_test_slot_id}/book",
                headers=headers_b,
                json={},
            )
            assert book_b_second.status_code == 200, book_b_second.text

            assert book_b_second.json()["slot"]["requestedByEmail"].lower() == student_b_email.lower()

            # Student A books the original slot after Student B's booking.
            book_a_again = await client.post(
                f"/api/v1/portal-state/examiner-slots/{test_slot_id}/book",
                headers=headers_a,
                json={
                    "studentEmail": "forged@example.com",
                    "studentName": "Forged Identity",
                },
            )
            assert book_a_again.status_code == 200, book_a_again.text
            assert book_a_again.json()["slot"]["status"] == "REQUESTED"
            assert book_a_again.json()["slot"]["requestedByEmail"].lower() == student_a_email.lower()

            # Capture an OPEN snapshot before booking, to simulate a stale client.
            stale_state_res = await client.get(
                f"/api/v1/portal-state/bootstrap?student_roll={student_a_roll}",
                headers=admin_headers,
            )

            assert stale_state_res.status_code == 200, stale_state_res.text

            stale_payload = stale_state_res.json()
            stale_snap = dict(stale_payload.get("snapshot") or {})
            stale_slots = [dict(slot) for slot in stale_snap.get("examinerSlots", [])]
            stale_payload["snapshot"] = stale_snap

            stale_target = next(slot for slot in stale_slots if slot.get("id") == test_slot_id)
            stale_target["status"] = "OPEN"
            stale_target.pop("requestedByEmail", None)
            stale_target.pop("requestedByName", None)
            stale_snap["examinerSlots"] = stale_slots

            stale_sync_res = await client.put(
                "/api/v1/portal-state/sync",
                headers=admin_headers,
                json=stale_payload,
            )
            assert stale_sync_res.status_code == 200, stale_sync_res.text

            async with AsyncSessionLocal() as session:
                requested_record = await session.get(
                    OneOnOneSlotRecordModel,
                    test_slot_id,
                )
                assert requested_record is not None
                assert requested_record.status == "REQUESTED"
                assert requested_record.student_email.lower() == student_a_email.lower()
            # Student B cannot book another slot after already booking one.
            book_b_again = await client.post(
                f"/api/v1/portal-state/examiner-slots/{test_slot_id}/book",
                headers=headers_b,
                json={},
            )
            assert book_b_again.status_code == 409

            # Student A must not see Student B's identity in the shared slot list.
            response_slots = book_a_again.json()["examinerSlots"]
            student_b_slot = next(s for s in response_slots if s.get("id") == second_test_slot_id)

            assert student_b_slot["status"] == "REQUESTED"
            assert "requestedByEmail" not in student_b_slot
            assert "requestedByName" not in student_b_slot

            # A student cannot approve their own requested slot.
            student_approval = await client.post(
                f"/api/v1/portal-state/examiner-slots/{test_slot_id}/approve",
                headers=headers_a,
            )
            assert student_approval.status_code == 403

            # ADMIN approves the requested slot.
            approval_res = await client.post(
                f"/api/v1/portal-state/examiner-slots/{test_slot_id}/approve",
                headers=admin_headers,
            )
            assert approval_res.status_code == 200, approval_res.text
            assert approval_res.json()["slot"]["status"] == "ALLOTTED"

            # The same slot cannot be approved twice.
            duplicate_approval = await client.post(
                f"/api/v1/portal-state/examiner-slots/{test_slot_id}/approve",
                headers=admin_headers,
            )
            assert duplicate_approval.status_code == 409

            # Verify the normalized session record was created.
            async with AsyncSessionLocal() as session:
                normalized_slot = await session.get(
                    OneOnOneSlotRecordModel,
                    test_slot_id,
                )

                assert normalized_slot is not None
                assert normalized_slot.student_email.lower() == student_a_email.lower()
                assert normalized_slot.instructor_email == examiner_a_email
                assert normalized_slot.status == "ALLOTTED"
            # Assigned examiner A must see the approved slot.
            examiner_a_state = await client.get(
                "/api/v1/portal-state/bootstrap",
                headers=examiner_a_headers,
            )
            assert examiner_a_state.status_code == 200

            examiner_a_slots = examiner_a_state.json().get("snapshot", {}).get("oneOnOneSlots", [])
            assert any(s.get("id") == test_slot_id for s in examiner_a_slots)

            # Unrelated examiner B must not see the approved slot.
            examiner_b_state = await client.get(
                "/api/v1/portal-state/bootstrap",
                headers=examiner_b_headers,
            )
            assert examiner_b_state.status_code == 200

            examiner_b_slots = examiner_b_state.json().get("snapshot", {}).get("oneOnOneSlots", [])
            assert not any(s.get("id") == test_slot_id for s in examiner_b_slots)

            # Student A must see their approved slot.
            student_a_state = await client.get(
                "/api/v1/portal-state/bootstrap",
                headers=headers_a,
            )
            assert student_a_state.status_code == 200

            student_a_slots = student_a_state.json().get("snapshot", {}).get("oneOnOneSlots", [])
            assert any(s.get("id") == test_slot_id for s in student_a_slots)

        finally:
            # Cleanup test slot using ADMIN
            verify_res = await client.get(
                f"/api/v1/portal-state/bootstrap?student_roll={student_a_roll}",
                headers=admin_headers,
            )
            if verify_res.status_code == 200:
                clean_payload = verify_res.json()
                clean_snap = clean_payload.get("snapshot") or {}
                clean_snap["examinerSlots"] = [
                    s
                    for s in (clean_snap.get("examinerSlots") or [])
                    if s.get("id") not in {test_slot_id, second_test_slot_id}
                ]
                clean_payload["snapshot"] = clean_snap

                await client.put(
                    "/api/v1/portal-state/sync",
                    headers=admin_headers,
                    json=clean_payload,
                )

            # Clean up normalized session records
            async with AsyncSessionLocal() as session:
                normalized_slot = await session.get(
                    OneOnOneSlotRecordModel,
                    test_slot_id,
                )
                if normalized_slot is not None:
                    await session.delete(normalized_slot)

                second_normalized_slot = await session.get(
                    OneOnOneSlotRecordModel,
                    second_test_slot_id,
                )
                if second_normalized_slot is not None:
                    await session.delete(second_normalized_slot)

                await session.commit()


@pytest.mark.asyncio
async def test_clear_pool_deletes_only_open_slots():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    slot_ids = {
        status: f"clear-{status.lower()}-{suffix}"
        for status in ("OPEN", "REQUESTED", "ALLOTTED", "COMPLETED")
    }

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert login.status_code == 200, login.text

        admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        async with AsyncSessionLocal() as session:
            for status, slot_id in slot_ids.items():
                session.add(
                    OneOnOneSlotRecordModel(
                        id=slot_id,
                        student_email=(
                            None if status == "OPEN" else f"{status.lower()}.{suffix}@test.iitm.ac.in"
                        ),
                        student_name=None if status == "OPEN" else f"{status} Student",
                        date="2027-07-15",
                        slot_time="10:00 AM - 10:30 AM",
                        instructor="Test Examiner",
                        instructor_email="clear.pool.examiner@test.iitm.ac.in",
                        status=status,
                    )
                )

            snapshot = await session.get(
                PortalStateSnapshot,
                "GLOBAL_PORTAL_STATE",
            )

            if snapshot is None:
                snapshot = PortalStateSnapshot(
                    scope_key="GLOBAL_PORTAL_STATE",
                    payload={},
                )
                session.add(snapshot)

            payload = dict(snapshot.payload or {})
            existing_slots = list(payload.get("examinerSlots") or [])

            payload["examinerSlots"] = existing_slots + [
                {
                    "id": slot_id,
                    "instructor": "Test Examiner",
                    "instructorEmail": "clear.pool.examiner@test.iitm.ac.in",
                    "date": "2027-07-15",
                    "slotTime": "10:00 AM - 10:30 AM",
                    "status": status,
                }
                for status, slot_id in slot_ids.items()
            ]

            snapshot.payload = payload
            await session.commit()

        response = await client.delete(
            "/api/v1/portal-state/examiner-slots/open",
            headers=admin_headers,
        )

        assert response.status_code == 200, response.text
        assert response.json()["deleted_count"] >= 1

        async with AsyncSessionLocal() as session:
            for status, slot_id in slot_ids.items():
                record = await session.get(
                    OneOnOneSlotRecordModel,
                    slot_id,
                )

                if status == "OPEN":
                    assert record is None
                else:
                    assert record is not None
                    assert record.status == status

            snapshot = await session.get(
                PortalStateSnapshot,
                "GLOBAL_PORTAL_STATE",
            )
            remaining_slots = snapshot.payload.get("examinerSlots", [])

            remaining_ids = {slot.get("id") for slot in remaining_slots}

            assert slot_ids["OPEN"] not in remaining_ids
            assert slot_ids["REQUESTED"] in remaining_ids
            assert slot_ids["ALLOTTED"] in remaining_ids
            assert slot_ids["COMPLETED"] in remaining_ids

            # Remove the test records and snapshot entries.
            snapshot.payload = {
                **snapshot.payload,
                "examinerSlots": [
                    slot for slot in remaining_slots if slot.get("id") not in set(slot_ids.values())
                ],
            }

            for status, slot_id in slot_ids.items():
                record = await session.get(
                    OneOnOneSlotRecordModel,
                    slot_id,
                )
                if record is not None:
                    await session.delete(record)

            await session.commit()


@pytest.mark.asyncio
async def test_bulk_direct_examiner_allotment_creates_sessions():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    student_a_email = f"bulk.a.{suffix}@ds.study.iitm.ac.in"
    student_b_email = f"bulk.b.{suffix}@ds.study.iitm.ac.in"
    student_a_roll = f"BKA{suffix.upper()}"
    student_b_roll = f"BKB{suffix.upper()}"
    examiner_email = f"bulk.examiner.{suffix}@test.iitm.ac.in"

    created_slot_ids = []

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as ADMIN
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        try:
            snapshot_init = await client.put(
                "/api/v1/portal-state/sync",
                headers=admin_headers,
                json={
                    "studentRoll": student_a_roll,
                    "snapshot": {"examinerSlots": []},
                },
            )
            assert snapshot_init.status_code == 200, snapshot_init.text

            # Register and approve the examiner
            registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": examiner_email,
                    "full_name": "Bulk Test Examiner",
                    "role": "EXAMINER",
                    "password": "ExaminerPass_123!",
                    "organization_or_dept": "Test Panel",
                },
            )
            assert registration.status_code == 201, registration.text

            approval = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert approval.status_code == 200, approval.text

            # Create both canonical Student records through explicit signup.
            await register_approved_student(
                client,
                admin_headers,
                email=student_a_email,
                full_name="Bulk Student A",
                roll_number=student_a_roll,
            )
            await register_approved_student(
                client,
                admin_headers,
                email=student_b_email,
                full_name="Bulk Student B",
                roll_number=student_b_roll,
            )
            await qualify_for_viva(student_a_email, student_a_roll)
            await qualify_for_viva(student_b_email, student_b_roll)

            # Submit both direct allotments in one batch
            allotment = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            "student_email": student_a_email,
                            "instructor_email": examiner_email,
                            "date": "2027-07-15",
                            "slot_time": "10:00 AM - 10:30 AM",
                        },
                        {
                            "student_email": student_b_email,
                            "instructor_email": examiner_email,
                            "date": "2027-07-15",
                            "slot_time": "11:00 AM - 11:30 AM",
                        },
                    ]
                },
            )

            assert allotment.status_code == 200, allotment.text

            result = allotment.json()
            assert result["status"] == "allotted"
            assert result["created"] == 2
            assert result["updated"] == 0
            assert len(result["slots"]) == 2

            created_slot_ids.extend(slot["id"] for slot in result["slots"])

            for slot in result["slots"]:
                assert slot["status"] == "ALLOTTED"
                assert slot["instructorEmail"].lower() == examiner_email.lower()

            # Verify both sessions were persisted in the database
            async with AsyncSessionLocal() as session:
                for slot_id in created_slot_ids:
                    record = await session.get(
                        OneOnOneSlotRecordModel,
                        slot_id,
                    )
                    assert record is not None
                    assert record.status == "ALLOTTED"
                    assert record.instructor_email.lower() == examiner_email.lower()

        finally:
            # Remove only the session records created by this test
            async with AsyncSessionLocal() as session:
                for slot_id in created_slot_ids:
                    record = await session.get(
                        OneOnOneSlotRecordModel,
                        slot_id,
                    )
                    if record is not None:
                        await session.delete(record)
                await session.commit()


@pytest.mark.asyncio
async def test_bulk_direct_examiner_allotment_rejects_invalid_batches_atomically():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    student_a_email = f"bulksec.a.{suffix}@ds.study.iitm.ac.in"
    student_b_email = f"bulksec.b.{suffix}@ds.study.iitm.ac.in"
    student_a_roll = f"BSA{suffix.upper()}"
    student_b_roll = f"BSB{suffix.upper()}"
    examiner_email = f"bulksec.examiner.{suffix}@test.iitm.ac.in"
    pending_examiner_email = f"bulksec.pending.{suffix}@test.iitm.ac.in"
    unknown_student_email = f"bulksec.unknown.{suffix}@ds.study.iitm.ac.in"
    unknown_examiner_email = f"bulksec.unknown.{suffix}@test.iitm.ac.in"

    created_slot_ids = []

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        try:
            snapshot_init = await client.put(
                "/api/v1/portal-state/sync",
                headers=admin_headers,
                json={
                    "studentRoll": student_a_roll,
                    "snapshot": {"examinerSlots": []},
                },
            )
            assert snapshot_init.status_code == 200, snapshot_init.text

            # Register and approve one examiner.
            registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": examiner_email,
                    "full_name": "Bulk Security Examiner",
                    "role": "EXAMINER",
                    "password": "ExaminerPass_123!",
                    "organization_or_dept": "Test Panel",
                },
            )
            assert registration.status_code == 201, registration.text

            approval = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert approval.status_code == 200, approval.text

            # Register another examiner but leave the account unapproved.
            pending_registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": pending_examiner_email,
                    "full_name": "Pending Bulk Examiner",
                    "role": "EXAMINER",
                    "password": "ExaminerPass_123!",
                    "organization_or_dept": "Test Panel",
                },
            )
            assert pending_registration.status_code == 201, pending_registration.text

            # Create both canonical Student records through explicit signup.
            await register_approved_student(
                client,
                admin_headers,
                email=student_a_email,
                full_name="Bulk Security Student A",
                roll_number=student_a_roll,
            )
            await register_approved_student(
                client,
                admin_headers,
                email=student_b_email,
                full_name="Bulk Security Student B",
                roll_number=student_b_roll,
            )
            await qualify_for_viva(student_a_email, student_a_roll)
            await qualify_for_viva(student_b_email, student_b_roll)

            base_slot = {
                "student_email": student_a_email,
                "instructor_email": examiner_email,
                "date": "2027-08-15",
                "slot_time": "10:00 AM - 10:30 AM",
            }

            # Unknown student must be rejected.
            unknown_student = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={"slots": [{**base_slot, "student_email": unknown_student_email}]},
            )
            assert unknown_student.status_code == 404, unknown_student.text

            # Unknown examiner must be rejected.
            unknown_examiner = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={"slots": [{**base_slot, "instructor_email": unknown_examiner_email}]},
            )
            assert unknown_examiner.status_code == 404, unknown_examiner.text

            # Registered but unapproved examiner must be rejected.
            unapproved_examiner = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={"slots": [{**base_slot, "instructor_email": pending_examiner_email}]},
            )
            assert unapproved_examiner.status_code == 403, unapproved_examiner.text

            # A student cannot appear twice in one batch.
            duplicate_student = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        base_slot,
                        {
                            **base_slot,
                            "date": "2027-08-16",
                            "slot_time": "11:00 AM - 11:30 AM",
                        },
                    ]
                },
            )
            assert duplicate_student.status_code == 409, duplicate_student.text

            # An examiner cannot be assigned to two students at the same
            # date and time in one batch.
            duplicate_examiner_time = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        base_slot,
                        {**base_slot, "student_email": student_b_email},
                    ]
                },
            )
            assert duplicate_examiner_time.status_code == 409, duplicate_examiner_time.text

            # Create one legitimate session for Student A.
            initial_allotment = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={"slots": [base_slot]},
            )
            assert initial_allotment.status_code == 200, initial_allotment.text
            assert initial_allotment.json()["created"] == 1
            created_slot_ids.extend(slot["id"] for slot in initial_allotment.json()["slots"])

            # Simulate stale evaluation data on an existing scheduled session.
            stale_slot_id = initial_allotment.json()["slots"][0]["id"]

            async with AsyncSessionLocal() as session:
                stale_record = await session.get(
                    OneOnOneSlotRecordModel,
                    stale_slot_id,
                )
                assert stale_record is not None

                stale_record.instructor_feedback = "Old feedback"
                stale_record.is_placement_ready = True
                stale_record.programming_rating = 5
                stale_record.data_science_rating = 4
                stale_record.communication_rating = 5
                stale_record.remedial_tasks = ["Old remedial task"]
                stale_record.completed_at = datetime.now(timezone.utc).isoformat()

                await session.commit()

            # Reassign the same scheduled session to a new time.
            reassignment = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            **base_slot,
                            "slot_time": "01:00 PM - 01:30 PM",
                        }
                    ]
                },
            )
            assert reassignment.status_code == 200, reassignment.text
            assert reassignment.json()["updated"] == 1

            async with AsyncSessionLocal() as session:
                reassigned_record = await session.get(
                    OneOnOneSlotRecordModel,
                    stale_slot_id,
                )
                assert reassigned_record is not None
                assert reassigned_record.slot_time == "01:00 PM - 01:30 PM"
                assert reassigned_record.status == "ALLOTTED"
                assert reassigned_record.instructor_feedback is None
                assert reassigned_record.is_placement_ready is None
                assert reassigned_record.programming_rating is None
                assert reassigned_record.data_science_rating is None
                assert reassigned_record.communication_rating is None
                assert reassigned_record.remedial_tasks == []
                assert reassigned_record.completed_at is None

            # A scheduled session with a linked evaluation cannot be reassigned.
            async with AsyncSessionLocal() as session:
                current_slot = await session.get(
                    OneOnOneSlotRecordModel,
                    stale_slot_id,
                )
                assert current_slot is not None

                current_slot.status = "SCHEDULED"

                evaluation = PortalExaminerEvaluationRecord(
                    id=f"EVAL-{uuid4().hex}",
                    slot_id=stale_slot_id,
                    student_roll=student_a_email.split("@")[0],
                    examiner_email=examiner_email,
                    skillsets=["Python"],
                    programming_rating=4,
                    data_science_rating=4,
                    communication_rating=4,
                    is_placement_ready=True,
                    performing_exceptionally_good=False,
                    remedial_tasks=[],
                    notes="Regression test evaluation",
                    evaluated_at=datetime.now(timezone.utc).isoformat(),
                )
                session.add(evaluation)
                await session.commit()

            protected_reassignment = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            **base_slot,
                            "slot_time": "02:00 PM - 02:30 PM",
                        }
                    ]
                },
            )
            assert protected_reassignment.status_code == 409, protected_reassignment.text

            async with AsyncSessionLocal() as session:
                protected_slot = await session.get(
                    OneOnOneSlotRecordModel,
                    stale_slot_id,
                )
                assert protected_slot is not None
                assert protected_slot.slot_time == "01:00 PM - 01:30 PM"
                assert protected_slot.status == "SCHEDULED"

            # The same examiner cannot be assigned to Student B at that
            # already-booked date and time.
            persisted_conflict = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            **base_slot,
                            "student_email": student_b_email,
                            "slot_time": "01:00 PM - 01:30 PM",
                        }
                    ]
                },
            )
            assert persisted_conflict.status_code == 409, persisted_conflict.text

            # If a later row is invalid, the earlier valid row must not
            # be inserted. This verifies whole-batch atomic validation.
            atomic_batch = await client.post(
                "/api/v1/portal-state/examiner-slots/bulk-allot",
                headers=admin_headers,
                json={
                    "slots": [
                        {
                            **base_slot,
                            "student_email": student_b_email,
                            "slot_time": "11:00 AM - 11:30 AM",
                        },
                        {
                            **base_slot,
                            "student_email": unknown_student_email,
                            "slot_time": "12:00 PM - 12:30 PM",
                        },
                    ]
                },
            )
            assert atomic_batch.status_code == 404, atomic_batch.text

            async with AsyncSessionLocal() as session:
                student_b_rows = (
                    (
                        await session.execute(
                            OneOnOneSlotRecordModel.__table__.select().where(
                                OneOnOneSlotRecordModel.student_email == student_b_email
                            )
                        )
                    )
                    .mappings()
                    .all()
                )

                assert not any(row["slot_time"] == "11:00 AM - 11:30 AM" for row in student_b_rows)

        finally:
            async with AsyncSessionLocal() as session:
                # Delete evaluations first: their FK uses ON DELETE SET NULL.
                if created_slot_ids:
                    await session.execute(
                        delete(PortalExaminerEvaluationRecord).where(
                            PortalExaminerEvaluationRecord.slot_id.in_(created_slot_ids)
                        )
                    )

                # Then delete only the appointment slots created by this test.
                for slot_id in created_slot_ids:
                    record = await session.get(
                        OneOnOneSlotRecordModel,
                        slot_id,
                    )
                    if record is not None:
                        await session.delete(record)

                await session.commit()


@pytest.mark.asyncio
async def test_bulk_examiner_availability_creation_and_duplicate_rejection():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    examiner_email = f"availability.{suffix}@test.iitm.ac.in"
    slot_ids = [
        f"availability-{suffix}-1",
        f"availability-{suffix}-2",
    ]

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text

        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        await register_approved_examiner(
            client,
            admin_headers,
            email=examiner_email,
            full_name="Availability Test Examiner",
        )

        response = await client.post(
            "/api/v1/portal-state/examiner-slots/availability/bulk",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "id": slot_ids[0],
                        "instructorEmail": examiner_email,
                        "date": "2027-08-10",
                        "slotTime": "10:00 AM - 10:30 AM",
                    },
                    {
                        "id": slot_ids[1],
                        "instructorEmail": examiner_email,
                        "date": "2027-08-10",
                        "slotTime": "11:00 AM - 11:30 AM",
                    },
                ]
            },
        )

        assert response.status_code == 200, response.text

        result = response.json()
        assert result["status"] == "created"
        assert result["created"] == 2
        assert len(result["slots"]) == 2

        for slot in result["slots"]:
            assert slot["status"] == "OPEN"
            assert slot["instructorEmail"].lower() == examiner_email.lower()
            assert "domain" not in slot

        # Verify normalized records and compatibility snapshot.
        async with AsyncSessionLocal() as session:
            for slot_id in slot_ids:
                record = await session.get(
                    OneOnOneSlotRecordModel,
                    slot_id,
                )
                assert record is not None
                assert record.status == "OPEN"
                assert record.student_email is None

            snapshot = await session.get(
                PortalStateSnapshot,
                "GLOBAL_PORTAL_STATE",
            )
            assert snapshot is not None

            snapshot_slots = snapshot.payload["examinerSlots"]
            stored_ids = {slot["id"] for slot in snapshot_slots if isinstance(slot, dict)}
            assert set(slot_ids).issubset(stored_ids)

        # A second availability entry at the same examiner/date/time
        # must be rejected.
        duplicate = await client.post(
            "/api/v1/portal-state/examiner-slots/availability/bulk",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "id": f"availability-{suffix}-duplicate",
                        "instructorEmail": examiner_email,
                        "date": "2027-08-10",
                        "slotTime": "10:00 AM - 10:30 AM",
                    }
                ]
            },
        )

        assert duplicate.status_code == 409, duplicate.text

        async with AsyncSessionLocal() as session:
            duplicate_record = await session.get(
                OneOnOneSlotRecordModel,
                f"availability-{suffix}-duplicate",
            )
            assert duplicate_record is None


@pytest.mark.asyncio
async def test_bulk_examiner_availability_rejects_invalid_batch_atomically():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    examiner_email = f"atomic.availability.{suffix}@test.iitm.ac.in"
    valid_slot_id = f"atomic-availability-{suffix}"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text

        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        await register_approved_examiner(
            client,
            admin_headers,
            email=examiner_email,
            full_name="Atomic Availability Examiner",
        )

        response = await client.post(
            "/api/v1/portal-state/examiner-slots/availability/bulk",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "id": valid_slot_id,
                        "instructorEmail": examiner_email,
                        "date": "2027-08-11",
                        "slotTime": "10:00 AM - 10:30 AM",
                    },
                    {
                        "id": f"invalid-availability-{suffix}",
                        "instructorEmail": f"unknown.{suffix}@test.iitm.ac.in",
                        "date": "2027-08-11",
                        "slotTime": "11:00 AM - 11:30 AM",
                    },
                ]
            },
        )

        assert response.status_code == 404, response.text

        # The valid first row must not have been inserted.
        async with AsyncSessionLocal() as session:
            record = await session.get(
                OneOnOneSlotRecordModel,
                valid_slot_id,
            )
            assert record is None


@pytest.mark.asyncio
async def test_bulk_direct_allotment_reuses_matching_open_availability():
    transport = ASGITransport(app=app)
    suffix = uuid4().hex[:8]

    student_email = f"reuse.student.{suffix}@ds.study.iitm.ac.in"
    student_roll = f"RSA{suffix.upper()}"
    examiner_email = f"reuse.examiner.{suffix}@test.iitm.ac.in"
    availability_id = f"reuse-availability-{suffix}"
    date_value = "2027-09-10"
    slot_time = "10:00 AM - 10:30 AM"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        await register_approved_examiner(
            client,
            admin_headers,
            email=examiner_email,
            full_name="Availability Reuse Examiner",
        )
        await register_approved_student(
            client,
            admin_headers,
            email=student_email,
            full_name="Availability Reuse Student",
            roll_number=student_roll,
        )
        await qualify_for_viva(student_email, student_roll)

        availability = await client.post(
            "/api/v1/portal-state/examiner-slots/availability/bulk",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "id": availability_id,
                        "instructorEmail": examiner_email,
                        "date": date_value,
                        "slotTime": slot_time,
                    }
                ]
            },
        )
        assert availability.status_code == 200, availability.text

        async with AsyncSessionLocal() as session:
            open_record = await session.get(
                OneOnOneSlotRecordModel,
                availability_id,
            )
            assert open_record is not None
            assert open_record.status == "OPEN"
            assert open_record.student_email is None

        allotment = await client.post(
            "/api/v1/portal-state/examiner-slots/bulk-allot",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "student_email": student_email,
                        "instructor_email": examiner_email,
                        "date": date_value,
                        "slot_time": slot_time,
                    }
                ]
            },
        )
        assert allotment.status_code == 200, allotment.text

        result = allotment.json()
        assert result["status"] == "allotted"
        assert result["created"] == 0
        assert result["updated"] == 1
        assert len(result["slots"]) == 1
        assert result["slots"][0]["id"] == availability_id
        assert result["slots"][0]["status"] == "ALLOTTED"

        async with AsyncSessionLocal() as session:
            matching_records = (
                (
                    await session.execute(
                        select(OneOnOneSlotRecordModel).where(
                            OneOnOneSlotRecordModel.instructor_email.ilike(examiner_email),
                            OneOnOneSlotRecordModel.date == date_value,
                            OneOnOneSlotRecordModel.slot_time == slot_time,
                        )
                    )
                )
                .scalars()
                .all()
            )

            assert len(matching_records) == 1
            assert matching_records[0].id == availability_id
            assert matching_records[0].status == "ALLOTTED"
            assert matching_records[0].student_email.lower() == student_email.lower()
