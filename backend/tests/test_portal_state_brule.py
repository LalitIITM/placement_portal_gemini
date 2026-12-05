import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.modules.iam.seed import ensure_base_seed
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    HelpdeskTicketRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    StudentProfileRecord,
)
from app.shared.database import AsyncSessionLocal, Base, engine


@pytest.fixture(autouse=True)
async def setup_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as session:
        await ensure_base_seed(session)
        await session.commit()
    yield


async def _auth_headers(client: AsyncClient) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/sso-login",
        json={"email": "placement.admin@iitm.ac.in", "password": "123456", "role": "ADMIN"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_portal_state_requires_auth_and_enforces_student_roll_ownership() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        unauth = await client.get("/api/v1/portal-state/bootstrap", params={"student_roll": "21F3001013"})
        assert unauth.status_code == 401

        admin_headers = await _auth_headers(client)
        create_stu = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "21f3001013@ds.study.iitm.ac.in",
                "full_name": "Test Student 21F3001013",
                "role": "STUDENT",
                "organization_or_dept": "IITM BS DS",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert create_stu.status_code in (200, 201, 409)

        stu_login = await client.post(
            "/api/v1/auth/sso-login",
            json={"email": "21f3001013@ds.study.iitm.ac.in", "password": "123456", "role": "STUDENT"},
        )
        assert stu_login.status_code == 200
        stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}

        forbidden_put = await client.put(
            "/api/v1/portal-state/sync",
            headers=stu_headers,
            json={"studentRoll": "23F1009999"},
        )
        assert forbidden_put.status_code == 403


@pytest.mark.asyncio
async def test_portal_state_roundtrip_persistence() -> None:
    """Verifies atomic persistence and bootstrap hydration across all normalized portal tables."""
    roll = "23F1009999"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        client.headers.update(await _auth_headers(client))
        boot = await client.get(
            "/api/v1/portal-state/bootstrap",
            params={"student_roll": roll, "scope_student_only": True},
        )
        assert boot.status_code == 200
        initial = boot.json()
        assert initial["studentRoll"] == roll
        assert len(initial["trainingStages"]) >= 1

        first_stage = dict(initial["trainingStages"][0])
        first_stage["obtainedMarks"] = 88
        first_stage["attemptsUsed"] = 1
        first_stage["statusText"] = "PASSED"

        sync_payload = {
            "studentRoll": roll,
            "trainingStages": [first_stage],
            "studentProfile": {
                "studentRoll": roll,
                "fullName": "Priya Nair",
                "iitmEmail": f"{roll.lower()}@ds.study.iitm.ac.in",
                "cgpa": "9.12",
                "skills": ["Python", "PostgreSQL", "FastAPI"],
            },
            "helpdeskTickets": [
                {
                    "id": "tkt-test-1",
                    "ticketNumber": "HD-9001",
                    "raisedByEmail": f"{roll.lower()}@ds.study.iitm.ac.in",
                    "raisedByName": "Priya Nair",
                    "raisedByRole": "STUDENT",
                    "category": "PLACEMENT",
                    "priority": "HIGH",
                    "subject": "Offer letter verification query",
                    "description": "Need confirmation on joining date clause.",
                    "status": "ESCALATED",
                    "assignedTo": "coordinator@iitm.ac.in",
                    "escalationCount": 1,
                    "comments": [
                        {
                            "id": "cmt-1",
                            "authorName": "Priya Nair",
                            "authorRole": "STUDENT",
                            "body": "Uploaded signed annexure.",
                            "createdAt": "2026-11-20T10:00:00Z",
                        }
                    ],
                }
            ],
            "snapshot": {
                "resumes": [
                    {
                        "id": "res-1",
                        "title": "ML Engineer Resume",
                        "targetRole": "ML Engineer",
                        "driveUrl": "https://example.com/res1.pdf",
                        "fileSize": "320 KB",
                        "updatedAt": "2026-11-20",
                        "isPrimary": True,
                    }
                ],
                "oneOnOneSlots": [
                    {
                        "id": "slot-1",
                        "studentEmail": f"{roll.lower()}@ds.study.iitm.ac.in",
                        "studentName": "Priya Nair",
                        "date": "2026-11-25",
                        "slotTime": "10:00 AM - 10:30 AM",
                        "instructor": "Dr. Kavita Menon",
                        "status": "SCHEDULED",
                    }
                ],
                "evaluations": [
                    {
                        "id": "eval-1",
                        "studentRoll": roll,
                        "examinerEmail": "examiner@iitm.ac.in",
                        "skillsets": ["Python", "SQL"],
                        "programmingRating": 5,
                        "dataScienceRating": 4,
                        "communicationRating": 5,
                        "isPlacementReady": True,
                        "performingExceptionallyGood": True,
                        "remedialTasks": [],
                        "notes": "Strong system design fundamentals.",
                        "evaluatedAt": "2026-11-20",
                    }
                ],
                "applications": [
                    {
                        "id": "app-1",
                        "jobId": "job-101",
                        "jobCode": "JOB-101",
                        "companyName": "Acme Analytics",
                        "jobTitle": "Data Scientist",
                        "roleType": "FULL_TIME",
                        "studentRoll": roll,
                        "studentName": "Priya Nair",
                        "studentCgpa": "9.12",
                        "resumeTitle": "ML Engineer Resume",
                        "status": "INTERVIEW_SCHEDULED",
                        "appliedAt": "2026-11-18",
                    }
                ],
                "interviews": [
                    {
                        "id": "int-1",
                        "applicationId": "app-1",
                        "studentRoll": roll,
                        "studentName": "Priya Nair",
                        "companyName": "Acme Analytics",
                        "jobTitle": "Data Scientist",
                        "roundNumber": 1,
                        "roundType": "TECHNICAL_1",
                        "mode": "ONLINE_MEET",
                        "scheduledAt": "2026-11-22T14:00:00Z",
                        "meetingLink": "https://meet.example.com/acme-r1",
                        "panelistName": "Rohan Kulkarni",
                        "status": "SCHEDULED",
                    }
                ],
                "offers": [
                    {
                        "id": "off-1",
                        "offerCode": "OFF-2026-01",
                        "applicationId": "app-1",
                        "studentRoll": roll,
                        "studentName": "Priya Nair",
                        "companyName": "Acme Analytics",
                        "roleTitle": "Data Scientist",
                        "roleType": "FULL_TIME",
                        "ctcLpa": 18.5,
                        "joiningDate": "2027-01-15",
                        "expiresAt": "2026-12-01",
                        "status": "ISSUED",
                    }
                ],
            },
        }

        sync_resp = await client.put("/api/v1/portal-state/sync", json=sync_payload)
        assert sync_resp.status_code == 200

        rehydrated_resp = await client.get(
            "/api/v1/portal-state/bootstrap",
            params={"student_roll": roll, "scope_student_only": True},
        )
        assert rehydrated_resp.status_code == 200
        data = rehydrated_resp.json()

        assert data["studentProfile"]["fullName"] == "Priya Nair"
        assert data["studentProfile"]["cgpa"] == "9.12"
        assert data["trainingStages"][0]["obtainedMarks"] == 88
        # An admin-created ticket must not appear in a student's scoped view.
        assert len(data["helpdeskTickets"]) == 0

        # The ticket must still persist in the admin's unrestricted view.
        admin_boot = await client.get(
            "/api/v1/portal-state/bootstrap",
            params={"student_roll": roll, "scope_student_only": False},
        )
        assert admin_boot.status_code == 200

        admin_data = admin_boot.json()
        assert len(admin_data["helpdeskTickets"]) == 1
        assert admin_data["helpdeskTickets"][0]["ticketNumber"] == "HD-9001"
        assert admin_data["helpdeskTickets"][0]["status"] == "OPEN"
        assert admin_data["helpdeskTickets"][0]["escalationCount"] == 0
        assert len(admin_data["helpdeskTickets"][0]["comments"]) == 0

        snap = data["snapshot"]
        assert len(snap["resumes"]) == 1
        assert snap["resumes"][0]["title"] == "ML Engineer Resume"
        # Normalized slots and evaluations cannot be written through generic sync.
        assert "oneOnOneSlots" not in snap
        assert "evaluations" not in snap
        assert len(snap["applications"]) == 1
        assert len(snap["interviews"]) == 1
        assert len(snap["offers"]) == 1
        assert snap["offers"][0]["ctcLpa"] == 18.5


@pytest.mark.asyncio
async def test_brule_09_max_two_training_stage_attempts() -> None:
    """BRULE-09: Rejects training stage updates exceeding 2 attempts with 409 Conflict."""
    roll = "23F1001009"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        client.headers.update(await _auth_headers(client))
        boot = await client.get("/api/v1/portal-state/bootstrap", params={"student_roll": roll})
        stage = dict(boot.json()["trainingStages"][0])

        # 2 attempts is allowed
        stage["attemptsUsed"] = 2
        ok_resp = await client.put(
            "/api/v1/portal-state/sync",
            json={"studentRoll": roll, "trainingStages": [stage]},
        )
        assert ok_resp.status_code == 200

        # 3 attempts violates BRULE-09
        stage["attemptsUsed"] = 3
        bad_resp = await client.put(
            "/api/v1/portal-state/sync",
            json={"studentRoll": roll, "trainingStages": [stage]},
        )
        assert bad_resp.status_code == 409
        assert "BRULE-09" in bad_resp.json()["detail"]


@pytest.mark.asyncio
async def test_student_cannot_modify_training_stage_results() -> None:
    """Students must not be able to alter coordinator-uploaded training results."""
    roll = "21F3001013"
    email = f"{roll.lower()}@ds.study.iitm.ac.in"
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        create_stu = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": email,
                "full_name": f"Test Student {roll}",
                "role": "STUDENT",
                "organization_or_dept": "IITM BS DS",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert create_stu.status_code in (200, 201, 409)

        login = await client.post(
            "/api/v1/auth/sso-login",
            json={"email": email, "password": "123456", "role": "STUDENT"},
        )
        assert login.status_code == 200
        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        boot = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student_headers,
            params={"student_roll": roll},
        )
        assert boot.status_code == 200

        original_stage = dict(boot.json()["trainingStages"][0])
        original_marks = original_stage["obtainedMarks"]
        original_attempts = original_stage["attemptsUsed"]
        original_status = original_stage["statusText"]

        tampered_stage = dict(original_stage)
        tampered_stage["obtainedMarks"] = original_marks + 1
        tampered_stage["attemptsUsed"] = 1 if original_attempts == 2 else 2
        tampered_stage["statusText"] = "TAMPERED"

        sync_resp = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": roll,
                "trainingStages": [tampered_stage],
            },
        )
        assert sync_resp.status_code == 200

        verify = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student_headers,
            params={"student_roll": roll},
        )
        assert verify.status_code == 200

        persisted_stage = next(
            stage for stage in verify.json()["trainingStages"] if stage["id"] == original_stage["id"]
        )

        assert persisted_stage["obtainedMarks"] == original_marks
        assert persisted_stage["attemptsUsed"] == original_attempts
        assert persisted_stage["statusText"] == original_status


@pytest.mark.asyncio
async def test_brule_55_max_three_resume_versions() -> None:
    """BRULE-55: Enforces maximum of 3 active resume versions per student."""
    roll = "23F1001055"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        client.headers.update(await _auth_headers(client))
        resumes = [
            {
                "id": f"res-{idx}",
                "title": f"Resume Version {idx}",
                "targetRole": "Data Analyst",
                "driveUrl": f"https://example.com/res-{idx}.pdf",
                "fileSize": "250 KB",
                "updatedAt": "2026-11-20",
                "isPrimary": idx == 1,
            }
            for idx in range(1, 4)
        ]
        ok_resp = await client.put(
            "/api/v1/portal-state/sync",
            json={"studentRoll": roll, "snapshot": {"resumes": resumes}},
        )
        assert ok_resp.status_code == 200

        resumes.append(
            {
                "id": "res-4",
                "title": "Resume Version 4",
                "targetRole": "SDE",
                "driveUrl": "https://example.com/res-4.pdf",
                "fileSize": "260 KB",
                "updatedAt": "2026-11-20",
                "isPrimary": False,
            }
        )
        bad_resp = await client.put(
            "/api/v1/portal-state/sync",
            json={"studentRoll": roll, "snapshot": {"resumes": resumes}},
        )
        assert bad_resp.status_code == 409
        assert "BRULE-55" in bad_resp.json()["detail"]


@pytest.mark.asyncio
async def test_brule_21_prevent_evaluator_slot_double_booking() -> None:
    """BRULE-21: Prevents double-booking an examiner for the same date and time."""
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        # Initialize the global portal-state snapshot required by bulk allotment.
        snapshot_init = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={
                "studentRoll": "23F1000001",
                "snapshot": {"examinerSlots": []},
            },
        )
        assert snapshot_init.status_code == 200, snapshot_init.text

        # Create two approved student accounts and initialize their profiles.
        for roll, name in [
            ("23F1000001", "Student One"),
            ("23F1000002", "Student Two"),
        ]:
            email = f"{roll.lower()}@ds.study.iitm.ac.in"

            response = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": "STUDENT",
                    "organization_or_dept": "IITM BS DS",
                    "approval_status": "APPROVED",
                    "password": "123456",
                },
            )
            assert response.status_code in (200, 201), response.text

            login = await client.post(
                "/api/v1/auth/sso-login",
                json={
                    "email": email,
                    "password": "123456",
                    "role": "STUDENT",
                },
            )
            assert login.status_code == 200, login.text

            student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
            workspace = await client.get(
                "/api/v1/students/me",
                headers=student_headers,
            )
            assert workspace.status_code == 200, workspace.text
            assert workspace.json()["roll_number"] == roll

        # Register and approve an examiner.
        examiner_email = "brule21.examiner@test.iitm.ac.in"
        examiner_password = "ExaminerPass_123!"

        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": examiner_email,
                "full_name": "BRULE-21 Test Examiner",
                "role": "EXAMINER",
                "password": examiner_password,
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

        # Book the first student's session.
        booking_payload = {
            "slots": [
                {
                    "student_roll_number": "23F1000001",
                    "instructor_email": examiner_email,
                    "date": "2026-12-10",
                    "slot_time": "11:00 AM - 11:30 AM",
                }
            ]
        }

        first_booking = await client.post(
            "/api/v1/portal-state/examiner-slots/bulk-allot",
            headers=admin_headers,
            json=booking_payload,
        )
        assert first_booking.status_code == 200, first_booking.text
        assert first_booking.json()["slots"][0]["id"]

        # The same examiner cannot be booked for another student
        # at the same date and time.
        second_booking = await client.post(
            "/api/v1/portal-state/examiner-slots/bulk-allot",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "student_roll_number": "23F1000002",
                        "instructor_email": examiner_email,
                        "date": "2026-12-10",
                        "slot_time": "11:00 AM - 11:30 AM",
                    }
                ]
            },
        )

        assert second_booking.status_code == 409
        assert "examiner already has a session" in second_booking.json()["detail"]


@pytest.mark.asyncio
async def test_brule_49_placed_student_application_lockout() -> None:
    """BRULE-49: Blocks new APPLIED job applications once a student accepts a FULL_TIME offer."""
    roll = "23F1001049"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        client.headers.update(await _auth_headers(client))
        # First persist an accepted full-time offer
        accepted_offer_payload = {
            "studentRoll": roll,
            "snapshot": {
                "applications": [
                    {
                        "id": "app-accepted",
                        "jobId": "job-ft-1",
                        "jobCode": "FT-01",
                        "companyName": "Zeta Corp",
                        "jobTitle": "Backend Engineer",
                        "roleType": "FULL_TIME",
                        "studentRoll": roll,
                        "studentName": "Kabir Verma",
                        "studentCgpa": "8.90",
                        "resumeTitle": "SDE Resume",
                        "status": "OFFER_ACCEPTED",
                        "appliedAt": "2026-11-10",
                    }
                ],
                "offers": [
                    {
                        "id": "off-accepted",
                        "offerCode": "OFF-FT-01",
                        "applicationId": "app-accepted",
                        "studentRoll": roll,
                        "studentName": "Kabir Verma",
                        "companyName": "Zeta Corp",
                        "roleTitle": "Backend Engineer",
                        "roleType": "FULL_TIME",
                        "ctcLpa": 20.0,
                        "joiningDate": "2027-02-01",
                        "expiresAt": "2026-12-05",
                        "status": "ACCEPTED",
                    }
                ],
            },
        }
        ok_resp = await client.put("/api/v1/portal-state/sync", json=accepted_offer_payload)
        assert ok_resp.status_code == 200

        # Now attempt to submit a brand-new application for the placed student
        new_app_payload = {
            "studentRoll": roll,
            "snapshot": {
                "applications": [
                    {
                        "id": "app-new-blocked",
                        "jobId": "job-ft-2",
                        "jobCode": "FT-02",
                        "companyName": "Beta Systems",
                        "jobTitle": "Platform Engineer",
                        "roleType": "FULL_TIME",
                        "studentRoll": roll,
                        "studentName": "Kabir Verma",
                        "studentCgpa": "8.90",
                        "resumeTitle": "SDE Resume",
                        "status": "APPLIED",
                        "appliedAt": "2026-11-20",
                    }
                ]
            },
        }
        bad_resp = await client.put("/api/v1/portal-state/sync", json=new_app_payload)
        assert bad_resp.status_code == 409
        assert "BRULE-49" in bad_resp.json()["detail"]


@pytest.mark.asyncio
async def test_activity_submission_identity_and_review_protection() -> None:
    roll = "26F3001234"
    student_email = f"{roll.lower()}@ds.study.iitm.ac.in"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        # Create student
        student_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": student_email,
                "full_name": "Activity Test Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert student_res.status_code == 201

        # Create Coordinator
        coordinator_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "activity.coordinator@iitm.ac.in",
                "full_name": "Activity Coordinator",
                "role": "PROGRAM_COORDINATOR",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert coordinator_res.status_code == 201

        # Login student
        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": student_email,
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert student_login.status_code == 200
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        # Login Coordinator
        coordinator_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "activity.coordinator@iitm.ac.in",
                "password": "123456",
                "role": "PROGRAM_COORDINATOR",
            },
        )
        assert coordinator_login.status_code == 200
        coordinator_headers = {"Authorization": f"Bearer {coordinator_login.json()['access_token']}"}

        submission = {
            "id": "ACT-SECURITY-001",
            "studentName": "Impersonated Student",
            "studentEmail": "another.student@iitm.ac.in",
            "activityId": "ACTIVITY-001",
            "evidenceFileName": "evidence.pdf",
            "evidenceFileType": "PDF",
            "evidenceFileSize": "100 KB",
            "proofUrl": "https://example.com/evidence.pdf",
            "completedDate": "2026-12-02",
            "reviewStatus": "APPROVED",
            "reviewerNote": "Fake approval",
        }

        # Student submits evidence with forged identity and review fields
        student_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": roll,
                "activitySubmissions": [submission],
            },
        )
        assert student_sync.status_code == 200

        async with AsyncSessionLocal() as db:
            record = await db.get(ActivityPointSubmissionRecord, "ACT-SECURITY-001")
            assert record is not None
            assert record.student_email == student_email
            assert record.student_name == "Activity Test Student"
            assert record.review_status == "PENDING_COORDINATOR"
            assert record.reviewer_note is None

        # Coordinator approves the submission
        approved_submission = {
            **submission,
            "studentName": "Activity Test Student",
            "studentEmail": student_email,
            "reviewStatus": "APPROVED",
            "reviewerNote": "Evidence verified by Coordinator",
        }
        coordinator_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=coordinator_headers,
            json={"activitySubmissions": [approved_submission]},
        )
        assert coordinator_sync.status_code == 200

        # Student attempts to overwrite the approved review
        submission["reviewStatus"] = "REJECTED"
        submission["reviewerNote"] = "Malicious overwrite"

        overwrite_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": roll,
                "activitySubmissions": [submission],
            },
        )
        assert overwrite_sync.status_code == 200

        async with AsyncSessionLocal() as db:
            record = await db.get(ActivityPointSubmissionRecord, "ACT-SECURITY-001")
            assert record is not None
            assert record.review_status == "APPROVED"
            assert record.reviewer_note == "Evidence verified by Coordinator"

        # Create a second student with a separate activity submission.
        second_email = "26f3001236@ds.study.iitm.ac.in"

        second_student = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": second_email,
                "full_name": "Second Activity Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert second_student.status_code == 201

        async with AsyncSessionLocal() as db:
            db.add(
                ActivityPointSubmissionRecord(
                    id="ACT-SECURITY-002",
                    student_name="Second Activity Student",
                    student_email=second_email,
                    activity_id="ACTIVITY-002",
                    evidence_file_name="private-evidence.pdf",
                    evidence_file_type="PDF",
                    evidence_file_size="200 KB",
                    completed_date="2026-12-02",
                    review_status="APPROVED",
                    reviewer_note="Private second student review",
                )
            )
            await db.commit()

        # First student must not see the second student's submission.
        bootstrap = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student_headers,
        )
        assert bootstrap.status_code == 200

        visible_submissions = bootstrap.json()["activitySubmissions"]
        visible_ids = {item["id"] for item in visible_submissions}

        assert "ACT-SECURITY-001" in visible_ids
        assert "ACT-SECURITY-002" not in visible_ids
        assert "Private second student review" not in str(bootstrap.json())


@pytest.mark.asyncio
async def test_student_cannot_override_profile_administrative_fields() -> None:
    roll = "26F3001235"
    student_email = f"{roll.lower()}@ds.study.iitm.ac.in"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        created = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": student_email,
                "full_name": "Profile Security Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert created.status_code == 201

        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": student_email,
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert login.status_code == 200
        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Establish administrative values directly in the database.
        async with AsyncSessionLocal() as db:
            db.add(
                StudentProfileRecord(
                    student_roll=roll,
                    full_name="Profile Security Student",
                    iitm_email=student_email,
                    cgpa="8.50",
                    active_backlogs=1,
                    is_suspended=True,
                    no_show_count=3,
                )
            )
            await db.commit()

        # Student attempts to remove suspension and reset no-show count.
        response = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": roll,
                "studentProfile": {
                    "studentRoll": roll,
                    "fullName": "Profile Security Student",
                    "iitmEmail": "forged@iitm.ac.in",
                    "cgpa": "9.50",
                    "activeBacklogs": 0,
                    "isSuspended": False,
                    "noShowCount": 0,
                },
            },
        )
        assert response.status_code == 200

        async with AsyncSessionLocal() as db:
            profile = await db.get(StudentProfileRecord, roll)
            assert profile is not None
            assert profile.is_suspended is True
            assert profile.no_show_count == 3
            assert profile.iitm_email == student_email
            # Self-declared academic fields remain editable.
            assert profile.cgpa == "9.50"
            assert profile.active_backlogs == 0


@pytest.mark.asyncio
async def test_helpdesk_ticket_identity_ownership_and_student_permissions() -> None:
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        # Create two students.
        for email, name in [
            ("21f3001013@ds.study.iitm.ac.in", "Student One"),
            ("21f3001014@ds.study.iitm.ac.in", "Student Two"),
        ]:
            res = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": "STUDENT",
                    "organization_or_dept": "IITM BS DS",
                    "approval_status": "APPROVED",
                    "password": "123456",
                },
            )
            assert res.status_code in (200, 201, 409)

        # Login as the first student.
        login1 = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "21f3001013@ds.study.iitm.ac.in",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert login1.status_code == 200
        student1_headers = {"Authorization": f"Bearer {login1.json()['access_token']}"}

        # Create a ticket with deliberately forged identity and privileged fields.
        create_payload = {
            "studentRoll": "21F3001013",
            "helpdeskTickets": [
                {
                    "id": "TKT-SEC-001",
                    "ticketNumber": "SEC-001",
                    "raisedByEmail": "victim@example.com",
                    "raisedByName": "Forged User",
                    "raisedByRole": "ADMIN",
                    "category": "PLACEMENT",
                    "priority": "URGENT",
                    "subject": "Test ticket",
                    "description": "Testing ticket security",
                    "status": "RESOLVED",
                    "assignedTo": "admin@example.com",
                    "escalationCount": 99,
                    "comments": [
                        {
                            "author": "Fake Admin",
                            "role": "ADMIN",
                            "text": "Forged comment",
                            "createdAt": "2026-01-01T00:00:00Z",
                        }
                    ],
                }
            ],
        }

        create_res = await client.put(
            "/api/v1/portal-state/sync",
            headers=student1_headers,
            json=create_payload,
        )
        assert create_res.status_code == 200

        async with AsyncSessionLocal() as session:
            ticket = await session.get(HelpdeskTicketRecord, "TKT-SEC-001")
            assert ticket is not None
            assert ticket.raised_by_email == "21f3001013@ds.study.iitm.ac.in"
            assert ticket.raised_by_name == "Student One"
            assert ticket.raised_by_role == "STUDENT"
            assert ticket.status == "OPEN"
            assert ticket.assigned_to is None
            assert ticket.escalation_count == 0
            assert ticket.comments == []

        # Student attempts to change protected fields and add a forged reply.
        update_payload = {
            "studentRoll": "21F3001013",
            "helpdeskTickets": [
                {
                    "id": "TKT-SEC-001",
                    "ticketNumber": "SEC-001",
                    "raisedByEmail": "victim@example.com",
                    "raisedByName": "Forged User",
                    "raisedByRole": "ADMIN",
                    "category": "PLACEMENT",
                    "priority": "URGENT",
                    "subject": "Updated subject",
                    "description": "Updated description",
                    "status": "RESOLVED",
                    "assignedTo": "attacker@example.com",
                    "escalationCount": 50,
                    "comments": [
                        {
                            "author": "Forged Admin",
                            "role": "ADMIN",
                            "text": "Please resolve this",
                            "createdAt": "2026-01-01T00:00:00Z",
                        }
                    ],
                }
            ],
        }

        update_res = await client.put(
            "/api/v1/portal-state/sync",
            headers=student1_headers,
            json=update_payload,
        )
        assert update_res.status_code == 200

        async with AsyncSessionLocal() as session:
            ticket = await session.get(HelpdeskTicketRecord, "TKT-SEC-001")
            assert ticket is not None
            assert ticket.status == "OPEN"
            assert ticket.priority == "URGENT"  # Original creation priority preserved.
            assert ticket.assigned_to is None
            assert ticket.escalation_count == 0
            assert len(ticket.comments) == 1
            assert ticket.comments[0]["author"] == "Student One"
            assert ticket.comments[0]["role"] == "STUDENT"
            assert ticket.comments[0]["text"] == "Please resolve this"

        # Login as the second student.
        login2 = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "21f3001014@ds.study.iitm.ac.in",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert login2.status_code == 200
        student2_headers = {"Authorization": f"Bearer {login2.json()['access_token']}"}

        # The second student cannot modify the first student's ticket.
        forbidden_res = await client.put(
            "/api/v1/portal-state/sync",
            headers=student2_headers,
            json={
                "studentRoll": "21F3001014",
                "helpdeskTickets": [
                    {
                        **update_payload["helpdeskTickets"][0],
                        "subject": "Unauthorised modification",
                    }
                ],
            },
        )
        assert forbidden_res.status_code == 403


@pytest.mark.asyncio
async def test_helpdesk_coordinator_can_manage_student_tickets() -> None:
    roll = "26F3001235"
    student_email = f"{roll.lower()}@ds.study.iitm.ac.in"
    coordinator_email = "helpdesk.coordinator@iitm.ac.in"

    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        # Create student.
        student_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": student_email,
                "full_name": "Helpdesk Test Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert student_res.status_code == 201

        # Create Coordinator.
        coordinator_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": coordinator_email,
                "full_name": "Helpdesk Coordinator",
                "role": "PROGRAM_COORDINATOR",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )
        assert coordinator_res.status_code == 201

        # Login student.
        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": student_email,
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert student_login.status_code == 200
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        # Login Coordinator.
        coordinator_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": coordinator_email,
                "password": "123456",
                "role": "PROGRAM_COORDINATOR",
            },
        )
        assert coordinator_login.status_code == 200
        coordinator_headers = {"Authorization": f"Bearer {coordinator_login.json()['access_token']}"}

        # Student creates a ticket.
        create_res = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": roll,
                "helpdeskTickets": [
                    {
                        "id": "TKT-STAFF-001",
                        "ticketNumber": "STAFF-001",
                        "raisedByEmail": student_email,
                        "raisedByName": "Helpdesk Test Student",
                        "raisedByRole": "STUDENT",
                        "category": "PLACEMENT",
                        "priority": "MEDIUM",
                        "subject": "Placement portal issue",
                        "description": "Unable to access placement application.",
                        "status": "OPEN",
                        "assignedTo": None,
                        "escalationCount": 0,
                        "comments": [],
                    }
                ],
            },
        )
        assert create_res.status_code == 200

        # Coordinator assigns, escalates and replies to the ticket.
        manage_res = await client.put(
            "/api/v1/portal-state/sync",
            headers=coordinator_headers,
            json={
                "studentRoll": roll,
                "helpdeskTickets": [
                    {
                        "id": "TKT-STAFF-001",
                        "ticketNumber": "STAFF-001",
                        "raisedByEmail": student_email,
                        "raisedByName": "Helpdesk Test Student",
                        "raisedByRole": "STUDENT",
                        "category": "PLACEMENT",
                        "priority": "HIGH",
                        "subject": "Placement portal issue",
                        "description": "Unable to access placement application.",
                        "status": "ESCALATED",
                        "assignedTo": coordinator_email,
                        "escalationCount": 1,
                        "comments": [
                            {
                                "author": "Forged Author",
                                "role": "ADMIN",
                                "text": "We are investigating your issue.",
                                "createdAt": "2026-01-01T00:00:00Z",
                            }
                        ],
                    }
                ],
            },
        )
        assert manage_res.status_code == 200

        # Verify the persisted ticket.
        async with AsyncSessionLocal() as session:
            ticket = await session.get(HelpdeskTicketRecord, "TKT-STAFF-001")

            assert ticket is not None
            assert ticket.raised_by_email == student_email
            assert ticket.status == "ESCALATED"
            assert ticket.priority == "HIGH"
            assert ticket.assigned_to == coordinator_email
            assert ticket.escalation_count == 1
            assert len(ticket.comments) == 1
            assert ticket.comments[0]["author"] == "Helpdesk Coordinator"
            assert ticket.comments[0]["role"] == "PROGRAM_COORDINATOR"
            assert ticket.comments[0]["text"] == "We are investigating your issue."


@pytest.mark.asyncio
async def test_helpdesk_ticket_visibility_by_role() -> None:
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        users = [
            ("21f3001021@ds.study.iitm.ac.in", "Visibility Student One", "STUDENT"),
            ("21f3001022@ds.study.iitm.ac.in", "Visibility Student Two", "STUDENT"),
            ("visibility.coordinator@iitm.ac.in", "Visibility Coordinator", "PROGRAM_COORDINATOR"),
        ]

        for email, name, role in users:
            res = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": role,
                    "approval_status": "APPROVED",
                    "password": "123456",
                },
            )
            assert res.status_code == 201

        async def login(email: str, role: str) -> dict[str, str]:
            response = await client.post(
                "/api/v1/auth/sso-login",
                json={"email": email, "password": "123456", "role": role},
            )
            assert response.status_code == 200
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        student1_email = users[0][0]
        student2_email = users[1][0]

        student1_headers = await login(student1_email, "STUDENT")
        student2_headers = await login(student2_email, "STUDENT")
        coordinator_headers = await login(
            "visibility.coordinator@iitm.ac.in",
            "PROGRAM_COORDINATOR",
        )

        # Each student creates one ticket.
        for ticket_id, ticket_number, email, headers in [
            ("TKT-VIS-001", "VIS-001", student1_email, student1_headers),
            ("TKT-VIS-002", "VIS-002", student2_email, student2_headers),
        ]:
            response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "studentRoll": email.split("@")[0].upper(),
                    "helpdeskTickets": [
                        {
                            "id": ticket_id,
                            "ticketNumber": ticket_number,
                            "raisedByEmail": email,
                            "raisedByName": "Test Student",
                            "raisedByRole": "STUDENT",
                            "category": "PLACEMENT",
                            "priority": "MEDIUM",
                            "subject": "Visibility test",
                            "description": "Testing ticket visibility",
                            "status": "OPEN",
                            "assignedTo": None,
                            "escalationCount": 0,
                            "comments": [],
                        }
                    ],
                },
            )
            assert response.status_code == 200

        # Student 1 cannot retrieve Student 2's ticket by changing the filter.
        student1_view = await client.get(
            "/api/v1/portal-state/helpdesk",
            headers=student1_headers,
            params={"student_email": student2_email},
        )
        assert student1_view.status_code == 200
        assert {t["id"] for t in student1_view.json()} == {"TKT-VIS-001"}

        # Student 2 sees only their own ticket.
        student2_view = await client.get(
            "/api/v1/portal-state/helpdesk",
            headers=student2_headers,
        )
        assert student2_view.status_code == 200
        assert {t["id"] for t in student2_view.json()} == {"TKT-VIS-002"}

        # Coordinator sees both tickets.
        coordinator_view = await client.get(
            "/api/v1/portal-state/helpdesk",
            headers=coordinator_headers,
        )
        assert coordinator_view.status_code == 200
        assert {t["id"] for t in coordinator_view.json()} == {
            "TKT-VIS-001",
            "TKT-VIS-002",
        }

        # Unauthenticated access is rejected.
        unauthenticated_view = await client.get("/api/v1/portal-state/helpdesk")
        assert unauthenticated_view.status_code == 401


@pytest.mark.asyncio
async def test_student_cannot_see_another_students_one_on_one_slots() -> None:
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        students = [
            ("21f3001031@ds.study.iitm.ac.in", "Slot Student One"),
            ("21f3001032@ds.study.iitm.ac.in", "Slot Student Two"),
        ]

        for email, name in students:
            response = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": "STUDENT",
                    "approval_status": "APPROVED",
                    "password": "123456",
                },
            )
            assert response.status_code == 201

        async def login(email: str) -> dict[str, str]:
            response = await client.post(
                "/api/v1/auth/sso-login",
                json={"email": email, "password": "123456", "role": "STUDENT"},
            )
            assert response.status_code == 200
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        student1_headers = await login(students[0][0])

        async with AsyncSessionLocal() as session:
            session.add_all(
                [
                    OneOnOneSlotRecordModel(
                        id="SLOT-PRIVATE-001",
                        student_email=students[0][0],
                        student_name=students[0][1],
                        date="2026-12-10",
                        slot_time="10:00 AM",
                        instructor="Instructor One",
                        status="COMPLETED",
                        instructor_feedback="Student One feedback",
                        is_placement_ready=True,
                        programming_rating=5,
                        data_science_rating=4,
                        communication_rating=5,
                        remedial_tasks=[],
                    ),
                    OneOnOneSlotRecordModel(
                        id="SLOT-PRIVATE-002",
                        student_email=students[1][0],
                        student_name=students[1][1],
                        date="2026-12-11",
                        slot_time="11:00 AM",
                        instructor="Instructor Two",
                        status="COMPLETED",
                        instructor_feedback="Private Student Two feedback",
                        is_placement_ready=False,
                        programming_rating=2,
                        data_science_rating=3,
                        communication_rating=2,
                        remedial_tasks=["Improve Python problem solving"],
                    ),
                ]
            )
            await session.commit()

        response = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student1_headers,
        )

        assert response.status_code == 200

        slots = response.json()["snapshot"]["oneOnOneSlots"]
        slot_ids = {slot["id"] for slot in slots}

        assert "SLOT-PRIVATE-001" in slot_ids
        assert "SLOT-PRIVATE-002" not in slot_ids

        response_text = str(response.json())
        assert "Private Student Two feedback" not in response_text
        assert "Improve Python problem solving" not in response_text


@pytest.mark.asyncio
async def test_examiner_evaluation_sync_enforces_role_and_identity():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        # Create a student account.
        await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "21f3001013@ds.study.iitm.ac.in",
                "full_name": "Test Student",
                "role": "STUDENT",
                "organization_or_dept": "IITM BS DS",
                "approval_status": "APPROVED",
                "password": "123456",
            },
        )

        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "21f3001013@ds.study.iitm.ac.in",
                "password": "123456",
                "role": "STUDENT",
            },
        )

        assert student_login.status_code == 200
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}
        workspace_resp = await client.get(
            "/api/v1/students/me",
            headers=student_headers,
        )
        assert workspace_resp.status_code == 200
        assert workspace_resp.json()["roll_number"] == "21F3001013"

        evaluation = {
            "id": "EVAL-SECURITY-001",
            "studentRoll": "21F3001013",
            "examinerEmail": "forged.examiner@iitm.ac.in",
            "skillsets": ["Python", "SQL"],
            "programmingRating": 4,
            "dataScienceRating": 5,
            "communicationRating": 4,
            "isPlacementReady": True,
            "performingExceptionallyGood": False,
            "remedialTasks": [],
            "notes": "Security regression test",
            "evaluatedAt": "2026-12-02",
        }

        # Student attempts to forge an examiner evaluation.
        student_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": "21F3001013",
                "snapshot": {"evaluations": [evaluation]},
            },
        )
        assert student_sync.status_code == 200

        async with AsyncSessionLocal() as db:
            from sqlalchemy import select

            result = await db.execute(
                select(PortalExaminerEvaluationRecord).where(
                    PortalExaminerEvaluationRecord.id == "EVAL-SECURITY-001"
                )
            )
            assert result.scalar_one_or_none() is None

        # Register an examiner.
        examiner_email = "security.examiner@test.iitm.ac.in"
        examiner_password = "ExaminerPass_123!"

        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": examiner_email,
                "full_name": "Security Test Examiner",
                "role": "EXAMINER",
                "password": examiner_password,
                "organization_or_dept": "Test Panel",
            },
        )
        assert registration.status_code == 201

        # Admin approves the examiner.
        approval = await client.post(
            f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert approval.status_code == 200

        examiner_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": examiner_email,
                "password": examiner_password,
                "role": "EXAMINER",
            },
        )
        assert examiner_login.status_code == 200
        assert examiner_login.json()["active_role"] == "EXAMINER"

        examiner_headers = {"Authorization": f"Bearer {examiner_login.json()['access_token']}"}

        # Examiner submits an evaluation with a forged email in the payload.
        # Generic portal sync must ignore examiner-supplied evaluations.
        examiner_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=examiner_headers,
            json={
                "studentRoll": "21F3001013",
                "snapshot": {"evaluations": [evaluation]},
            },
        )
        assert examiner_sync.status_code == 200

        async with AsyncSessionLocal() as db:
            from sqlalchemy import select

            result = await db.execute(
                select(PortalExaminerEvaluationRecord).where(
                    PortalExaminerEvaluationRecord.id == "EVAL-SECURITY-001"
                )
            )
            assert result.scalar_one_or_none() is None

        # Admin assigns a session to the authenticated examiner.
        slot_response = await client.post(
            "/api/v1/portal-state/examiner-slots/bulk-allot",
            headers=admin_headers,
            json={
                "slots": [
                    {
                        "student_roll_number": "21F3001013",
                        "instructor_email": examiner_email,
                        "date": "2026-12-10",
                        "slot_time": "10:00 AM",
                    }
                ]
            },
        )
        assert slot_response.status_code == 200, slot_response.text
        slot_id = slot_response.json()["slots"][0]["id"]

        # Submit through the dedicated endpoint.
        evaluation_response = await client.post(
            "/api/v1/training/examiner/evaluations",
            headers=examiner_headers,
            json={
                "student_roll_number": "21F3001013",
                "slot_id": slot_id,
                "skillsets_observed": ["Python", "SQL"],
                "programming_rating": 4,
                "data_science_rating": 5,
                "communication_rating": 4,
                "is_placement_ready": True,
                "performing_exceptionally_good": False,
                "remedial_tasks": [],
                "examiner_notes": "Security regression test",
            },
        )
        assert evaluation_response.status_code == 201, evaluation_response.text

        saved_id = evaluation_response.json()["id"]

        # The saved identity must come from the authenticated examiner.
        async with AsyncSessionLocal() as db:
            from sqlalchemy import select

            result = await db.execute(
                select(PortalExaminerEvaluationRecord).where(PortalExaminerEvaluationRecord.id == saved_id)
            )
            saved = result.scalar_one()
            assert saved.examiner_email == examiner_email
            assert saved.examiner_email != evaluation["examinerEmail"]


@pytest.mark.asyncio
async def test_examiner_bootstrap_isolates_assigned_sessions_and_evaluations() -> None:
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        async def register_and_login_examiner(email: str, name: str) -> dict[str, str]:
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
            assert registration.status_code == 201

            approval = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert approval.status_code == 200

            login_response = await client.post(
                "/api/v1/auth/sso-login",
                json={
                    "email": email,
                    "password": "ExaminerPass_123!",
                    "role": "EXAMINER",
                },
            )
            assert login_response.status_code == 200

            return {"Authorization": f"Bearer {login_response.json()['access_token']}"}

        examiner_a = "examiner.a.security@test.iitm.ac.in"
        examiner_b = "examiner.b.security@test.iitm.ac.in"

        headers_a = await register_and_login_examiner(examiner_a, "Examiner A")
        headers_b = await register_and_login_examiner(examiner_b, "Examiner B")

        async with AsyncSessionLocal() as db:
            db.add_all(
                [
                    OneOnOneSlotRecordModel(
                        id="EXAMINER-A-PRIVATE-SLOT",
                        student_email="21f3001041@ds.study.iitm.ac.in",
                        student_name="Student A",
                        date="2026-12-15",
                        slot_time="10:00 AM",
                        instructor="Examiner A",
                        instructor_email=examiner_a,
                        status="SCHEDULED",
                    ),
                    OneOnOneSlotRecordModel(
                        id="EXAMINER-B-PRIVATE-SLOT",
                        student_email="21f3001042@ds.study.iitm.ac.in",
                        student_name="Student B",
                        date="2026-12-15",
                        slot_time="11:00 AM",
                        instructor="Examiner B",
                        instructor_email=examiner_b,
                        status="SCHEDULED",
                    ),
                ]
            )

            db.add_all(
                [
                    PortalExaminerEvaluationRecord(
                        id="EXAMINER-A-PRIVATE-EVAL",
                        student_roll="21F3001041",
                        examiner_email=examiner_a,
                        skillsets=["Python"],
                        programming_rating=5,
                        data_science_rating=4,
                        communication_rating=5,
                        is_placement_ready=True,
                        performing_exceptionally_good=False,
                        remedial_tasks=[],
                        notes="Private evaluation A",
                        evaluated_at="2026-12-15",
                    ),
                    PortalExaminerEvaluationRecord(
                        id="EXAMINER-B-PRIVATE-EVAL",
                        student_roll="21F3001042",
                        examiner_email=examiner_b,
                        skillsets=["SQL"],
                        programming_rating=2,
                        data_science_rating=3,
                        communication_rating=2,
                        is_placement_ready=False,
                        performing_exceptionally_good=False,
                        remedial_tasks=["Improve SQL"],
                        notes="Private evaluation B",
                        evaluated_at="2026-12-15",
                    ),
                ]
            )
            await db.commit()

        response_a = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=headers_a,
        )
        response_b = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=headers_b,
        )

        assert response_a.status_code == 200
        assert response_b.status_code == 200

        data_a = response_a.json()["snapshot"]
        data_b = response_b.json()["snapshot"]

        slots_a = {s["id"] for s in data_a["oneOnOneSlots"]}
        slots_b = {s["id"] for s in data_b["oneOnOneSlots"]}

        evaluations_a = {e["id"] for e in data_a["evaluations"]}
        evaluations_b = {e["id"] for e in data_b["evaluations"]}

        assert slots_a == {"EXAMINER-A-PRIVATE-SLOT"}
        assert slots_b == {"EXAMINER-B-PRIVATE-SLOT"}

        assert evaluations_a == {"EXAMINER-A-PRIVATE-EVAL"}
        assert evaluations_b == {"EXAMINER-B-PRIVATE-EVAL"}

        assert "Private evaluation B" not in str(data_a)
        assert "Private evaluation A" not in str(data_b)
