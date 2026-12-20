import uuid
from datetime import datetime, timezone
from typing import TypedDict

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.iam.models import User
from app.modules.placement.models import OfferLetter, OfferStatus
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    HelpdeskTicketRecord,
    OneOnOneSlotRecordModel,
    PortalExaminerEvaluationRecord,
    PortalInterviewRecord,
    PortalJobApplicationRecord,
    PortalOfferLetterRecord,
    PortalStateSnapshot,
    StudentProfileRecord,
    StudentResumeRecord,
)
from app.modules.recruitment.models import (
    ApplicationStatus,
    JobApplication,
    JobDomain,
    JobPosting,
    JobRoleType,
    JobStatus,
)
from app.modules.student.models import ProgramType, Student, StudentProfile
from app.shared.database import AsyncSessionLocal

TestSessionLocal = AsyncSessionLocal


class SeededOfferWorkflow(TypedDict):
    job: JobPosting
    domain_application: JobApplication
    portal_application: PortalJobApplicationRecord
    canonical_offer: OfferLetter | None
    legacy_offer: PortalOfferLetterRecord | None


@pytest.fixture(autouse=True)
async def setup_db(isolated_test_database):
    yield


async def _auth_headers(client: AsyncClient) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/sso-login",
        json={"email": "placement.admin@iitm.ac.in", "password": "123456", "role": "ADMIN"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _add_canonical_student(db, user_id: uuid.UUID, roll: str) -> Student:
    student = Student(
        user_id=user_id,
        roll_number=roll,
        program=ProgramType.BS_DATA_SCIENCE,
    )
    student.profile = StudentProfile()
    db.add(student)
    return student


async def _student_auth_headers(client: AsyncClient) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/sso-login",
        json={
            "email": "22f3001234@ds.study.iitm.ac.in",
            "password": "123456",
            "role": "STUDENT",
        },
    )
    assert res.status_code == 200, res.text

    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def _seeded_student_auth_headers() -> dict[str, str]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await _student_auth_headers(client)


async def _seed_offer_workflow(
    db,
    student: Student,
    role_type: JobRoleType,
    label: str,
    *,
    canonical_offer: bool = True,
    legacy_offer: bool = True,
    canonical_status: OfferStatus = OfferStatus.ISSUED,
    legacy_status: str = OfferStatus.ISSUED.value,
) -> SeededOfferWorkflow:
    suffix = uuid.uuid4().hex[:8]
    job = JobPosting(
        id=uuid.uuid4(),
        job_code=f"BR35-{suffix}",
        company_name=f"BRULE {label} Company",
        title=f"BRULE {label} Role",
        role_type=role_type,
        domain=JobDomain.DATA_SCIENCE,
        location="Remote",
        compensation_label="Test compensation",
        description="Disposable offer policy test job.",
        min_cgpa=0,
        max_active_backlogs=10,
        allowed_levels=[student.current_level.value],
        status=JobStatus.OPEN,
    )
    domain_application = JobApplication(
        id=uuid.uuid4(),
        job_id=job.id,
        student_id=student.id,
        status=ApplicationStatus.OFFERED,
    )
    portal_application = PortalJobApplicationRecord(
        id=f"portal-app-{suffix}",
        job_id=str(job.id),
        job_code=job.job_code,
        company_name=job.company_name,
        job_title=job.title,
        role_type=role_type.value,
        student_roll=student.roll_number,
        student_name="Aarav Sharma",
        student_cgpa=str(student.cgpa),
        resume_title="Test Resume",
        status=ApplicationStatus.OFFERED.value,
        applied_at=datetime.now(timezone.utc).isoformat(),
    )
    offer_code = f"BR35-{suffix}"
    canonical = None
    legacy = None
    db.add_all([job, domain_application, portal_application])
    await db.flush()
    if canonical_offer:
        canonical = OfferLetter(
            id=uuid.uuid4(),
            offer_code=offer_code,
            application_id=domain_application.id,
            student_id=student.id,
            job_id=job.id,
            company_name=job.company_name,
            role_title=job.title,
            role_type=role_type.value,
            ctc_lpa=10,
            joining_date="2027-01-01",
            offer_expires_at="2026-12-31",
            status=canonical_status,
        )
        db.add(canonical)
    if legacy_offer:
        legacy = PortalOfferLetterRecord(
            id=f"legacy-offer-{suffix}",
            offer_code=offer_code,
            application_id=portal_application.id,
            student_roll=student.roll_number,
            student_name="Aarav Sharma",
            company_name=job.company_name,
            role_title=job.title,
            role_type=role_type.value,
            ctc_lpa=10,
            joining_date="2027-01-01",
            expires_at="2026-12-31",
            status=legacy_status,
        )
        db.add(legacy)
    await db.flush()
    return {
        "job": job,
        "domain_application": domain_application,
        "portal_application": portal_application,
        "canonical_offer": canonical,
        "legacy_offer": legacy,
    }


def _canonical_offer_record(workflow: SeededOfferWorkflow) -> OfferLetter:
    offer = workflow["canonical_offer"]
    assert offer is not None
    return offer


def _legacy_offer_record(workflow: SeededOfferWorkflow) -> PortalOfferLetterRecord:
    offer = workflow["legacy_offer"]
    assert offer is not None
    return offer


def _legacy_offer_payload(offer: PortalOfferLetterRecord, status_value: str) -> dict:
    return {
        "id": offer.id,
        "offerCode": offer.offer_code,
        "applicationId": offer.application_id,
        "studentRoll": offer.student_roll,
        "studentName": offer.student_name,
        "companyName": offer.company_name,
        "roleTitle": offer.role_title,
        "roleType": offer.role_type,
        "ctcLpa": offer.ctc_lpa,
        "joiningDate": offer.joining_date,
        "expiresAt": offer.expires_at,
        "status": status_value,
    }


def _new_open_job(student: Student, role_type: JobRoleType, label: str) -> JobPosting:
    suffix = uuid.uuid4().hex[:8]
    return JobPosting(
        id=uuid.uuid4(),
        job_code=f"BR49-{suffix}",
        company_name="BRULE 49 Test Company",
        title=f"BRULE 49 {label} Role",
        role_type=role_type,
        domain=JobDomain.DATA_SCIENCE,
        location="Remote",
        compensation_label="Test compensation",
        description="Disposable application lockout test job.",
        min_cgpa=0,
        max_active_backlogs=10,
        allowed_levels=[student.current_level.value],
        status=JobStatus.OPEN,
    )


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
        async with AsyncSessionLocal() as db:
            _add_canonical_student(
                db,
                uuid.UUID(create_stu.json()["user_id"]),
                "21F3001013",
            )
            await db.commit()

        stu_login = await client.post(
            "/api/v1/auth/sso-login",
            json={"email": "21f3001013@ds.study.iitm.ac.in", "password": "123456", "role": "STUDENT"},
        )
        assert stu_login.status_code == 200
        stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}

        mismatched_roll_put = await client.put(
            "/api/v1/portal-state/sync",
            headers=stu_headers,
            json={"studentRoll": "23F1009999"},
        )
        assert mismatched_roll_put.status_code == 200
        assert mismatched_roll_put.json()["student_roll"] == "21F3001013"


@pytest.mark.asyncio
async def test_portal_state_roundtrip_persistence() -> None:
    """Verifies atomic persistence and bootstrap hydration across all normalized portal tables."""
    roll = "23F1009999"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        client.headers.update(await _auth_headers(client))
        student_email = f"{roll.lower()}@ds.study.iitm.ac.in"
        student_created = await client.post(
            "/api/v1/admin/users",
            json={
                "email": student_email,
                "full_name": "Priya Nair",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert student_created.status_code == 201, student_created.text

        job_id = uuid.uuid4()
        async with AsyncSessionLocal() as db:
            student = Student(
                user_id=uuid.UUID(student_created.json()["user_id"]),
                roll_number=roll,
                program=ProgramType.BS_DATA_SCIENCE,
            )
            db.add(student)
            await db.flush()
            db.add(
                JobPosting(
                    id=job_id,
                    job_code="JOB-101",
                    company_name="Acme Analytics",
                    title="Data Scientist",
                    role_type=JobRoleType.FULL_TIME,
                    domain=JobDomain.DATA_SCIENCE,
                    location="Remote",
                    compensation_label="18.5 LPA",
                    description="Test data scientist role.",
                    min_cgpa=0,
                    max_active_backlogs=10,
                    allowed_levels=[student.current_level.value],
                    status=JobStatus.OPEN,
                )
            )
            await db.flush()
            db.add(
                JobApplication(
                    job_id=job_id,
                    student_id=student.id,
                    status=ApplicationStatus.INTERVIEW_SCHEDULED,
                )
            )
            db.add(
                PortalJobApplicationRecord(
                    id="app-1",
                    job_id=str(job_id),
                    job_code="JOB-101",
                    company_name="Acme Analytics",
                    job_title="Data Scientist",
                    role_type=JobRoleType.FULL_TIME.value,
                    student_roll=roll,
                    student_name="Priya Nair",
                    student_cgpa=str(student.cgpa),
                    resume_title="ML Engineer Resume",
                    status=ApplicationStatus.INTERVIEW_SCHEDULED.value,
                    applied_at="2026-11-18",
                )
            )
            await db.commit()

        seed_stages = await client.put(
            "/api/v1/portal-state/sync",
            json={
                "studentRoll": roll,
                "trainingStages": [
                    {
                        "id": "L1-S1",
                        "level": 1,
                        "stageNum": 1,
                        "title": "Placement Prep",
                        "description": "Video-based communication training",
                        "evaluationType": "MARKS",
                        "maxMarks": 20,
                        "minRequired": 14,
                        "obtainedMarks": 0,
                        "attemptsUsed": 0,
                        "maxAttempts": 2,
                        "statusText": "PENDING",
                    }
                ],
            },
        )
        assert seed_stages.status_code == 200, seed_stages.text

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
                        "jobId": str(job_id),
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

        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": student_email,
                "password": "StrongPass_123!",
                "role": "STUDENT",
            },
        )
        assert student_login.status_code == 200, student_login.text
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        rehydrated_resp = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student_headers,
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
        assert snap["oneOnOneSlots"] == []
        assert snap["evaluations"] == []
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
        seed_stages = await client.put(
            "/api/v1/portal-state/sync",
            json={
                "studentRoll": roll,
                "trainingStages": [
                    {
                        "id": "L1-S1",
                        "level": 1,
                        "stageNum": 1,
                        "title": "Placement Prep",
                        "description": "Video-based communication training",
                        "evaluationType": "MARKS",
                        "maxMarks": 20,
                        "minRequired": 14,
                        "obtainedMarks": 0,
                        "attemptsUsed": 0,
                        "maxAttempts": 2,
                        "statusText": "PENDING",
                    }
                ],
            },
        )
        assert seed_stages.status_code == 200, seed_stages.text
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
        async with AsyncSessionLocal() as db:
            student_user = (await db.execute(select(User).where(User.email == email))).scalar_one()

            existing_student = (
                await db.execute(select(Student).where(Student.user_id == student_user.id))
            ).scalar_one_or_none()

            if existing_student is None:
                _add_canonical_student(db, student_user.id, roll)

            await db.commit()
        seed_stages = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={
                "studentRoll": roll,
                "trainingStages": [
                    {
                        "id": "L1-S1",
                        "level": 1,
                        "stageNum": 1,
                        "title": "Placement Prep",
                        "description": "Video-based communication training",
                        "evaluationType": "MARKS",
                        "maxMarks": 20,
                        "minRequired": 14,
                        "obtainedMarks": 0,
                        "attemptsUsed": 0,
                        "maxAttempts": 2,
                        "statusText": "PENDING",
                    }
                ],
            },
        )
        assert seed_stages.status_code == 200, seed_stages.text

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
            # Add the student to the canonical database.
            async with AsyncSessionLocal() as db:
                _add_canonical_student(
                    db,
                    uuid.UUID(response.json()["user_id"]),
                    roll,
                )
                await db.commit()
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
        admin_headers = await _auth_headers(client)
        student_email = f"{roll.lower()}@ds.study.iitm.ac.in"
        student_created = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": student_email,
                "full_name": "Kabir Verma",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert student_created.status_code == 201, student_created.text

        first_job_id = uuid.uuid4()
        second_job_id = uuid.uuid4()
        async with AsyncSessionLocal() as db:
            student = Student(
                user_id=uuid.UUID(student_created.json()["user_id"]),
                roll_number=roll,
                program=ProgramType.BS_DATA_SCIENCE,
            )
            db.add(student)
            await db.flush()
            for job_id, code, title in (
                (first_job_id, "FT-01", "Backend Engineer"),
                (second_job_id, "FT-02", "Platform Engineer"),
            ):
                db.add(
                    JobPosting(
                        id=job_id,
                        job_code=code,
                        company_name="Zeta Corp" if code == "FT-01" else "Beta Systems",
                        title=title,
                        role_type=JobRoleType.FULL_TIME,
                        domain=JobDomain.SOFTWARE_DEVELOPMENT,
                        location="Remote",
                        compensation_label="20 LPA",
                        description="Test full-time role.",
                        min_cgpa=0,
                        max_active_backlogs=10,
                        allowed_levels=[student.current_level.value],
                        status=JobStatus.OPEN,
                    )
                )
            application = JobApplication(
                job_id=first_job_id,
                student_id=student.id,
                status=ApplicationStatus.OFFERED,
            )
            db.add(application)
            db.add(
                PortalJobApplicationRecord(
                    id="app-accepted",
                    job_id=str(first_job_id),
                    job_code="FT-01",
                    company_name="Zeta Corp",
                    job_title="Backend Engineer",
                    role_type=JobRoleType.FULL_TIME.value,
                    student_roll=roll,
                    student_name="Kabir Verma",
                    student_cgpa=str(student.cgpa),
                    resume_title="SDE Resume",
                    status=ApplicationStatus.OFFERED.value,
                    applied_at="2026-11-10",
                )
            )
            db.add(
                PortalOfferLetterRecord(
                    id="off-accepted",
                    offer_code="OFF-FT-01",
                    application_id="app-accepted",
                    student_roll=roll,
                    student_name="Kabir Verma",
                    company_name="Zeta Corp",
                    role_title="Backend Engineer",
                    role_type=JobRoleType.FULL_TIME.value,
                    ctc_lpa=20.0,
                    joining_date="2027-02-01",
                    expires_at="2026-12-05",
                    status="ISSUED",
                )
            )
            await db.commit()

        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": student_email,
                "password": "StrongPass_123!",
                "role": "STUDENT",
            },
        )
        assert student_login.status_code == 200
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}

        accepted_offer_payload = {
            "studentRoll": roll,
            "snapshot": {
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
        ok_resp = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json=accepted_offer_payload,
        )
        assert ok_resp.status_code == 200

        # Now attempt to submit a brand-new application for the placed student
        new_app_payload = {
            "studentRoll": roll,
            "snapshot": {
                "applications": [
                    {
                        "id": "app-new-blocked",
                        "jobId": str(second_job_id),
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
        bad_resp = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json=new_app_payload,
        )
        assert bad_resp.status_code == 409
        assert "BRULE-49" in bad_resp.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize("first_workflow", ["canonical", "portal"])
async def test_brule35_rejects_cross_workflow_second_acceptance(
    first_workflow: str,
) -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        first = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            f"br35-first-{first_workflow}",
            canonical_offer=first_workflow == "canonical",
            legacy_offer=first_workflow == "portal",
        )
        second = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            f"br35-second-{first_workflow}",
            canonical_offer=first_workflow == "portal",
            legacy_offer=first_workflow == "canonical",
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        if first_workflow == "canonical":
            first_response = await client.post(
                f"/api/v1/placement/offers/{_canonical_offer_record(first).id}/respond",
                headers=headers,
                json={"decision": "ACCEPTED"},
            )
        else:
            first_response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "snapshot": {"offers": [_legacy_offer_payload(_legacy_offer_record(first), "ACCEPTED")]}
                },
            )
        assert first_response.status_code == 200

        if first_workflow == "canonical":
            second_response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "snapshot": {"offers": [_legacy_offer_payload(_legacy_offer_record(second), "ACCEPTED")]}
                },
            )
        else:
            second_response = await client.post(
                f"/api/v1/placement/offers/{_canonical_offer_record(second).id}/respond",
                headers=headers,
                json={"decision": "ACCEPTED"},
            )

    assert second_response.status_code == 409
    assert "BRULE-35" in second_response.json()["detail"]
    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        assert refreshed_student is not None
        assert refreshed_student.is_placed is True
        if first_workflow == "canonical":
            first_offer = await db.get(OfferLetter, _canonical_offer_record(first).id)
            second_offer = await db.get(PortalOfferLetterRecord, _legacy_offer_record(second).id)
            assert first_offer is not None
            assert second_offer is not None
            assert first_offer.status == OfferStatus.ACCEPTED
            assert second_offer.status == "ISSUED"
        else:
            first_offer = await db.get(PortalOfferLetterRecord, _legacy_offer_record(first).id)
            second_offer = await db.get(OfferLetter, _canonical_offer_record(second).id)
            assert first_offer is not None
            assert second_offer is not None
            assert first_offer.status == "ACCEPTED"
            assert second_offer.status == OfferStatus.ISSUED


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("accepted_role", "acceptance_workflow"),
    [
        (JobRoleType.FULL_TIME, "canonical"),
        (JobRoleType.FULL_TIME, "portal"),
        (JobRoleType.INTERNSHIP, "canonical"),
        (JobRoleType.INTERNSHIP, "portal"),
    ],
)
async def test_brule35_auto_declines_full_time_and_preserves_internships(
    accepted_role: JobRoleType, acceptance_workflow: str
) -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        accepted = await _seed_offer_workflow(
            db,
            student,
            accepted_role,
            f"br35-accepted-{accepted_role.value}-{acceptance_workflow}",
            canonical_offer=acceptance_workflow == "canonical",
            legacy_offer=acceptance_workflow == "portal",
        )
        pending_canonical_full_time = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.FULL_TIME,
            f"br35-pending-canonical-{acceptance_workflow}",
            canonical_offer=True,
            legacy_offer=False,
        )
        pending_legacy_full_time = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.FULL_TIME,
            f"br35-pending-legacy-{acceptance_workflow}",
            canonical_offer=False,
            legacy_offer=True,
        )
        pending_internship = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            f"br35-pending-internship-{acceptance_workflow}",
            canonical_offer=True,
            legacy_offer=True,
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        if acceptance_workflow == "canonical":
            response = await client.post(
                f"/api/v1/placement/offers/{_canonical_offer_record(accepted).id}/respond",
                headers=headers,
                json={"decision": "ACCEPTED"},
            )
        else:
            response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "snapshot": {
                        "offers": [_legacy_offer_payload(_legacy_offer_record(accepted), "ACCEPTED")]
                    }
                },
            )
    assert response.status_code == 200

    async with TestSessionLocal() as db:
        canonical_full_time = await db.get(
            OfferLetter, _canonical_offer_record(pending_canonical_full_time).id
        )
        legacy_full_time = await db.get(
            PortalOfferLetterRecord,
            _legacy_offer_record(pending_legacy_full_time).id,
        )
        canonical_internship = await db.get(OfferLetter, _canonical_offer_record(pending_internship).id)
        legacy_internship = await db.get(PortalOfferLetterRecord, _legacy_offer_record(pending_internship).id)
        assert canonical_full_time is not None
        assert legacy_full_time is not None
        assert canonical_internship is not None
        assert legacy_internship is not None
        assert canonical_full_time.status == OfferStatus.DECLINED
        assert legacy_full_time.status == "DECLINED"
        assert canonical_internship.status == OfferStatus.ISSUED
        assert legacy_internship.status == "ISSUED"


@pytest.mark.asyncio
@pytest.mark.parametrize("acceptance_workflow", ["canonical", "portal"])
async def test_brule49_blocks_all_application_routes_after_internship_acceptance(
    acceptance_workflow: str,
) -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        accepted = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            f"br49-accepted-{acceptance_workflow}",
            canonical_offer=acceptance_workflow == "canonical",
            legacy_offer=acceptance_workflow == "portal",
        )
        jobs = [
            _new_open_job(student, role_type, f"{acceptance_workflow}-{role_type.value}")
            for role_type in (JobRoleType.INTERNSHIP, JobRoleType.FULL_TIME)
        ]
        db.add_all(jobs)
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        if acceptance_workflow == "canonical":
            accept_response = await client.post(
                f"/api/v1/placement/offers/{_canonical_offer_record(accepted).id}/respond",
                headers=headers,
                json={"decision": "ACCEPTED"},
            )
        else:
            accept_response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "snapshot": {
                        "offers": [_legacy_offer_payload(_legacy_offer_record(accepted), "ACCEPTED")]
                    }
                },
            )
        assert accept_response.status_code == 200

        for job in jobs:
            canonical_response = await client.post(
                f"/api/v1/recruitment/jobs/{job.id}/apply",
                headers=headers,
                json={},
            )
            assert canonical_response.status_code == 409
            assert "BRULE-49" in canonical_response.json()["detail"]

            portal_application_id = str(uuid.uuid4())
            portal_response = await client.put(
                "/api/v1/portal-state/sync",
                headers=headers,
                json={
                    "snapshot": {
                        "applications": [
                            {
                                "id": portal_application_id,
                                "jobId": str(job.id),
                                "jobCode": job.job_code,
                                "companyName": job.company_name,
                                "jobTitle": job.title,
                                "roleType": job.role_type.value,
                                "studentRoll": student.roll_number,
                                "studentName": "Aarav Sharma",
                                "studentCgpa": str(student.cgpa),
                                "status": "APPLIED",
                                "appliedAt": datetime.now(timezone.utc).isoformat(),
                            }
                        ]
                    }
                },
            )
            assert portal_response.status_code == 409
            assert "BRULE-49" in portal_response.json()["detail"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("accepted_source", "legacy_status"),
    [
        ("canonical", None),
        ("legacy-accepted", "ACCEPTED"),
        ("legacy-offer-accepted", "OFFER_ACCEPTED"),
    ],
)
async def test_brule49_honors_historical_accepted_offer_records(
    accepted_source: str, legacy_status: str | None
) -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        accepted = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            f"br49-historical-{accepted_source}",
            canonical_offer=accepted_source == "canonical",
            legacy_offer=accepted_source != "canonical",
            canonical_status=(OfferStatus.ACCEPTED if accepted_source == "canonical" else OfferStatus.ISSUED),
        )
        if legacy_status is not None:
            _legacy_offer_record(accepted).status = legacy_status
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        canonical_response = await client.post(
            f"/api/v1/recruitment/jobs/{accepted['job'].id}/apply",
            headers=headers,
            json={},
        )
        portal_response = await client.put(
            "/api/v1/portal-state/sync",
            headers=headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": str(uuid.uuid4()),
                            "jobId": str(accepted["job"].id),
                            "jobCode": accepted["job"].job_code,
                            "companyName": accepted["job"].company_name,
                            "jobTitle": accepted["job"].title,
                            "roleType": accepted["job"].role_type.value,
                            "studentRoll": student.roll_number,
                            "studentName": "Aarav Sharma",
                            "studentCgpa": str(student.cgpa),
                            "status": "APPLIED",
                            "appliedAt": datetime.now(timezone.utc).isoformat(),
                        }
                    ]
                }
            },
        )
    assert canonical_response.status_code == 409
    assert "BRULE-49" in canonical_response.json()["detail"]
    assert portal_response.status_code == 409
    assert "BRULE-49" in portal_response.json()["detail"]
    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        assert refreshed_student is not None
        assert refreshed_student.is_placed is False


@pytest.mark.asyncio
async def test_brule35_rolls_back_multiple_acceptances_in_one_sync() -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        first = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "br35-sync-first",
            canonical_offer=False,
            legacy_offer=True,
        )
        second = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "br35-sync-second",
            canonical_offer=False,
            legacy_offer=True,
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.put(
            "/api/v1/portal-state/sync",
            headers=headers,
            json={
                "snapshot": {
                    "offers": [
                        _legacy_offer_payload(_legacy_offer_record(first), "ACCEPTED"),
                        _legacy_offer_payload(_legacy_offer_record(second), "ACCEPTED"),
                    ]
                }
            },
        )
    assert response.status_code == 409
    assert "BRULE-35" in response.json()["detail"]
    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        first_offer = await db.get(PortalOfferLetterRecord, _legacy_offer_record(first).id)
        second_offer = await db.get(PortalOfferLetterRecord, _legacy_offer_record(second).id)
        assert refreshed_student is not None
        assert refreshed_student.is_placed is False
        assert first_offer is not None
        assert second_offer is not None
        assert first_offer.status == "ISSUED"
        assert second_offer.status == "ISSUED"


@pytest.mark.asyncio
async def test_brule35_declining_offer_does_not_create_placement_lock() -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None
        declined = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "br35-decline-no-lock",
            canonical_offer=True,
            legacy_offer=False,
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            f"/api/v1/placement/offers/{_canonical_offer_record(declined).id}/respond",
            headers=headers,
            json={"decision": "DECLINED"},
        )
    assert response.status_code == 200
    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        offer = await db.get(OfferLetter, _canonical_offer_record(declined).id)
        assert refreshed_student is not None
        assert refreshed_student.is_placed is False
        assert offer is not None
        assert offer.status == OfferStatus.DECLINED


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
        async with AsyncSessionLocal() as db:
            _add_canonical_student(
                db,
                uuid.UUID(student_res.json()["user_id"]),
                roll,
            )
            await db.commit()

        # Create Coordinator
        coordinator_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "activity.coordinator@iitm.ac.in",
                "full_name": "Activity Coordinator",
                "role": "PLACEMENT_COORDINATOR",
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
                "role": "PLACEMENT_COORDINATOR",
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

        # Establish administrative values in canonical records.
        async with AsyncSessionLocal() as db:
            student = _add_canonical_student(
                db,
                uuid.UUID(created.json()["user_id"]),
                roll,
            )
            student.cgpa = 8.50
            student.active_backlogs = 1
            student.is_suspended = True
            student.no_show_count = 3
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

        # Verify the changes were not applied to the canonical records.
        async with AsyncSessionLocal() as db:
            student = (await db.execute(select(Student).where(Student.roll_number == roll))).scalar_one()

            user = await db.get(User, student.user_id)

            assert student.is_suspended is True
            assert student.no_show_count == 3
            assert user.email == student_email

            # Self-declared academic fields remain editable.
            assert str(student.cgpa) == "9.50"
            assert student.active_backlogs == 0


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

            async with AsyncSessionLocal() as db:
                _add_canonical_student(
                    db,
                    uuid.UUID(res.json()["user_id"]),
                    email.split("@")[0].upper(),
                )
                await db.commit()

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
        async with AsyncSessionLocal() as db:
            _add_canonical_student(
                db,
                uuid.UUID(student_res.json()["user_id"]),
                roll,
            )
            await db.commit()
        # Create Coordinator.
        coordinator_res = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": coordinator_email,
                "full_name": "Helpdesk Coordinator",
                "role": "PLACEMENT_COORDINATOR",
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
                "role": "PLACEMENT_COORDINATOR",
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
            assert ticket.comments[0]["role"] == "PLACEMENT_COORDINATOR"
            assert ticket.comments[0]["text"] == "We are investigating your issue."


@pytest.mark.asyncio
async def test_helpdesk_ticket_visibility_by_role() -> None:
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        users = [
            ("21f3001021@ds.study.iitm.ac.in", "Visibility Student One", "STUDENT"),
            ("21f3001022@ds.study.iitm.ac.in", "Visibility Student Two", "STUDENT"),
            ("visibility.coordinator@iitm.ac.in", "Visibility Coordinator", "PLACEMENT_COORDINATOR"),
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
            if role == "STUDENT":
                async with AsyncSessionLocal() as db:
                    _add_canonical_student(
                        db,
                        uuid.UUID(res.json()["user_id"]),
                        email.split("@")[0].upper(),
                    )
                    await db.commit()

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
            "PLACEMENT_COORDINATOR",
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
            async with AsyncSessionLocal() as db:
                _add_canonical_student(
                    db,
                    uuid.UUID(response.json()["user_id"]),
                    email.split("@")[0].upper(),
                )
                await db.commit()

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
        student_created = await client.post(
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
        assert student_created.status_code == 201, student_created.text

        # Explicitly provision the canonical Student record.
        async with AsyncSessionLocal() as db:
            _add_canonical_student(
                db,
                uuid.UUID(student_created.json()["user_id"]),
                "21F3001013",
            )
            await db.commit()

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
            student_rolls = ("21F3001041", "21F3001042", "21F3001043")

            # Retain legacy profiles temporarily for portal-state bootstrap.
            student_profiles = [
                StudentProfileRecord(
                    student_roll=roll,
                    full_name=f"Student {roll[-1]}",
                    iitm_email=f"{roll.lower()}@ds.study.iitm.ac.in",
                )
                for roll in student_rolls
            ]

            # Create canonical User records.
            student_users = [
                User(
                    email=f"{roll.lower()}@ds.study.iitm.ac.in",
                    full_name=f"Student {roll[-1]}",
                )
                for roll in student_rolls
            ]
            db.add_all(student_users)
            await db.flush()

            # Create canonical Student records linked by user_id.
            db.add_all(
                [
                    Student(
                        user_id=user.id,
                        roll_number=roll,
                        program=ProgramType.BS_DATA_SCIENCE,
                    )
                    for user, roll in zip(student_users, student_rolls)
                ]
            )

            await db.flush()

            db.add_all(
                [
                    *student_profiles,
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
                    PortalStateSnapshot(
                        scope_key="GLOBAL_PORTAL_STATE",
                        payload={
                            "questionBank": [{"id": "EXAMINER-QUESTION"}],
                            "registrations": [
                                {"email": "21f3001041@ds.study.iitm.ac.in", "role": "STUDENT"},
                                {"email": "21f3001042@ds.study.iitm.ac.in", "role": "STUDENT"},
                                {"email": "21f3001043@ds.study.iitm.ac.in", "role": "STUDENT"},
                            ],
                        },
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
        assert "questionBank" not in data_a
        assert "questionBank" not in data_b
        assert [row["email"] for row in data_a["registrations"]] == ["21f3001041@ds.study.iitm.ac.in"]
        assert [row["email"] for row in data_b["registrations"]] == ["21f3001042@ds.study.iitm.ac.in"]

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

        other_student_view = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=headers_a,
            params={"student_roll": "21F3001042"},
        )
        assert other_student_view.status_code == 200
        other_student_data = other_student_view.json()
        assert other_student_data["studentProfile"] is None
        assert other_student_data["trainingStages"] == []
        assert other_student_data["activitySubmissions"] == []
        assert other_student_data["snapshot"]["oneOnOneSlots"][0]["id"] == "EXAMINER-A-PRIVATE-SLOT"
        assert "applications" not in other_student_data["snapshot"]

        assigned_dossier = await client.get(
            "/api/v1/students/dossier/21F3001041",
            headers=headers_a,
        )
        assert assigned_dossier.status_code == 200
        examiner_dossier = assigned_dossier.json()
        assert "email" not in examiner_dossier
        assert "personal_email" not in examiner_dossier["profile"]
        assert "gender" not in examiner_dossier["profile"]
        assert "category" not in examiner_dossier["profile"]
        assert "marksheet_drive_url" not in examiner_dossier["profile"]
        assert "resumes" not in examiner_dossier

        unassigned_dossier = await client.get(
            "/api/v1/students/admin/21F3001042/dossier",
            headers=headers_a,
        )
        assert unassigned_dossier.status_code == 404

        unrelated_dossier = await client.get(
            "/api/v1/students/dossier/21F3001043",
            headers=headers_a,
        )
        assert unrelated_dossier.status_code == 404


@pytest.mark.asyncio
async def test_bootstrap_scopes_applications_and_related_records_by_owner() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        async def create_account(email: str, role: str, name: str) -> tuple[str, dict[str, str]]:
            password = "StrongPass_123!"
            created = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": role,
                    "approval_status": "APPROVED",
                    "password": password,
                },
            )
            assert created.status_code == 201
            login = await client.post(
                "/api/v1/auth/sso-login",
                json={"email": email, "password": password, "role": role},
            )
            assert login.status_code == 200
            return created.json()["user_id"], {"Authorization": f"Bearer {login.json()['access_token']}"}

        recruiter_one_id, recruiter_one_headers = await create_account(
            "recruiter.one@company-one.example.com", "RECRUITER", "Recruiter One"
        )
        recruiter_two_id, recruiter_two_headers = await create_account(
            "recruiter.two@company-two.example.com", "RECRUITER", "Recruiter Two"
        )
        student_one_roll = "21F3001081"
        student_two_roll = "21F3001082"
        student_one_email = f"{student_one_roll.lower()}@ds.study.iitm.ac.in"
        student_two_email = f"{student_two_roll.lower()}@ds.study.iitm.ac.in"
        student_one_id, student_one_headers = await create_account(
            student_one_email, "STUDENT", "Student One"
        )
        student_two_id, student_two_headers = await create_account(
            student_two_email, "STUDENT", "Student Two"
        )

        job_one_id = uuid.uuid4()
        job_two_id = uuid.uuid4()
        job_one_code = "ISOLATION-JOB-ONE"
        job_two_code = "ISOLATION-JOB-TWO"
        app_one_id = "ISOLATION-APP-ONE"
        app_two_id = "ISOLATION-APP-TWO"

        async with AsyncSessionLocal() as db:
            student_one = Student(
                user_id=uuid.UUID(student_one_id),
                roll_number=student_one_roll,
                program=ProgramType.BS_DATA_SCIENCE,
            )
            student_two = Student(
                user_id=uuid.UUID(student_two_id),
                roll_number=student_two_roll,
                program=ProgramType.BS_DATA_SCIENCE,
            )

            db.add_all([student_one, student_two])
            await db.flush()
            db.add_all(
                [
                    JobPosting(
                        id=job_one_id,
                        job_code=job_one_code,
                        company_name="Shared Test Company",
                        title="Role One",
                        role_type=JobRoleType.INTERNSHIP,
                        domain=JobDomain.DATA_SCIENCE,
                        location="Remote",
                        compensation_label="Test",
                        description="Isolation fixture",
                        min_cgpa=0,
                        max_active_backlogs=0,
                        allowed_levels=["FOUNDATION"],
                        status=JobStatus.OPEN,
                        created_by=uuid.UUID(recruiter_one_id),
                    ),
                    JobPosting(
                        id=job_two_id,
                        job_code=job_two_code,
                        company_name="Shared Test Company",
                        title="Role Two",
                        role_type=JobRoleType.INTERNSHIP,
                        domain=JobDomain.DATA_SCIENCE,
                        location="Remote",
                        compensation_label="Test",
                        description="Isolation fixture",
                        min_cgpa=0,
                        max_active_backlogs=0,
                        allowed_levels=["FOUNDATION"],
                        status=JobStatus.OPEN,
                        created_by=uuid.UUID(recruiter_two_id),
                    ),
                    JobApplication(job_id=job_one_id, student_id=student_one.id),
                    JobApplication(job_id=job_two_id, student_id=student_two.id),
                    StudentProfile(
                        student_id=student_one.id,
                        personal_email="student.one.personal@example.test",
                        phone="1111111111",
                    ),
                    StudentProfile(
                        student_id=student_two.id,
                        personal_email="student.two.personal@example.test",
                        phone="2222222222",
                    ),
                    StudentResumeRecord(
                        id="ISOLATION-RESUME-ONE",
                        student_roll=student_one_roll,
                        title="Resume One",
                        target_role="Data Scientist",
                        drive_url="https://example.test/one.pdf",
                        file_size="10 KB",
                        updated_at_label="2026-12-06",
                        is_primary=True,
                    ),
                    StudentResumeRecord(
                        id="ISOLATION-RESUME-TWO",
                        student_roll=student_two_roll,
                        title="Resume Two",
                        target_role="Data Scientist",
                        drive_url="https://example.test/two.pdf",
                        file_size="10 KB",
                        updated_at_label="2026-12-06",
                        is_primary=True,
                    ),
                    PortalJobApplicationRecord(
                        id=app_one_id,
                        job_id=str(job_one_id),
                        job_code=job_one_code,
                        company_name="Shared Test Company",
                        job_title="Role One",
                        role_type="INTERNSHIP",
                        student_roll=student_one_roll,
                        student_name="Student One",
                        student_cgpa="8.20",
                        resume_title="Resume One",
                        status="APPLIED",
                        applied_at="2026-12-06T10:00:00+00:00",
                    ),
                    PortalJobApplicationRecord(
                        id=app_two_id,
                        job_id=str(job_two_id),
                        job_code=job_two_code,
                        company_name="Shared Test Company",
                        job_title="Role Two",
                        role_type="INTERNSHIP",
                        student_roll=student_two_roll,
                        student_name="Student Two",
                        student_cgpa="8.40",
                        resume_title="Resume Two",
                        status="APPLIED",
                        applied_at="2026-12-06T10:00:00+00:00",
                    ),
                    PortalInterviewRecord(
                        id="ISOLATION-INTERVIEW-ONE",
                        application_id=app_one_id,
                        student_roll=student_one_roll,
                        student_name="Student One",
                        company_name="Shared Test Company",
                        job_title="Role One",
                        round_number=1,
                        round_type="TECHNICAL",
                        mode="ONLINE_MEET",
                        scheduled_at="2026-12-15T10:00:00+00:00",
                    ),
                    PortalInterviewRecord(
                        id="ISOLATION-INTERVIEW-TWO",
                        application_id=app_two_id,
                        student_roll=student_two_roll,
                        student_name="Student Two",
                        company_name="Shared Test Company",
                        job_title="Role Two",
                        round_number=1,
                        round_type="TECHNICAL",
                        mode="ONLINE_MEET",
                        scheduled_at="2026-12-15T11:00:00+00:00",
                    ),
                    PortalOfferLetterRecord(
                        id="ISOLATION-OFFER-ONE",
                        offer_code="ISOLATION-OFFER-CODE-ONE",
                        application_id=app_one_id,
                        student_roll=student_one_roll,
                        student_name="Student One",
                        company_name="Shared Test Company",
                        role_title="Role One",
                        role_type="INTERNSHIP",
                        ctc_lpa=10.0,
                        joining_date="2027-01-01",
                        expires_at="2026-12-20",
                        status="ISSUED",
                    ),
                    PortalOfferLetterRecord(
                        id="ISOLATION-OFFER-TWO",
                        offer_code="ISOLATION-OFFER-CODE-TWO",
                        application_id=app_two_id,
                        student_roll=student_two_roll,
                        student_name="Student Two",
                        company_name="Shared Test Company",
                        role_title="Role Two",
                        role_type="INTERNSHIP",
                        ctc_lpa=11.0,
                        joining_date="2027-01-01",
                        expires_at="2026-12-20",
                        status="ISSUED",
                    ),
                    PortalStateSnapshot(
                        scope_key="GLOBAL_PORTAL_STATE",
                        payload={
                            "registrations": [
                                {"email": student_one_email, "fullName": "Student One", "role": "STUDENT"},
                                {"email": student_two_email, "fullName": "Student Two", "role": "STUDENT"},
                            ],
                            "auditLogs": [{"message": "sensitive audit entry"}],
                            "questionBank": [{"prompt": "private prompt", "correctIndex": 3}],
                            "trainingStagesByRoll": {
                                student_one_roll: [{"id": "STAGE-ONE"}],
                                student_two_roll: [{"id": "STAGE-TWO"}],
                            },
                            "applications": [
                                {"id": app_one_id, "studentRoll": student_one_roll},
                                {"id": app_two_id, "studentRoll": student_two_roll},
                            ],
                        },
                    ),
                ]
            )
            await db.commit()

        async def bootstrap(headers: dict[str, str], roll: str) -> dict:
            response = await client.get(
                "/api/v1/portal-state/bootstrap",
                headers=headers,
                params={"student_roll": roll},
            )
            assert response.status_code == 200
            return response.json()

        student_one = await bootstrap(student_one_headers, student_two_roll)
        student_two = await bootstrap(student_two_headers, student_one_roll)
        assert [app["id"] for app in student_one["snapshot"]["applications"]] == [app_one_id]
        assert [app["id"] for app in student_two["snapshot"]["applications"]] == [app_two_id]
        assert student_one["studentProfile"]["studentRoll"] == student_one_roll
        assert student_two["studentProfile"]["studentRoll"] == student_two_roll
        assert set(student_one["snapshot"]["trainingStagesByRoll"]) == {student_one_roll}
        assert set(student_two["snapshot"]["trainingStagesByRoll"]) == {student_two_roll}
        assert "auditLogs" not in student_one["snapshot"]
        assert "questionBank" not in student_one["snapshot"]
        assert [item["email"] for item in student_one["snapshot"]["registrations"]] == [student_one_email]

        recruiter_one_own = await bootstrap(recruiter_one_headers, student_one_roll)
        recruiter_one_other = await bootstrap(recruiter_one_headers, student_two_roll)
        recruiter_two_own = await bootstrap(recruiter_two_headers, student_two_roll)
        assert [row["email"] for row in recruiter_one_own["snapshot"]["registrations"]] == [student_one_email]
        assert [row["email"] for row in recruiter_two_own["snapshot"]["registrations"]] == [student_two_email]
        assert [app["id"] for app in recruiter_one_own["snapshot"]["applications"]] == [app_one_id]
        assert [app["id"] for app in recruiter_one_other["snapshot"]["applications"]] == [app_one_id]
        assert recruiter_one_own["studentProfile"]["studentRoll"] == student_one_roll
        assert recruiter_one_own["snapshot"]["resumes"][0]["id"] == "ISOLATION-RESUME-ONE"
        assert recruiter_one_other["studentProfile"] is None
        assert recruiter_one_other["snapshot"]["resumes"] == []
        assert [app["id"] for app in recruiter_two_own["snapshot"]["applications"]] == [app_two_id]
        assert [item["id"] for item in recruiter_one_own["snapshot"]["interviews"]] == [
            "ISOLATION-INTERVIEW-ONE"
        ]
        assert [item["id"] for item in recruiter_two_own["snapshot"]["offers"]] == ["ISOLATION-OFFER-TWO"]
        assert "auditLogs" not in recruiter_one_own["snapshot"]
        assert "questionBank" not in recruiter_one_own["snapshot"]

        admin = await bootstrap(admin_headers, student_one_roll)
        assert {app["id"] for app in admin["snapshot"]["applications"]} == {app_one_id, app_two_id}

        recruiter_one_dossier = await client.get(
            f"/api/v1/students/dossier/{student_one_id}",
            headers=recruiter_one_headers,
        )
        assert recruiter_one_dossier.status_code == 200
        recruiter_dossier = recruiter_one_dossier.json()
        assert "email" not in recruiter_dossier
        assert "personal_email" not in recruiter_dossier["profile"]
        assert "phone" not in recruiter_dossier["profile"]
        assert "gender" not in recruiter_dossier["profile"]
        assert "category" not in recruiter_dossier["profile"]
        assert "marksheet_drive_url" not in recruiter_dossier["profile"]
        assert "drive_url" not in recruiter_dossier["resumes"][0]

        admin_dossier = await client.get(
            f"/api/v1/students/dossier/{student_one_id}",
            headers=admin_headers,
        )
        assert admin_dossier.status_code == 200
        assert "email" in admin_dossier.json()
        assert "personal_email" in admin_dossier.json()["profile"]

        recruiter_one_out_of_scope = await client.get(
            f"/api/v1/students/dossier/{student_two_id}",
            headers=recruiter_one_headers,
        )
        assert recruiter_one_out_of_scope.status_code == 404

        recruiter_two_dossier = await client.get(
            f"/api/v1/students/dossier/{student_two_id}",
            headers=recruiter_two_headers,
        )
        assert recruiter_two_dossier.status_code == 200

        recruiter_two_out_of_scope = await client.get(
            f"/api/v1/students/dossier/{student_one_id}",
            headers=recruiter_two_headers,
        )
        assert recruiter_two_out_of_scope.status_code == 404


@pytest.mark.asyncio
async def test_sync_ats_writes_are_role_scoped_and_server_derived() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)

        async def create_account(email: str, role: str, name: str) -> tuple[uuid.UUID, dict[str, str]]:
            password = "StrongPass_123!"
            created = await client.post(
                "/api/v1/admin/users",
                headers=admin_headers,
                json={
                    "email": email,
                    "full_name": name,
                    "role": role,
                    "approval_status": "APPROVED",
                    "password": password,
                },
            )
            assert created.status_code == 201, created.text
            login = await client.post(
                "/api/v1/auth/sso-login",
                json={"email": email, "password": password, "role": role},
            )
            assert login.status_code == 200, login.text
            return uuid.UUID(created.json()["user_id"]), {
                "Authorization": f"Bearer {login.json()['access_token']}"
            }

        suffix = uuid.uuid4().hex[:8]
        recruiter_one_id, recruiter_one_headers = await create_account(
            f"sync.recruiter.one.{suffix}@company.example", "RECRUITER", "Recruiter One"
        )
        recruiter_two_id, recruiter_two_headers = await create_account(
            f"sync.recruiter.two.{suffix}@company.example", "RECRUITER", "Recruiter Two"
        )
        _, placement_coordinator_headers = await create_account(
            f"sync.placement.coordinator.{suffix}@iitm.example",
            "PLACEMENT_COORDINATOR",
            "Placement Coordinator",
        )
        student_one_roll = f"26F{uuid.uuid4().hex[:7].upper()}"
        student_two_roll = f"26F{uuid.uuid4().hex[:7].upper()}"
        student_one_id, student_one_headers = await create_account(
            f"{student_one_roll.lower()}@ds.study.iitm.ac.in", "STUDENT", "Student One"
        )
        student_two_id, _ = await create_account(
            f"{student_two_roll.lower()}@ds.study.iitm.ac.in", "STUDENT", "Student Two"
        )
        examiner_email = f"sync.examiner.{suffix}@study.iitm.ac.in"
        examiner_id, examiner_headers = await create_account(examiner_email, "EXAMINER", "Sync Examiner")

        job_one_id = uuid.uuid4()
        job_two_id = uuid.uuid4()

        async with AsyncSessionLocal() as db:
            student_one = _add_canonical_student(db, student_one_id, student_one_roll)
            student_two = _add_canonical_student(db, student_two_id, student_two_roll)
            await db.flush()
            db.add_all(
                [
                    JobPosting(
                        id=job_one_id,
                        job_code=f"SYNC-ONE-{suffix}",
                        company_name="Company One",
                        title="Data Engineer",
                        role_type=JobRoleType.FULL_TIME,
                        domain=JobDomain.DATA_SCIENCE,
                        location="Remote",
                        compensation_label="20 LPA",
                        description="A persisted job owned by recruiter one.",
                        min_cgpa=0,
                        max_active_backlogs=10,
                        allowed_levels=["FOUNDATION", "DIPLOMA", "BSC", "BS"],
                        status=JobStatus.OPEN,
                        created_by=recruiter_one_id,
                    ),
                    JobPosting(
                        id=job_two_id,
                        job_code=f"SYNC-TWO-{suffix}",
                        company_name="Company Two",
                        title="Software Engineer",
                        role_type=JobRoleType.FULL_TIME,
                        domain=JobDomain.SOFTWARE_DEVELOPMENT,
                        location="Remote",
                        compensation_label="22 LPA",
                        description="A persisted job owned by recruiter two.",
                        min_cgpa=0,
                        max_active_backlogs=10,
                        allowed_levels=["FOUNDATION", "DIPLOMA", "BSC", "BS"],
                        status=JobStatus.OPEN,
                        created_by=recruiter_two_id,
                    ),
                ]
            )
            await db.flush()
            db.add_all(
                [
                    JobApplication(
                        job_id=job_one_id,
                        student_id=student_one.id,
                        status=ApplicationStatus.APPLIED,
                    ),
                    JobApplication(
                        job_id=job_two_id,
                        student_id=student_one.id,
                        status=ApplicationStatus.APPLIED,
                    ),
                    JobApplication(
                        job_id=job_one_id,
                        student_id=student_two.id,
                        status=ApplicationStatus.APPLIED,
                    ),
                    PortalJobApplicationRecord(
                        id="SYNC-OWN-APPLICATION",
                        job_id=str(job_one_id),
                        job_code=f"SYNC-ONE-{suffix}",
                        company_name="Company One",
                        job_title="Data Engineer",
                        role_type=JobRoleType.FULL_TIME.value,
                        student_roll=student_one_roll,
                        student_name="Student One",
                        student_cgpa=str(student_one.cgpa),
                        resume_title="Resume",
                        status=ApplicationStatus.APPLIED.value,
                        applied_at="2026-12-01",
                    ),
                    PortalJobApplicationRecord(
                        id="SYNC-FOREIGN-APPLICATION",
                        job_id=str(job_two_id),
                        job_code=f"SYNC-TWO-{suffix}",
                        company_name="Company Two",
                        job_title="Software Engineer",
                        role_type=JobRoleType.FULL_TIME.value,
                        student_roll=student_one_roll,
                        student_name="Student One",
                        student_cgpa=str(student_one.cgpa),
                        resume_title="Resume",
                        status=ApplicationStatus.APPLIED.value,
                        applied_at="2026-12-01",
                    ),
                    PortalJobApplicationRecord(
                        id="SYNC-OTHER-STUDENT-APPLICATION",
                        job_id=str(job_one_id),
                        job_code=f"SYNC-ONE-{suffix}",
                        company_name="Company One",
                        job_title="Data Engineer",
                        role_type=JobRoleType.FULL_TIME.value,
                        student_roll=student_two_roll,
                        student_name="Student Two",
                        student_cgpa=str(student_two.cgpa),
                        resume_title="Resume",
                        status=ApplicationStatus.APPLIED.value,
                        applied_at="2026-12-01",
                    ),
                ]
            )
            await db.commit()

        own_application_update = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": "SYNC-OWN-APPLICATION",
                            "jobId": str(job_one_id),
                            "studentRoll": student_two_roll,
                            "studentName": "Forged Student",
                            "companyName": "Forged Company",
                            "status": "SHORTLISTED",
                        }
                    ]
                }
            },
        )
        assert own_application_update.status_code == 200, own_application_update.text

        recruiter_cannot_accept_offer = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": "SYNC-OWN-APPLICATION",
                            "status": "OFFER_ACCEPTED",
                        }
                    ]
                }
            },
        )
        assert recruiter_cannot_accept_offer.status_code == 403

        foreign_application_update = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {"applications": [{"id": "SYNC-FOREIGN-APPLICATION", "status": "SHORTLISTED"}]}
            },
        )
        assert foreign_application_update.status_code == 403

        recruiter_application_create = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": "SYNC-FORGED-APPLICATION",
                            "jobId": str(job_one_id),
                            "studentRoll": student_two_roll,
                            "status": "APPLIED",
                        }
                    ]
                }
            },
        )
        assert recruiter_application_create.status_code == 403

        student_job_id = uuid.uuid4()
        async with AsyncSessionLocal() as db:
            db.add(
                JobPosting(
                    id=student_job_id,
                    job_code=f"SYNC-STUDENT-{suffix}",
                    company_name="Company Two",
                    title="Eligible Student Role",
                    role_type=JobRoleType.INTERNSHIP,
                    domain=JobDomain.DATA_SCIENCE,
                    location="Remote",
                    compensation_label="Internship",
                    description="An open test internship for the student.",
                    min_cgpa=0,
                    max_active_backlogs=10,
                    allowed_levels=[student_one.current_level.value],
                    status=JobStatus.OPEN,
                    created_by=recruiter_two_id,
                )
            )
            await db.commit()

        own_student_application = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_one_headers,
            json={
                "studentRoll": student_one_roll,
                "snapshot": {
                    "applications": [
                        {
                            "id": "SYNC-STUDENT-APPLICATION",
                            "jobId": str(student_job_id),
                            "studentRoll": student_one_roll,
                            "studentName": "Forged Student",
                            "studentCgpa": "10.0",
                            "companyName": "Forged Company",
                            "status": "APPLIED",
                        }
                    ]
                },
            },
        )
        assert own_student_application.status_code == 200, own_student_application.text
        async with AsyncSessionLocal() as db:
            saved_student_application = await db.get(PortalJobApplicationRecord, "SYNC-STUDENT-APPLICATION")
            assert saved_student_application is not None
            assert saved_student_application.student_roll == student_one_roll
            assert saved_student_application.student_name == "Student One"
            assert saved_student_application.company_name == "Company Two"

        other_student_application = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_one_headers,
            json={
                "studentRoll": student_one_roll,
                "snapshot": {
                    "applications": [
                        {
                            "id": "SYNC-OTHER-STUDENT-APPLICATION",
                            "status": "REJECTED",
                        }
                    ]
                },
            },
        )
        assert other_student_application.status_code == 403

        own_interview = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "interviews": [
                        {
                            "id": "SYNC-OWN-INTERVIEW",
                            "applicationId": "SYNC-OWN-APPLICATION",
                            "studentRoll": student_two_roll,
                            "studentName": "Forged Student",
                            "companyName": "Forged Company",
                            "jobTitle": "Forged Role",
                            "roundNumber": 1,
                            "roundType": "TECHNICAL_1",
                            "mode": "ONLINE_MEET",
                            "scheduledAt": "2027-01-01T10:00:00Z",
                            "meetingLink": "https://meet.example.test/1",
                            "panelistName": "Panel One",
                            "status": "SCHEDULED",
                        }
                    ]
                }
            },
        )
        assert own_interview.status_code == 200, own_interview.text
        async with AsyncSessionLocal() as db:
            saved_interview = await db.get(PortalInterviewRecord, "SYNC-OWN-INTERVIEW")
            assert saved_interview is not None
            assert saved_interview.student_roll == student_one_roll
            assert saved_interview.student_name == "Student One"
            assert saved_interview.company_name == "Company One"

        foreign_interview = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "interviews": [
                        {
                            "id": "SYNC-FOREIGN-INTERVIEW",
                            "applicationId": "SYNC-FOREIGN-APPLICATION",
                            "roundNumber": 1,
                            "roundType": "TECHNICAL_1",
                            "mode": "ONLINE_MEET",
                            "scheduledAt": "2027-01-02T10:00:00Z",
                            "meetingLink": "https://meet.example.test/2",
                            "panelistName": "Panel Two",
                            "status": "SCHEDULED",
                        }
                    ]
                }
            },
        )
        assert foreign_interview.status_code == 403

        own_offer = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "applications": [{"id": "SYNC-OWN-APPLICATION", "status": "OFFERED"}],
                    "offers": [
                        {
                            "id": "SYNC-OWN-OFFER",
                            "offerCode": "SYNC-OFFER-OWN",
                            "applicationId": "SYNC-OWN-APPLICATION",
                            "studentRoll": student_two_roll,
                            "studentName": "Forged Student",
                            "companyName": "Forged Company",
                            "roleTitle": "Forged Role",
                            "roleType": "INTERNSHIP",
                            "ctcLpa": 12.5,
                            "joiningDate": "2027-06-01",
                            "expiresAt": "2027-01-15",
                            "status": "ISSUED",
                        }
                    ],
                }
            },
        )
        assert own_offer.status_code == 200, own_offer.text
        async with AsyncSessionLocal() as db:
            saved_offer = await db.get(PortalOfferLetterRecord, "SYNC-OWN-OFFER")
            assert saved_offer is not None
            assert saved_offer.student_roll == student_one_roll
            assert saved_offer.student_name == "Student One"
            assert saved_offer.company_name == "Company One"

        foreign_offer = await client.put(
            "/api/v1/portal-state/sync",
            headers=recruiter_one_headers,
            json={
                "snapshot": {
                    "offers": [
                        {
                            "id": "SYNC-FOREIGN-OFFER",
                            "applicationId": "SYNC-FOREIGN-APPLICATION",
                            "offerCode": "SYNC-OFFER-FOREIGN",
                            "ctcLpa": 15,
                            "joiningDate": "2027-06-01",
                            "expiresAt": "2027-01-15",
                            "status": "ISSUED",
                        }
                    ]
                }
            },
        )
        assert foreign_offer.status_code == 403

        examiner_forbidden = await client.put(
            "/api/v1/portal-state/sync",
            headers=examiner_headers,
            json={"snapshot": {"applications": [{"id": "SYNC-OWN-APPLICATION", "status": "REJECTED"}]}},
        )
        assert examiner_forbidden.status_code == 403

        examiner_question_bank = await client.put(
            "/api/v1/portal-state/sync",
            headers=examiner_headers,
            json={
                "snapshot": {
                    "questionBank": [
                        {
                            "id": "SYNC-QUESTION",
                            "domain": "DATA_SCIENCE",
                            "track": "INTERNSHIP",
                            "prompt": "Question",
                            "options": ["A", "B"],
                            "correctIndex": 0,
                        }
                    ]
                }
            },
        )
        assert examiner_question_bank.status_code == 403

        valid_question_bank = {
            "snapshot": {
                "questionBank": [
                    {
                        "id": "SYNC-QUESTION",
                        "domain": "DATA_SCIENCE",
                        "track": "INTERNSHIP",
                        "prompt": "Question",
                        "options": ["A", "B"],
                        "correctIndex": 0,
                    }
                ]
            }
        }
        admin_question_bank = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json=valid_question_bank,
        )
        assert admin_question_bank.status_code == 200, admin_question_bank.text
        coordinator_question_bank = await client.put(
            "/api/v1/portal-state/sync",
            headers=placement_coordinator_headers,
            json=valid_question_bank,
        )
        assert coordinator_question_bank.status_code == 200, coordinator_question_bank.text
        coordinator_slot_pool = await client.put(
            "/api/v1/portal-state/sync",
            headers=placement_coordinator_headers,
            json={
                "snapshot": {
                    "examinerSlots": [
                        {
                            "id": "SYNC-OPEN-SLOT",
                            "date": "2027-01-15",
                            "slotTime": "10:00 AM",
                            "instructor": "Examiner A",
                            "instructorEmail": examiner_email,
                            "domain": "DATA_SCIENCE",
                            "status": "OPEN",
                        }
                    ]
                }
            },
        )
        assert coordinator_slot_pool.status_code == 200, coordinator_slot_pool.text

        unknown_examiner_slot = await client.put(
            "/api/v1/portal-state/sync",
            headers=placement_coordinator_headers,
            json={
                "snapshot": {
                    "examinerSlots": [
                        {
                            "id": "SYNC-UNKNOWN-EXAMINER",
                            "date": "2027-01-16",
                            "slotTime": "10:00 AM",
                            "instructor": "Unknown Examiner",
                            "instructorEmail": f"unknown.examiner.{suffix}@example.test",
                            "domain": "DATA_SCIENCE",
                            "status": "OPEN",
                        }
                    ]
                }
            },
        )
        assert unknown_examiner_slot.status_code == 200, unknown_examiner_slot.text

        pending_examiner_email = f"sync.pending.examiner.{suffix}@study.iitm.ac.in"
        pending_registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": pending_examiner_email,
                "full_name": "Pending Sync Examiner",
                "role": "EXAMINER",
                "password": "StrongPass_123!",
                "organization_or_dept": "Test Panel",
            },
        )
        assert pending_registration.status_code == 201, pending_registration.text

        examiner_directory = await client.get(
            "/api/v1/examiners/approved",
            headers=placement_coordinator_headers,
        )
        assert examiner_directory.status_code == 200, examiner_directory.text

        directory_emails = {item["email"].lower() for item in examiner_directory.json()}

        assert f"sync.examiner.{suffix}@study.iitm.ac.in" in directory_emails
        assert pending_examiner_email not in directory_emails

        pending_examiner_slot = await client.put(
            "/api/v1/portal-state/sync",
            headers=placement_coordinator_headers,
            json={
                "snapshot": {
                    "examinerSlots": [
                        {
                            "id": "SYNC-PENDING-EXAMINER",
                            "date": "2027-01-17",
                            "slotTime": "10:00 AM",
                            "instructor": "Pending Sync Examiner",
                            "instructorEmail": pending_examiner_email,
                            "domain": "DATA_SCIENCE",
                            "status": "OPEN",
                        }
                    ]
                }
            },
        )
        assert pending_examiner_slot.status_code == 200, pending_examiner_slot.text

        coordinator_cannot_assign_slot_identity = await client.put(
            "/api/v1/portal-state/sync",
            headers=placement_coordinator_headers,
            json={
                "snapshot": {
                    "examinerSlots": [
                        {
                            "id": "SYNC-FORGED-ASSIGNMENT",
                            "date": "2027-01-15",
                            "slotTime": "11:00 AM",
                            "instructor": "Examiner A",
                            "instructorEmail": examiner_email,
                            "domain": "DATA_SCIENCE",
                            "status": "REQUESTED",
                            "requestedByEmail": "other.student@example.test",
                            "requestedByName": "Forged Student",
                        }
                    ]
                }
            },
        )
        assert coordinator_cannot_assign_slot_identity.status_code == 200, (
            coordinator_cannot_assign_slot_identity.text
        )

        # Generic sync must ignore all client-supplied examiner availability.
        ignored_slot_ids = {
            "SYNC-OPEN-SLOT",
            "SYNC-UNKNOWN-EXAMINER",
            "SYNC-PENDING-EXAMINER",
            "SYNC-FORGED-ASSIGNMENT",
        }

        async with AsyncSessionLocal() as db:
            persisted_slots = (
                (
                    await db.execute(
                        select(OneOnOneSlotRecordModel).where(
                            OneOnOneSlotRecordModel.id.in_(ignored_slot_ids)
                        )
                    )
                )
                .scalars()
                .all()
            )

            assert persisted_slots == []

            global_snapshot = await db.get(PortalStateSnapshot, "GLOBAL_PORTAL_STATE")
            snapshot_slots = (
                global_snapshot.payload.get("examinerSlots", [])
                if global_snapshot and isinstance(global_snapshot.payload, dict)
                else []
            )

            persisted_snapshot_ids = {
                str(slot.get("id")) for slot in snapshot_slots if isinstance(slot, dict)
            }

            assert ignored_slot_ids.isdisjoint(persisted_snapshot_ids)
        student_question_bank = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_one_headers,
            json=valid_question_bank,
        )
        assert student_question_bank.status_code == 403

        student_cannot_write_admin_snapshot = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_one_headers,
            json={"snapshot": {"auditLogs": [{"action": "FORGED"}]}},
        )
        assert student_cannot_write_admin_snapshot.status_code == 403

        arbitrary_snapshot_field = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={"snapshot": {"internalAuthorizationData": {"role": "ADMIN"}}},
        )
        assert arbitrary_snapshot_field.status_code == 400

        unknown_question_field = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={
                "snapshot": {
                    "questionBank": [
                        {
                            "id": "UNKNOWN-NESTED-FIELD",
                            "domain": "DATA_SCIENCE",
                            "track": "INTERNSHIP",
                            "prompt": "Question",
                            "options": ["A", "B"],
                            "correctIndex": 0,
                            "ownerId": "forged-owner",
                        }
                    ]
                }
            },
        )
        assert unknown_question_field.status_code == 400

        invalid_question_options = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={
                "snapshot": {
                    "questionBank": [
                        {
                            "id": "INVALID-NESTED-LIST",
                            "domain": "DATA_SCIENCE",
                            "track": "INTERNSHIP",
                            "prompt": "Question",
                            "options": ["A", {"text": "B", "isCorrect": True}],
                            "correctIndex": 0,
                        }
                    ]
                }
            },
        )
        assert invalid_question_options.status_code == 400

        unknown_registration_profile_field = await client.put(
            "/api/v1/portal-state/sync",
            headers=admin_headers,
            json={
                "snapshot": {
                    "registrations": [
                        {
                            "id": "NESTED-REGISTRATION",
                            "fullName": "Nested User",
                            "email": "nested@example.test",
                            "role": "STUDENT",
                            "orgOrDept": "IITM",
                            "status": "PENDING",
                            "submittedAt": "2026-12-01",
                            "studentProfileDetails": {
                                "personalEmail": "nested.personal@example.test",
                                "mobileNumber": "1234567890",
                                "cgpa": "8.0",
                                "activeBacklogs": 0,
                                "programLevel": "BSC",
                                "program": "BS_DATA_SCIENCE",
                                "degreeType": "STANDALONE",
                                "applyingTrack": "FULL_TIME",
                                "targetDomain": "DATA_SCIENCE",
                                "hasDiplomaDataScience": False,
                                "hasDiplomaProgramming": False,
                                "gender": "Prefer not to say",
                                "stateName": "Tamil Nadu",
                                "category": "GENERAL",
                                "isWorkingProf": False,
                                "adminOverride": True,
                            },
                        }
                    ]
                }
            },
        )
        assert unknown_registration_profile_field.status_code == 400


@pytest.mark.asyncio
async def test_student_identity_uses_linked_record_not_email_prefix_or_payload() -> None:
    transport = ASGITransport(app=app)
    suffix = uuid.uuid4().hex[:8].upper()
    registered_roll = f"26F{suffix}"
    other_roll = f"26G{suffix}"
    email = f"prefix-{suffix.lower()}@ds.study.iitm.ac.in"
    password = "StudentPass_123!"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_headers = await _auth_headers(client)
        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": "Mismatched Email Prefix",
                "role": "STUDENT",
                "student_profile": {
                    "rollNumber": registered_roll,
                    "program": "BS_DATA_SCIENCE",
                    "currentLevel": "BSC",
                    "degreeType": "STANDALONE",
                    "cgpa": "8.42",
                    "activeBacklogs": 0,
                    "gender": "Prefer not to say",
                    "personalEmail": f"personal-{suffix.lower()}@example.com",
                    "mobileNumber": "+919876543210",
                    "state": "Tamil Nadu",
                    "category": "GENERAL",
                    "applyingTrack": "FULL_TIME",
                    "targetDomain": "DATA_SCIENCE",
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
            json={"email": email, "password": password, "role": "STUDENT"},
        )
        assert login.status_code == 200, login.text
        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        async with AsyncSessionLocal() as db:
            db.add_all(
                [
                    PortalJobApplicationRecord(
                        id=f"IDENTITY-OWN-{suffix}",
                        job_id=f"job-own-{suffix}",
                        job_code=f"IDENTITY-OWN-{suffix}",
                        company_name="Own Company",
                        job_title="Own Role",
                        role_type="INTERNSHIP",
                        student_roll=registered_roll,
                        student_name="Mismatched Email Prefix",
                        student_cgpa="8.42",
                        resume_title="Own Resume",
                        status="APPLIED",
                        applied_at="2026-12-01",
                    ),
                    PortalJobApplicationRecord(
                        id=f"IDENTITY-OTHER-{suffix}",
                        job_id=f"job-other-{suffix}",
                        job_code=f"IDENTITY-OTHER-{suffix}",
                        company_name="Other Company",
                        job_title="Other Role",
                        role_type="INTERNSHIP",
                        student_roll=other_roll,
                        student_name="Other Student",
                        student_cgpa="8.00",
                        resume_title="Other Resume",
                        status="APPLIED",
                        applied_at="2026-12-01",
                    ),
                ]
            )
            await db.commit()

        forged_sync = await client.put(
            "/api/v1/portal-state/sync",
            headers=student_headers,
            json={
                "studentRoll": other_roll,
                "studentProfile": {
                    "studentRoll": other_roll,
                    "headline": "My authenticated profile",
                },
            },
        )
        assert forged_sync.status_code == 200, forged_sync.text
        async with AsyncSessionLocal() as db:
            own_student = (
                await db.execute(select(Student).where(Student.roll_number == registered_roll))
            ).scalar_one()

            own_profile = (
                await db.execute(select(StudentProfile).where(StudentProfile.student_id == own_student.id))
            ).scalar_one_or_none()

            other_student = (
                await db.execute(select(Student).where(Student.roll_number == other_roll))
            ).scalar_one_or_none()

            assert own_profile is not None
            assert own_profile.headline == "My authenticated profile"
            assert other_student is None

        bootstrap = await client.get(
            "/api/v1/portal-state/bootstrap",
            headers=student_headers,
            params={"student_roll": other_roll},
        )
        assert bootstrap.status_code == 200, bootstrap.text
        data = bootstrap.json()
        assert data["studentProfile"]["studentRoll"] == registered_roll
        assert [row["id"] for row in data["snapshot"]["applications"]] == [f"IDENTITY-OWN-{suffix}"]


@pytest.mark.asyncio
async def test_brule35_pending_acceptance_rejects_different_existing_acceptance() -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None

        # The legacy offer being reconciled by the portal sync.
        replay_offer = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "pending-replay-legacy",
            canonical_offer=False,
            legacy_offer=True,
            legacy_status="ACCEPTED",
        )

        # A different canonical offer has already been accepted.
        other_accepted_offer = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.FULL_TIME,
            "pending-replay-conflicting-canonical",
            canonical_offer=True,
            legacy_offer=False,
            canonical_status=OfferStatus.ACCEPTED,
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.put(
            "/api/v1/portal-state/sync",
            headers=headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": replay_offer["portal_application"].id,
                            "status": ApplicationStatus.OFFER_ACCEPTED.value,
                        }
                    ]
                }
            },
        )

    assert response.status_code == 409
    assert "BRULE-35" in response.json()["detail"]

    # The failed sync must not persist the attempted reconciliation.
    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        replay_application = await db.get(
            PortalJobApplicationRecord,
            replay_offer["portal_application"].id,
        )
        replay_legacy_offer = await db.get(
            PortalOfferLetterRecord,
            _legacy_offer_record(replay_offer).id,
        )
        conflicting_canonical_offer = await db.get(
            OfferLetter,
            _canonical_offer_record(other_accepted_offer).id,
        )

        assert refreshed_student is not None
        assert replay_application is not None
        assert replay_legacy_offer is not None
        assert conflicting_canonical_offer is not None

        assert refreshed_student.is_placed is False
        assert replay_application.status == ApplicationStatus.OFFERED.value
        assert replay_legacy_offer.status == OfferStatus.ACCEPTED.value
        assert conflicting_canonical_offer.status == OfferStatus.ACCEPTED


@pytest.mark.asyncio
async def test_brule35_pending_acceptance_allows_replay_of_same_accepted_offer() -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None

        replay_offer = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "pending-replay-same-legacy",
            canonical_offer=False,
            legacy_offer=True,
            legacy_status="ACCEPTED",
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.put(
            "/api/v1/portal-state/sync",
            headers=headers,
            json={
                "snapshot": {
                    "applications": [
                        {
                            "id": replay_offer["portal_application"].id,
                            "status": ApplicationStatus.OFFER_ACCEPTED.value,
                        }
                    ]
                }
            },
        )

    assert response.status_code == 200

    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        portal_application = await db.get(
            PortalJobApplicationRecord,
            replay_offer["portal_application"].id,
        )
        domain_application = await db.get(
            JobApplication,
            replay_offer["domain_application"].id,
        )
        legacy_offer = await db.get(
            PortalOfferLetterRecord,
            _legacy_offer_record(replay_offer).id,
        )

        assert refreshed_student is not None
        assert portal_application is not None
        assert domain_application is not None
        assert legacy_offer is not None

        assert refreshed_student.is_placed is True
        assert portal_application.status == ApplicationStatus.OFFER_ACCEPTED.value
        assert domain_application.status == ApplicationStatus.OFFER_ACCEPTED
        assert legacy_offer.status == OfferStatus.ACCEPTED.value


@pytest.mark.asyncio
async def test_brule35_idempotent_offer_replay_rejects_different_accepted_offer() -> None:
    async with TestSessionLocal() as db:
        student = await db.scalar(select(Student).where(Student.roll_number == "22F3001234"))
        assert student is not None

        replay_offer = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.INTERNSHIP,
            "idempotent-replay-legacy",
            canonical_offer=False,
            legacy_offer=True,
            legacy_status=OfferStatus.ACCEPTED.value,
        )

        other_accepted_offer = await _seed_offer_workflow(
            db,
            student,
            JobRoleType.FULL_TIME,
            "idempotent-replay-conflicting-canonical",
            canonical_offer=True,
            legacy_offer=False,
            canonical_status=OfferStatus.ACCEPTED,
        )
        await db.commit()

    headers = await _seeded_student_auth_headers()

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        response = await client.put(
            "/api/v1/portal-state/sync",
            headers=headers,
            json={
                "snapshot": {
                    "offers": [
                        _legacy_offer_payload(
                            _legacy_offer_record(replay_offer),
                            OfferStatus.ACCEPTED.value,
                        )
                    ]
                }
            },
        )

    assert response.status_code == 409
    assert "BRULE-35" in response.json()["detail"]

    async with TestSessionLocal() as db:
        refreshed_student = await db.get(Student, student.id)
        replay_application = await db.get(
            PortalJobApplicationRecord,
            replay_offer["portal_application"].id,
        )
        conflicting_offer = await db.get(
            OfferLetter,
            _canonical_offer_record(other_accepted_offer).id,
        )

        assert refreshed_student is not None
        assert replay_application is not None
        assert conflicting_offer is not None

        assert refreshed_student.is_placed is False
        assert replay_application.status == ApplicationStatus.OFFERED.value
        assert conflicting_offer.status == OfferStatus.ACCEPTED
