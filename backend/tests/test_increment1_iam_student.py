import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.audit.models import AuditLog
from app.modules.audit.service import ImmutableAuditError
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.seed import ensure_base_seed, hash_password
from app.modules.portal_state.models import PortalExaminerEvaluationRecord
from app.modules.student.models import ProgramType, Student
from app.modules.training.models import ExaminerEvaluation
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
async def test_admin_can_delete_user_and_deleted_user_cannot_login():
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

        # Create a disposable user
        create = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "delete.test@ds.study.iitm.ac.in",
                "full_name": "Delete Test User",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "TestPass_123!",
            },
        )
        assert create.status_code == 201
        user_id = create.json()["user_id"]

        # Delete the user
        delete = await client.delete(
            f"/api/v1/admin/users/{user_id}",
            headers=admin_headers,
        )
        assert delete.status_code == 200
        assert delete.json()["status"] == "deleted"

        # Verify the database no longer contains the user
        async with AsyncSessionLocal() as session:
            deleted_user = await session.execute(
                select(User).where(User.email == "delete.test@ds.study.iitm.ac.in")
            )
            assert deleted_user.scalar_one_or_none() is None

            audit = await session.execute(
                select(AuditLog).where(
                    AuditLog.action == "ADMIN_USER_DELETED",
                    AuditLog.entity_id == user_id,
                )
            )
            assert audit.scalar_one_or_none() is not None

        # Deleted user must not be able to log in
        deleted_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "delete.test@ds.study.iitm.ac.in",
                "password": "TestPass_123!",
                "role": "STUDENT",
            },
        )
        assert deleted_login.status_code in (401, 403)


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
async def test_deleting_examiner_preserves_student_evaluations():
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

        # Create disposable Student
        student_create = await client.post(
            "/api/v1/admin/users",
            headers=headers,
            json={
                "email": "preserve.student@ds.study.iitm.ac.in",
                "full_name": "Preserve Test Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "TestPass_123!",
            },
        )
        assert student_create.status_code == 201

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

            student = (
                await session.execute(
                    select(Student).where(Student.user_id == student_user.id)
                )
            ).scalar_one()
            student.roll_number = "PRESERVE001"
            student.program = ProgramType.BS_DATA_SCIENCE
            await session.flush()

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
async def test_only_super_admin_can_grant_or_manage_super_admin_role():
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

        async with AsyncSessionLocal() as session:
            super_admin_role = (
                await session.execute(select(Role).where(Role.name == RoleName.SUPER_ADMIN))
            ).scalar_one()
            pending_super_admin = User(
                email="pending.security.super-admin@test.iitm.ac.in",
                full_name="Pending Security Super Admin",
                is_active=False,
                approval_status="PENDING",
                password_hash=hash_password("StrongPass_123!"),
            )
            session.add(pending_super_admin)
            await session.flush()
            pending_super_admin_id = pending_super_admin.id
            session.add(
                UserRole(
                    user_id=pending_super_admin.id,
                    role_id=super_admin_role.id,
                    is_primary=True,
                )
            )
            await session.commit()

        for decision in ("APPROVED", "REJECTED"):
            denied_decision = await client.post(
                f"/api/v1/admin/registrations/{pending_super_admin_id}/decision",
                headers=admin_headers,
                json={"decision": decision},
            )
            assert denied_decision.status_code == 403
            assert denied_decision.json()["detail"] == (
                "You are not authorised to decide this registration."
            )

        denied_create = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "admin.created.super@test.iitm.ac.in",
                "full_name": "Denied Super Admin",
                "role": "SUPER_ADMIN",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert denied_create.status_code == 403

        ordinary_user = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": "grant.target@test.iitm.ac.in",
                "full_name": "Grant Target",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert ordinary_user.status_code == 201
        target_id = ordinary_user.json()["user_id"]

        denied_promotion = await client.patch(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
            json={"role": "SUPER_ADMIN"},
        )
        assert denied_promotion.status_code == 403

        async with AsyncSessionLocal() as session:
            super_admin_role = (
                await session.execute(select(Role).where(Role.name == RoleName.SUPER_ADMIN))
            ).scalar_one()
            super_admin = User(
                email="security.super-admin@test.iitm.ac.in",
                full_name="Security Super Admin",
                is_active=True,
                approval_status="APPROVED",
                password_hash=hash_password("StrongPass_123!"),
            )
            session.add(super_admin)
            await session.flush()
            session.add(
                UserRole(
                    user_id=super_admin.id,
                    role_id=super_admin_role.id,
                    is_primary=True,
                )
            )
            await session.commit()

        super_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "security.super-admin@test.iitm.ac.in",
                "password": "StrongPass_123!",
                "role": "SUPER_ADMIN",
            },
        )
        assert super_login.status_code == 200
        super_headers = {"Authorization": f"Bearer {super_login.json()['access_token']}"}

        approved_super_admin = await client.post(
            f"/api/v1/admin/registrations/{pending_super_admin_id}/decision",
            headers=super_headers,
            json={"decision": "APPROVED"},
        )
        assert approved_super_admin.status_code == 200
        assert approved_super_admin.json()["approval_status"] == "APPROVED"

        created_super_admin = await client.post(
            "/api/v1/admin/users",
            headers=super_headers,
            json={
                "email": "super.created@test.iitm.ac.in",
                "full_name": "Created Super Admin",
                "role": "SUPER_ADMIN",
                "approval_status": "APPROVED",
                "password": "StrongPass_123!",
            },
        )
        assert created_super_admin.status_code == 201
        assert created_super_admin.json()["role"] == "SUPER_ADMIN"

        promoted_user = await client.patch(
            f"/api/v1/admin/users/{target_id}",
            headers=super_headers,
            json={"role": "SUPER_ADMIN"},
        )
        assert promoted_user.status_code == 200
        assert promoted_user.json()["role"] == "SUPER_ADMIN"

        denied_super_admin_update = await client.patch(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
            json={"full_name": "Unauthorized edit"},
        )
        assert denied_super_admin_update.status_code == 403

        denied_super_admin_delete = await client.delete(
            f"/api/v1/admin/users/{target_id}",
            headers=admin_headers,
        )
        assert denied_super_admin_delete.status_code == 403

        registrations = [
            (
                "STUDENT",
                f"26F{uuid.uuid4().hex[:7].upper()}@ds.study.iitm.ac.in",
            ),
            ("RECRUITER", f"recruiter.{uuid.uuid4().hex[:8]}@company.example"),
            ("EXAMINER", f"examiner.{uuid.uuid4().hex[:8]}@study.iitm.ac.in"),
        ]
        for role, email in registrations:
            registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "full_name": f"Pending {role.title()}",
                    "role": role,
                    "password": "StrongPass_123!",
                },
            )
            assert registration.status_code == 201, registration.text
            decision = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert decision.status_code == 200, decision.text
            assert decision.json()["approval_status"] == "APPROVED"
