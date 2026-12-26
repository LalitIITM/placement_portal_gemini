import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.fixture(autouse=True)
async def setup_db(isolated_test_database):
    yield


EXAMINER_EMAIL = f"examiner.{uuid.uuid4().hex[:10]}@study.iitm.ac.in"


@pytest.mark.asyncio
async def test_examiner_signup_and_admin_approval_workflow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Admin self-registration is blocked
        bad_admin = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "rogue.admin@iitm.ac.in",
                "password": "TestPassword123",
                "full_name": "Rogue",
                "role": "ADMIN",
            },
        )
        assert bad_admin.status_code == 403

        # 2. Examiner registers -> starts in PENDING state
        reg_res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": EXAMINER_EMAIL,
                "full_name": "Dr. Karthik Narayanan",
                "role": "EXAMINER",
                "password": "ExaminerPass_123!",
                "organization_or_dept": "AI & Data Science Viva Panel",
            },
        )
        assert reg_res.status_code == 201
        reg_data = reg_res.json()
        assert reg_data["approval_status"] == "PENDING"
        assert reg_data["is_active"] is False

        # 3. Examiner login is blocked before Admin approval
        blocked_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": EXAMINER_EMAIL,
                "full_name": "Dr. Karthik Narayanan",
                "password": "ExaminerPass_123!",
                "role": "EXAMINER",
            },
        )
        assert blocked_login.status_code == 403

        # 4. Admin approves Examiner registration
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "full_name": "Placement Admin",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        decision = await client.post(
            f"/api/v1/admin/registrations/{reg_data['user_id']}/decision",
            json={"decision": "APPROVED"},
            headers=admin_headers,
        )
        assert decision.status_code == 200
        assert decision.json()["approval_status"] == "APPROVED"

        # 5. Examiner login now succeeds
        ok_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": EXAMINER_EMAIL,
                "full_name": "Dr. Karthik Narayanan",
                "password": "ExaminerPass_123!",
                "role": "EXAMINER",
            },
        )
        assert ok_login.status_code == 200
        assert ok_login.json()["active_role"] == "EXAMINER"


@pytest.mark.asyncio
async def test_recruiter_and_examiner_onboarding_profiles_are_persisted():
    suffix = uuid.uuid4().hex[:10]
    recruiter_email = f"recruiter.{suffix}@company.example"
    examiner_email = f"examiner.{suffix}@study.iitm.ac.in"
    recruiter_profile = {
        "mobileNumber": "+91 9876543210",
        "companyName": "Example Robotics",
        "companyType": "STARTUP",
        "companySize": "11-50 employees",
        "foundedYear": "2020",
        "companyWebsite": "https://example.test",
        "companyLinkedinUrl": "https://www.linkedin.com/company/example",
        "cinOrGstNumber": "GST123",
        "headquartersLocation": "Chennai, India",
        "hiringLocations": "Chennai, Bengaluru",
        "workMode": "HYBRID",
        "companyOverview": "Robotics and applied machine learning.",
        "designation": "Talent Partner",
        "linkedinUrl": "https://www.linkedin.com/in/talent-partner",
        "hiringMode": "BOTH",
        "targetRoles": "Software Engineer, Data Scientist",
        "expectedHeadcount": "1-5 hires",
        "compensationRange": "12-18 LPA",
        "policyAccepted": True,
    }
    examiner_profile = {
        "mobileNumber": "+91 9876543211",
        "category": "INDUSTRY_MENTOR",
        "organization": "Example Robotics",
        "designation": "Senior Engineer",
        "yearsExperience": 8,
        "linkedinUrl": "https://www.linkedin.com/in/senior-engineer",
        "portfolioOrScholarUrl": "https://example.test/portfolio",
        "evaluationDomain": "BOTH",
        "specializations": "Machine learning, distributed systems",
        "weeklyVivaCapacity": 5,
        "preferredTimeWindow": "Weekday evenings",
        "cvDriveUrl": "https://drive.google.com/file/d/example",
        "coiAccepted": True,
    }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        recruiter_registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": recruiter_email,
                "full_name": "Example Recruiter",
                "role": "RECRUITER",
                "password": "RecruiterPass123",
                "recruiter_profile": recruiter_profile,
            },
        )
        examiner_registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": examiner_email,
                "full_name": "Example Examiner",
                "role": "EXAMINER",
                "password": "ExaminerPass123",
                "examiner_profile": examiner_profile,
            },
        )
        assert recruiter_registration.status_code == 201, recruiter_registration.text
        assert examiner_registration.status_code == 201, examiner_registration.text

        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "full_name": "Placement Admin",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        registrations = await client.get(
            "/api/v1/admin/registrations",
            params={"status_filter": "PENDING"},
            headers=headers,
        )
        assert registrations.status_code == 200, registrations.text
        rows = {row["email"]: row for row in registrations.json()}

    assert rows[recruiter_email]["recruiter_profile"]["companyName"] == "Example Robotics"
    assert rows[recruiter_email]["recruiter_profile"]["companyType"] == "STARTUP"
    assert rows[examiner_email]["examiner_profile"]["organization"] == "Example Robotics"
    assert rows[examiner_email]["examiner_profile"]["yearsExperience"] == 8.0


@pytest.mark.asyncio
async def test_student_signup_persists_onboarding_profile():
    roll_number = f"26F{uuid.uuid4().hex[:7].upper()}"
    email = f"{roll_number.lower()}@ds.study.iitm.ac.in"
    password = "StudentPass_123!"
    profile = {
        "rollNumber": roll_number,
        "program": "BS_AEROSPACE",
        "currentLevel": "BSC",
        "degreeType": "DUAL_DEGREE",
        "cgpa": "8.42",
        "activeBacklogs": 1,
        "gender": "Prefer not to say",
        "personalEmail": "student.personal@example.com",
        "mobileNumber": "+91 9876543212",
        "state": "Tamil Nadu",
        "category": "GENERAL",
        "isWorkingProfessional": False,
        "applyingTrack": "FULL_TIME",
        "targetDomain": "SOFTWARE_DEVELOPMENT",
    }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": password,
                "full_name": "Aerospace Student",
                "role": "STUDENT",
                "student_profile": profile,
            },
        )
        assert registration.status_code == 201, registration.text

        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "full_name": "Placement Admin",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        approval = await client.post(
            f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert approval.status_code == 200, approval.text

        student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={"email": email, "password": password, "role": "STUDENT"},
        )
        assert student_login.status_code == 200, student_login.text
        student_headers = {"Authorization": f"Bearer {student_login.json()['access_token']}"}
        workspace = await client.get("/api/v1/students/me", headers=student_headers)

    assert workspace.status_code == 200, workspace.text
    data = workspace.json()
    assert data["roll_number"] == roll_number
    assert data["program"] == "BS_AEROSPACE"
    assert data["current_level"] == "BSC"
    assert data["degree_type"] == "DUAL_DEGREE"
    assert data["cgpa"] == "8.42"
    assert data["active_backlogs"] == 1
    assert data["profile"]["personal_email"] == "student.personal@example.com"


@pytest.mark.asyncio
async def test_coordinator_sees_students_and_approved_examiners_only():
    suffix = uuid.uuid4().hex[:10]
    password = "StrongPass_123!"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Authenticate the seeded Admin.
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "full_name": "Placement Admin",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        # Create approved accounts for the Coordinator, Student and Recruiter.
        async def create_approved_user(email, name, role):
            response = await client.post(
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
            assert response.status_code == 201, response.text
            return response.json()["user_id"]

        coordinator_email = f"coordinator.{suffix}@iitm.example"
        student_roll = f"26F{suffix[:7].upper()}"
        student_email = f"{student_roll.lower()}@ds.study.iitm.ac.in"
        recruiter_email = f"recruiter.{suffix}@company.example"

        await create_approved_user(coordinator_email, "Test Coordinator", "PLACEMENT_COORDINATOR")
        await create_approved_user(recruiter_email, "Test Recruiter", "RECRUITER")

        student_profile = {
            "rollNumber": student_roll,
            "program": "BS_DATA_SCIENCE",
            "currentLevel": "BS",
            "degreeType": "STANDALONE",
            "cgpa": "8.50",
            "activeBacklogs": 0,
            "gender": "Prefer not to say",
            "personalEmail": f"personal.{suffix}@example.com",
            "mobileNumber": "+91 9876543212",
            "state": "Maharashtra",
            "category": "GENERAL",
            "isWorkingProfessional": False,
            "applyingTrack": "FULL_TIME",
            "targetDomain": "DATA_SCIENCE",
        }

        student_registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": student_email,
                "password": password,
                "full_name": "Test Student",
                "role": "STUDENT",
                "student_profile": student_profile,
            },
        )
        assert student_registration.status_code == 201, student_registration.text

        # Approve the Student's registration.
        student_approval = await client.post(
            f"/api/v1/admin/registrations/{student_registration.json()['user_id']}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert student_approval.status_code == 200, student_approval.text

        # Register two Examiners with complete onboarding profiles.
        async def register_examiner(email, name):
            profile = {
                "mobileNumber": "+91 9876543211",
                "category": "INDUSTRY_MENTOR",
                "organization": "Example Robotics",
                "designation": "Senior Engineer",
                "yearsExperience": 8,
                "linkedinUrl": "https://www.linkedin.com/in/example-engineer",
                "portfolioOrScholarUrl": "https://example.test/portfolio",
                "evaluationDomain": "BOTH",
                "specializations": "Machine learning, distributed systems",
                "weeklyVivaCapacity": 5,
                "preferredTimeWindow": "Weekday evenings",
                "cvDriveUrl": "https://drive.google.com/file/d/example",
                "coiAccepted": True,
            }
            response = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "full_name": name,
                    "role": "EXAMINER",
                    "password": password,
                    "examiner_profile": profile,
                },
            )
            assert response.status_code == 201, response.text
            return response.json()["user_id"]

        pending_email = f"pending.examiner.{suffix}@study.iitm.ac.in"
        approved_email = f"approved.examiner.{suffix}@study.iitm.ac.in"

        pending_id = await register_examiner(pending_email, "Pending Examiner")
        approved_id = await register_examiner(approved_email, "Approved Examiner")

        # Admin approves only the second Examiner.
        approval = await client.post(
            f"/api/v1/admin/registrations/{approved_id}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert approval.status_code == 200, approval.text

        # Authenticate as Placement Coordinator.
        coordinator_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": coordinator_email,
                "password": password,
                "full_name": "Test Coordinator",
                "role": "PLACEMENT_COORDINATOR",
            },
        )
        assert coordinator_login.status_code == 200, coordinator_login.text
        coordinator_headers = {"Authorization": f"Bearer {coordinator_login.json()['access_token']}"}

        # Coordinator can see Students and approved Examiner profiles only.
        coordinator_list = await client.get(
            "/api/v1/admin/registrations",
            headers=coordinator_headers,
        )
        assert coordinator_list.status_code == 200, coordinator_list.text

        rows = {row["email"]: row for row in coordinator_list.json()}

        assert student_email in rows
        assert approved_email in rows
        assert pending_email not in rows
        assert recruiter_email not in rows

        assert rows[approved_email]["examiner_profile"]["organization"] == ("Example Robotics")
        assert rows[approved_email]["examiner_profile"]["yearsExperience"] == 8.0

        # Coordinator must not be able to approve a registration.
        coordinator_decision = await client.post(
            f"/api/v1/admin/registrations/{pending_id}/decision",
            headers=coordinator_headers,
            json={"decision": "APPROVED"},
        )
        assert coordinator_decision.status_code == 403

        # Admin retains access to pending registrations and approval authority.
        admin_list = await client.get(
            "/api/v1/admin/registrations",
            headers=admin_headers,
        )
        assert admin_list.status_code == 200, admin_list.text
        admin_rows = {row["email"]: row for row in admin_list.json()}
        assert admin_rows[pending_email]["approval_status"] == "PENDING"
        assert admin_rows[student_email]["student_roll"] == student_roll

        admin_decision = await client.post(
            f"/api/v1/admin/registrations/{pending_id}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert admin_decision.status_code == 200, admin_decision.text


@pytest.mark.asyncio
async def test_admin_cannot_approve_incomplete_student_accounts():
    suffix = uuid.uuid4().hex[:10]
    email = f"incomplete.student.{suffix}@ds.study.iitm.ac.in"
    password = "StudentPass_123!"

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "full_name": "Placement Admin",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        # 1. Admin cannot directly create an approved student.
        direct_approval = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": email,
                "full_name": "Incomplete Student",
                "role": "STUDENT",
                "approval_status": "APPROVED",
                "password": password,
            },
        )
        assert direct_approval.status_code == 422, direct_approval.text

        # Create the same student as PENDING.
        pending_creation = await client.post(
            "/api/v1/admin/users",
            headers=admin_headers,
            json={
                "email": email,
                "full_name": "Incomplete Student",
                "role": "STUDENT",
                "approval_status": "PENDING",
                "password": password,
            },
        )
        assert pending_creation.status_code == 201, pending_creation.text
        user_id = pending_creation.json()["user_id"]

        # 2. Admin cannot approve through the registration decision endpoint.
        decision = await client.post(
            f"/api/v1/admin/registrations/{user_id}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert decision.status_code == 422, decision.text

        # 3. Admin cannot approve through the user update endpoint.
        update = await client.patch(
            f"/api/v1/admin/users/{user_id}",
            headers=admin_headers,
            json={"approval_status": "APPROVED"},
        )
        assert update.status_code == 422, update.text

        # Verify that the account remains pending and inactive.
        registrations = await client.get(
            "/api/v1/admin/registrations",
            headers=admin_headers,
        )
        assert registrations.status_code == 200, registrations.text

        row = next(item for item in registrations.json() if item["user_id"] == user_id)
        assert row["approval_status"] == "PENDING"
        assert row["is_active"] is False
