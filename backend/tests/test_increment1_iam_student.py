import uuid
from datetime import date

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.audit.models import AuditLog
from app.modules.audit.service import ImmutableAuditError
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.seed import hash_password
from app.modules.portal_state.models import (
    ActivityPointSubmissionRecord,
    PortalExaminerEvaluationRecord,
    PortalStateSnapshot,
    StudentTrainingStageRecord,
)
from app.modules.student.models import (
    ProgramType,
    Student,
    StudentExperience,
    StudentProject,
)
from app.modules.training.models import ExaminerEvaluation
from app.shared.database import AsyncSessionLocal


@pytest.fixture(autouse=True)
async def setup_db(isolated_test_database):
    yield


@pytest.mark.asyncio
async def test_domain_validation_and_rbac():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Personal gmail blocked for student login
        bad_student = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "random@gmail.com",
                "full_name": "Test",
                "password": "IrrelevantPass_123!",
                "role": "STUDENT",
            },
        )
        assert bad_student.status_code == 403

        # 2. Personal gmail blocked for recruiter login
        bad_recruiter = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "hr@gmail.com",
                "full_name": "HR",
                "password": "IrrelevantPass_123!",
                "role": "RECRUITER",
            },
        )
        assert bad_recruiter.status_code == 403

        # 3. Official IITM BS email succeeds
        login_res = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "password": "123456",
                "full_name": "Aarav Sharma",
                "role": "STUDENT",
            },
        )
        assert login_res.status_code == 200
        student_token = login_res.json()["access_token"]

        # 4. Student cannot read audit logs (403)
        forbidden_audit = await client.get(
            "/api/v1/audit-logs",
            headers={"Authorization": f"Bearer {student_token}"},
        )
        assert forbidden_audit.status_code == 403

        # 5. Switch role to ADMIN and read audit logs (200)
        switch_res = await client.post(
            "/api/v1/auth/switch-role",
            json={"target_role": "ADMIN"},
            headers={"Authorization": f"Bearer {student_token}"},
        )
        assert switch_res.status_code == 200
        admin_token = switch_res.json()["access_token"]

        audit_res = await client.get(
            "/api/v1/audit-logs",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert audit_res.status_code == 200
        assert len(audit_res.json()) >= 2


@pytest.mark.asyncio
async def test_max_three_active_resumes_brule_55():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "full_name": "Aarav Sharma",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # Upload 3 resumes -> all succeed
        for idx in range(1, 4):
            res = await client.post(
                "/api/v1/students/me/resumes",
                json={
                    "label": f"Resume V{idx}",
                    "file_name": f"aarav_v{idx}.pdf",
                    "file_size_bytes": 240000,
                    "is_default": idx == 1,
                },
                headers=headers,
            )
            assert res.status_code == 201

        # 4th resume must fail with 409 Conflict
        fourth = await client.post(
            "/api/v1/students/me/resumes",
            json={
                "label": "Resume V4",
                "file_name": "aarav_v4.pdf",
                "file_size_bytes": 240000,
                "is_default": False,
            },
            headers=headers,
        )
        assert fourth.status_code == 409

        # Archive 1 resume -> 4th upload now succeeds
        fourth.json()
        ws = (await client.get("/api/v1/students/me", headers=headers)).json()
        del_res = await client.delete(
            f"/api/v1/students/me/resumes/{ws['resumes'][0]['id']}", headers=headers
        )
        assert del_res.status_code == 200

        retry = await client.post(
            "/api/v1/students/me/resumes",
            json={
                "label": "Resume V4",
                "file_name": "aarav_v4.pdf",
                "file_size_bytes": 240000,
                "is_default": False,
            },
            headers=headers,
        )
        assert retry.status_code == 201


@pytest.mark.asyncio
async def test_student_project_and_experience_crud():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "full_name": "Aarav Sharma",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert login.status_code == 200

        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # 1. Create project.
        created = await client.post(
            "/api/v1/students/me/projects",
            json={
                "title": "Placement Analytics Platform",
                "description": "Built a student placement analytics platform.",
                "tech_stack": "Python, FastAPI, React",
                "repo_url": "https://github.com/example/project",
                "start_date": "2026-01-01",
                "end_date": "2026-03-31",
            },
            headers=headers,
        )
        assert created.status_code == 201

        project = created.json()["projects"][0]
        project_id = project["id"]
        assert project["title"] == "Placement Analytics Platform"

        # 2. Update project.
        updated = await client.patch(
            f"/api/v1/students/me/projects/{project_id}",
            json={
                "title": "Placement Analytics Platform v2",
                "tech_stack": "Python, FastAPI, React, PostgreSQL",
            },
            headers=headers,
        )
        assert updated.status_code == 200
        assert updated.json()["projects"][0]["title"] == ("Placement Analytics Platform v2")

        # 3. Reject invalid project dates.
        invalid_project = await client.post(
            "/api/v1/students/me/projects",
            json={
                "title": "Invalid Project",
                "description": "Invalid date range.",
                "start_date": "2026-04-01",
                "end_date": "2026-03-01",
            },
            headers=headers,
        )
        assert invalid_project.status_code == 422

        # 4. Create experience.
        experience_created = await client.post(
            "/api/v1/students/me/experiences",
            json={
                "organization": "DataMidaz",
                "role_title": "Data Analyst",
                "experience_type": "FULL_TIME",
                "description": "Worked on analytics and data engineering.",
                "start_date": "2026-04-01",
                "is_current": True,
            },
            headers=headers,
        )
        assert experience_created.status_code == 201

        experience = experience_created.json()["experiences"][0]
        experience_id = experience["id"]
        assert experience["organization"] == "DataMidaz"

        # 5. Update experience.
        experience_updated = await client.patch(
            f"/api/v1/students/me/experiences/{experience_id}",
            json={
                "role_title": "Senior Data Analyst",
                "description": "Updated experience description.",
            },
            headers=headers,
        )
        assert experience_updated.status_code == 200
        assert experience_updated.json()["experiences"][0]["role_title"] == ("Senior Data Analyst")

        # 6. Reject an end date for a current experience.
        invalid_experience = await client.patch(
            f"/api/v1/students/me/experiences/{experience_id}",
            json={"end_date": "2026-12-31"},
            headers=headers,
        )
        assert invalid_experience.status_code == 422

        # 7. Delete project.
        project_deleted = await client.delete(
            f"/api/v1/students/me/projects/{project_id}",
            headers=headers,
        )
        assert project_deleted.status_code == 200
        assert all(p["id"] != project_id for p in project_deleted.json()["projects"])

        # 8. Delete experience.
        experience_deleted = await client.delete(
            f"/api/v1/students/me/experiences/{experience_id}",
            headers=headers,
        )
        assert experience_deleted.status_code == 200
        assert all(e["id"] != experience_id for e in experience_deleted.json()["experiences"])

        # 9. Verify deleted records cannot be accessed again.
        missing_project = await client.patch(
            f"/api/v1/students/me/projects/{project_id}",
            json={"title": "Should Not Exist"},
            headers=headers,
        )
        assert missing_project.status_code == 404

        missing_experience = await client.patch(
            f"/api/v1/students/me/experiences/{experience_id}",
            json={"role_title": "Should Not Exist"},
            headers=headers,
        )
        assert missing_experience.status_code == 404


@pytest.mark.asyncio
async def test_student_cannot_modify_another_students_project_or_experience():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as Student A.
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "full_name": "Aarav Sharma",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        assert login.status_code == 200

        student_a_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Provision Student B and their records directly.
        async with AsyncSessionLocal() as session:
            student_role = (
                await session.execute(select(Role).where(Role.name == RoleName.STUDENT))
            ).scalar_one()

            user_b = User(
                email="isolation.student@ds.study.iitm.ac.in",
                full_name="Isolation Test Student",
                password_hash=hash_password("OtherPass_123!"),
                is_active=True,
                approval_status="APPROVED",
            )
            session.add(user_b)
            await session.flush()

            session.add(
                UserRole(
                    user_id=user_b.id,
                    role_id=student_role.id,
                    is_primary=True,
                )
            )

            student_b = Student(
                user_id=user_b.id,
                roll_number="ISOLATION001",
                program=ProgramType.BS_DATA_SCIENCE,
            )
            session.add(student_b)
            await session.flush()

            foreign_project = StudentProject(
                student_id=student_b.id,
                title="Student B Private Project",
                description="Must remain inaccessible to Student A.",
            )

            foreign_experience = StudentExperience(
                student_id=student_b.id,
                organization="Student B Private Organization",
                role_title="Research Intern",
                experience_type="INTERNSHIP",
                start_date=date(2026, 1, 1),
            )

            session.add_all([foreign_project, foreign_experience])
            await session.flush()

            project_id = str(foreign_project.id)
            experience_id = str(foreign_experience.id)

            await session.commit()

        # Student A must not update Student B's project.
        project_update = await client.patch(
            f"/api/v1/students/me/projects/{project_id}",
            json={"title": "Unauthorized modification"},
            headers=student_a_headers,
        )
        assert project_update.status_code == 404

        # Student A must not delete Student B's project.
        project_delete = await client.delete(
            f"/api/v1/students/me/projects/{project_id}",
            headers=student_a_headers,
        )
        assert project_delete.status_code == 404

        # Student A must not update Student B's experience.
        experience_update = await client.patch(
            f"/api/v1/students/me/experiences/{experience_id}",
            json={"role_title": "Unauthorized modification"},
            headers=student_a_headers,
        )
        assert experience_update.status_code == 404

        # Student A must not delete Student B's experience.
        experience_delete = await client.delete(
            f"/api/v1/students/me/experiences/{experience_id}",
            headers=student_a_headers,
        )
        assert experience_delete.status_code == 404

        # Verify that Student B's records remain unchanged.
        async with AsyncSessionLocal() as session:
            project = await session.get(StudentProject, uuid.UUID(project_id))
            experience = await session.get(StudentExperience, uuid.UUID(experience_id))

            assert project is not None
            assert project.title == "Student B Private Project"

            assert experience is not None
            assert experience.role_title == "Research Intern"


@pytest.mark.asyncio
async def test_audit_log_immutability():
    async with AsyncSessionLocal() as session:
        log = (await session.execute(select(AuditLog).limit(1))).scalar_one_or_none()
        if log is None:
            log = AuditLog(action="TEST", entity_type="System", entity_id="1")
            session.add(log)
            await session.commit()

        log.action = "TAMPERED"
        with pytest.raises(ImmutableAuditError):
            await session.commit()
        await session.rollback()


@pytest.mark.asyncio
async def test_admin_can_delete_user_and_deleted_user_cannot_login(
    register_approved_student,
):
    transport = ASGITransport(app=app)

    email = "delete.test@ds.study.iitm.ac.in"
    roll = "26F3009001"
    other_email = "other.student@ds.study.iitm.ac.in"
    other_roll = "26F3009002"
    stage_id = "DEL_TEST_STAGE"
    submission_id = "delete-test-submission"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        student = await register_approved_student(
            client,
            admin_headers,
            email=email,
            full_name="Delete Test User",
            roll_number=roll,
        )
        user_id = student["user_id"]

        # Seed student-specific records and shared snapshot data.
        async with AsyncSessionLocal() as session:
            session.add(
                StudentTrainingStageRecord(
                    student_roll=roll,
                    stage_id=stage_id,
                    level=1,
                    stage_num=99,
                    title="Deletion regression test",
                    description="Temporary test score",
                    evaluation_type="MARKS",
                    max_marks=100,
                    min_required=50,
                    obtained_marks=88,
                    attempts_used=1,
                    max_attempts=2,
                    status_text="PASSED",
                )
            )

            session.add(
                ActivityPointSubmissionRecord(
                    id=submission_id,
                    student_name="Delete Test User",
                    student_email=email,
                    activity_id="DELETE_TEST_ACTIVITY",
                    evidence_file_name="proof.pdf",
                    evidence_file_type="application/pdf",
                    evidence_file_size="1024",
                    proof_url="https://example.invalid/proof.pdf",
                    completed_date="2026-12-24",
                    review_status="PENDING_COORDINATOR",
                )
            )

            global_snapshot = await session.get(
                PortalStateSnapshot,
                "GLOBAL_PORTAL_STATE",
            )

            if global_snapshot is None:
                global_snapshot = PortalStateSnapshot(
                    scope_key="GLOBAL_PORTAL_STATE",
                    payload={},
                )
                session.add(global_snapshot)

            payload = dict(global_snapshot.payload or {})

            registrations = list(payload.get("registrations", []))
            registrations = [
                item
                for item in registrations
                if not (
                    isinstance(item, dict)
                    and str(item.get("email", "")).lower() in {email.lower(), other_email.lower()}
                )
            ]
            registrations.extend(
                [
                    {"id": "delete-test", "email": email, "role": "STUDENT"},
                    {"id": "other-test", "email": other_email, "role": "STUDENT"},
                ]
            )
            payload["registrations"] = registrations

            stages = dict(payload.get("trainingStagesByRoll", {}))
            stages[roll] = [
                {
                    "id": stage_id,
                    "level": 1,
                    "stageNum": 99,
                    "title": "Old score",
                    "description": "Test",
                    "evaluationType": "MARKS",
                    "maxMarks": 100,
                    "minRequired": 50,
                    "obtainedMarks": 88,
                    "attemptsUsed": 1,
                    "maxAttempts": 2,
                    "statusText": "PASSED",
                }
            ]
            stages[other_roll] = [
                {
                    "id": "OTHER_STAGE",
                    "level": 1,
                    "stageNum": 1,
                    "title": "Other student",
                    "description": "Preserve",
                    "evaluationType": "MARKS",
                    "maxMarks": 100,
                    "minRequired": 50,
                    "obtainedMarks": 75,
                    "attemptsUsed": 1,
                    "maxAttempts": 2,
                    "statusText": "PASSED",
                }
            ]
            payload["trainingStagesByRoll"] = stages

            question_bank = list(payload.get("questionBank", []))
            question_bank.append(
                {
                    "id": "DELETE_TEST_SHARED_QUESTION",
                    "domain": "DATA_SCIENCE",
                    "track": "INTERNSHIP",
                    "prompt": "Shared configuration preservation test",
                    "options": ["A", "B"],
                    "correctIndex": 0,
                }
            )
            payload["questionBank"] = question_bank

            global_snapshot.payload = payload
            await session.commit()

        # Delete the student through the real Admin endpoint.
        delete = await client.delete(
            f"/api/v1/admin/users/{user_id}",
            headers=admin_headers,
        )
        assert delete.status_code == 200, delete.text
        assert delete.json()["status"] == "deleted"

        async with AsyncSessionLocal() as session:
            assert (
                await session.execute(select(User).where(User.email == email))
            ).scalar_one_or_none() is None

            assert (
                await session.execute(
                    select(StudentTrainingStageRecord).where(
                        StudentTrainingStageRecord.student_roll == roll,
                        StudentTrainingStageRecord.stage_id == stage_id,
                    )
                )
            ).scalar_one_or_none() is None

            assert (
                await session.execute(
                    select(ActivityPointSubmissionRecord).where(
                        ActivityPointSubmissionRecord.id == submission_id
                    )
                )
            ).scalar_one_or_none() is None

            updated_snapshot = await session.get(
                PortalStateSnapshot,
                "GLOBAL_PORTAL_STATE",
            )
            payload = updated_snapshot.payload

            assert not any(
                isinstance(item, dict) and str(item.get("email", "")).lower() == email.lower()
                for item in payload.get("registrations", [])
            )

            assert roll not in {str(key).strip().upper() for key in payload.get("trainingStagesByRoll", {})}

            assert other_roll in {str(key).strip().upper() for key in payload.get("trainingStagesByRoll", {})}

            assert any(
                isinstance(item, dict) and item.get("email", "").lower() == other_email.lower()
                for item in payload.get("registrations", [])
            )

            assert any(
                item.get("id") == "DELETE_TEST_SHARED_QUESTION" for item in payload.get("questionBank", [])
            )

            audit = await session.execute(
                select(AuditLog).where(
                    AuditLog.action == "ADMIN_USER_DELETED",
                    AuditLog.entity_id == user_id,
                )
            )
            assert audit.scalar_one_or_none() is not None

        # The deleted user must not be able to log in.
        deleted_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": email,
                "password": "TestPassword123!",
                "role": "STUDENT",
            },
        )
        assert deleted_login.status_code in (401, 403)

        # Register the exact same email and roll number again.
        recreated = await register_approved_student(
            client,
            admin_headers,
            email=email,
            full_name="Delete Test User",
            roll_number=roll,
        )
        assert recreated["user_id"] != user_id

        async with AsyncSessionLocal() as session:
            assert (
                await session.execute(
                    select(StudentTrainingStageRecord).where(
                        StudentTrainingStageRecord.student_roll == roll,
                        StudentTrainingStageRecord.stage_id == stage_id,
                    )
                )
            ).scalar_one_or_none() is None

            assert (
                await session.execute(
                    select(ActivityPointSubmissionRecord).where(
                        ActivityPointSubmissionRecord.student_email == email
                    )
                )
            ).scalar_one_or_none() is None


@pytest.mark.asyncio
async def test_admin_cannot_delete_self_or_protected_admin():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as the primary Admin
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        admin_id = login.json()["user_id"]

        # Admin cannot delete their own account
        self_delete = await client.delete(
            f"/api/v1/admin/users/{admin_id}",
            headers=admin_headers,
        )
        assert self_delete.status_code == 400

        # Create a second, sole-role Admin account
        create = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "protected.admin@test.iitm.ac.in",
                "full_name": "Protected Test Admin",
                "role": "ADMIN",
                "approval_status": "APPROVED",
                "password": "TestPass_123!",
            },
        )
        assert create.status_code == 201
        protected_id = create.json()["user_id"]

        # The primary Admin cannot delete another sole-role Admin
        protected_delete = await client.delete(
            f"/api/v1/admin/users/{protected_id}",
            headers=admin_headers,
        )
        assert protected_delete.status_code == 403

        # Verify the protected account still exists
        async with AsyncSessionLocal() as session:
            protected_user = await session.execute(select(User).where(User.id == protected_id))
            assert protected_user.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_admin_can_delete_examiner_user_and_deleted_examiner_cannot_login():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as the seeded Admin
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Create a disposable Examiner
        create = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "delete.examiner@test.iitm.ac.in",
                "full_name": "Delete Test Examiner",
                "role": "EXAMINER",
                "approval_status": "APPROVED",
                "password": "TestPass_123!",
            },
        )
        assert create.status_code == 201
        user_id = create.json()["user_id"]

        # Delete the Examiner
        delete = await client.delete(
            f"/api/v1/admin/users/{user_id}",
            headers=admin_headers,
        )
        assert delete.status_code == 200
        assert delete.json()["status"] == "deleted"

        # Verify user and role records are removed
        async with AsyncSessionLocal() as session:
            deleted_user = await session.execute(
                select(User).where(User.email == "delete.examiner@test.iitm.ac.in")
            )
            assert deleted_user.scalar_one_or_none() is None

            audit = await session.execute(
                select(AuditLog).where(
                    AuditLog.action == "ADMIN_USER_DELETED",
                    AuditLog.entity_id == user_id,
                )
            )
            assert audit.scalar_one_or_none() is not None

        # Deleted Examiner must not be able to log in
        deleted_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "delete.examiner@test.iitm.ac.in",
                "password": "TestPass_123!",
                "role": "EXAMINER",
            },
        )
        assert deleted_login.status_code in (401, 403)


@pytest.mark.asyncio
async def test_deleting_examiner_preserves_student_evaluations(register_approved_student):
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as Admin
        login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # Create disposable Examiner
        examiner_create = await client.post(
            "/api/v1/admin/users",
            headers=headers,
            json={
                "email": "preserve.examiner@test.iitm.ac.in",
                "full_name": "Preserve Test Examiner",
                "role": "EXAMINER",
                "approval_status": "APPROVED",
                "password": "TestPass_123!",
            },
        )
        assert examiner_create.status_code == 201
        examiner_id = examiner_create.json()["user_id"]

        # Create disposable Student through the real registration workflow.
        await register_approved_student(
            client,
            headers,
            email="preserve.student@ds.study.iitm.ac.in",
            full_name="Preserve Test Student",
            roll_number="PRESERVE001",
        )

        # Create student and both evaluation records
        async with AsyncSessionLocal() as session:
            examiner = (
                await session.execute(select(User).where(User.email == "preserve.examiner@test.iitm.ac.in"))
            ).scalar_one()

            student_user = (
                await session.execute(
                    select(User).where(User.email == "preserve.student@ds.study.iitm.ac.in")
                )
            ).scalar_one()

            # Reuse the canonical Student record created during registration.
            student = (
                await session.execute(select(Student).where(Student.user_id == student_user.id))
            ).scalar_one()

            training_eval = ExaminerEvaluation(
                student_id=student.id,
                examiner_id=examiner.id,
                examiner_email=examiner.email,
                skillsets_observed=["Python", "SQL"],
                programming_rating=4,
                data_science_rating=5,
                communication_rating=4,
                is_placement_ready=True,
                performing_exceptionally_good=False,
                remedial_tasks=[],
                examiner_notes="Preserve this training evaluation",
            )
            portal_eval = PortalExaminerEvaluationRecord(
                id="PRESERVE-EVAL-001",
                student_roll="PRESERVE001",
                examiner_email=examiner.email,
                skillsets=["Python", "SQL"],
                programming_rating=4,
                data_science_rating=5,
                communication_rating=4,
                is_placement_ready=True,
                performing_exceptionally_good=False,
                remedial_tasks=[],
                notes="Preserve this portal evaluation",
                evaluated_at="2026-12-05T00:00:00+00:00",
            )

            session.add_all([training_eval, portal_eval])
            await session.commit()

            training_eval_id = training_eval.id

        # Delete Examiner
        delete = await client.delete(
            f"/api/v1/admin/users/{examiner_id}",
            headers=headers,
        )
        assert delete.status_code == 200

        # Verify both evaluations survive with their historical data
        async with AsyncSessionLocal() as session:
            preserved_training = (
                await session.execute(
                    select(ExaminerEvaluation).where(ExaminerEvaluation.id == training_eval_id)
                )
            ).scalar_one_or_none()

            assert preserved_training is not None
            assert preserved_training.examiner_id is None
            assert preserved_training.examiner_email == "preserve.examiner@test.iitm.ac.in"
            assert preserved_training.skillsets_observed == ["Python", "SQL"]
            assert preserved_training.programming_rating == 4
            assert preserved_training.data_science_rating == 5
            assert preserved_training.communication_rating == 4
            assert preserved_training.is_placement_ready is True
            assert preserved_training.examiner_notes == "Preserve this training evaluation"

            preserved_portal = (
                await session.execute(
                    select(PortalExaminerEvaluationRecord).where(
                        PortalExaminerEvaluationRecord.id == "PRESERVE-EVAL-001"
                    )
                )
            ).scalar_one_or_none()

            assert preserved_portal is not None
            assert preserved_portal.examiner_email == "preserve.examiner@test.iitm.ac.in"
            assert preserved_portal.skillsets == ["Python", "SQL"]
            assert preserved_portal.programming_rating == 4
            assert preserved_portal.data_science_rating == 5
            assert preserved_portal.communication_rating == 4
            assert preserved_portal.is_placement_ready is True
            assert preserved_portal.notes == "Preserve this portal evaluation"


@pytest.mark.asyncio
async def test_admin_can_grant_and_manage_admin_role_with_protected_admin_accounts():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        # Create a pending ADMIN registration directly.
        async with AsyncSessionLocal() as session:
            admin_role = (await session.execute(select(Role).where(Role.name == RoleName.ADMIN))).scalar_one()

            pending_admin = User(
                email="pending.security.admin@test.iitm.ac.in",
                full_name="Pending Administrator",
                is_active=False,
                approval_status="PENDING",
                password_hash=hash_password("StrongPass_123!"),
            )
            session.add(pending_admin)
            await session.flush()

            pending_admin_id = pending_admin.id

            session.add(
                UserRole(
                    user_id=pending_admin.id,
                    role_id=admin_role.id,
                    is_primary=True,
                )
            )
            await session.commit()

        # ADMIN can decide an ADMIN registration.
        approved_registration = await client.post(
            f"/api/v1/admin/registrations/{pending_admin_id}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert approved_registration.status_code == 200
        assert approved_registration.json()["approval_status"] == "APPROVED"

        # ADMIN can create another ADMIN account.
        created_admin = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "admin.created@test.iitm.ac.in",
                "full_name": "Created Administrator",
                "role": "ADMIN",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert created_admin.status_code == 201
        assert created_admin.json()["role"] == "ADMIN"

        # ADMIN can create an ordinary user.
        ordinary_user = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "grant.target@test.iitm.ac.in",
                "full_name": "Grant Target",
                "role": "RECRUITER",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert ordinary_user.status_code == 201
        target_id = ordinary_user.json()["user_id"]
        assert ordinary_user.status_code == 201
        target_id = ordinary_user.json()["user_id"]

        # ADMIN can promote an ordinary user to ADMIN.
        promoted_admin = await client.patch(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
            json={"role": "ADMIN"},
        )
        assert promoted_admin.status_code == 200
        assert promoted_admin.json()["role"] == "ADMIN"

        # A sole-role ADMIN account remains protected from modification
        # or deletion by another ADMIN.
        protected_admin_update = await client.patch(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
            json={"full_name": "Unauthorized edit"},
        )
        assert protected_admin_update.status_code == 403

        protected_admin_delete = await client.delete(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
        )
        assert protected_admin_delete.status_code == 403

        # ADMIN can approve ordinary registrations.
        registrations = [
            (
                "STUDENT",
                f"26F{uuid.uuid4().hex[:7].upper()}@ds.study.iitm.ac.in",
            ),
            ("RECRUITER", f"recruiter.{uuid.uuid4().hex[:8]}@company.example"),
            ("EXAMINER", f"examiner.{uuid.uuid4().hex[:8]}@study.iitm.ac.in"),
        ]

        for role, email in registrations:
            registration_payload = {
                "email": email,
                "full_name": f"Pending {role.title()}",
                "role": role,
                "password": "StrongPass_123!",
            }

            if role == "STUDENT":
                registration_payload["student_profile"] = {
                    "rollNumber": f"26F{uuid.uuid4().hex[:7].upper()}",
                    "program": "BS_DATA_SCIENCE",
                    "currentLevel": "BSC",
                    "degreeType": "STANDALONE",
                    "cgpa": "8.00",
                    "activeBacklogs": 0,
                    "gender": "Not specified",
                    "personalEmail": (f"student.{uuid.uuid4().hex[:10]}@example.com"),
                    "mobileNumber": "9876543210",
                    "state": "Tamil Nadu",
                    "category": "GENERAL",
                    "isWorkingProfessional": False,
                    "applyingTrack": "FULL_TIME",
                    "targetDomain": "DATA_SCIENCE",
                }

            registration = await client.post(
                "/api/v1/auth/register",
                json=registration_payload,
            )
            assert registration.status_code == 201, registration.text

            decision = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert decision.status_code == 200, decision.text
            assert decision.json()["approval_status"] == "APPROVED"
