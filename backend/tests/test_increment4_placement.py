from datetime import datetime, timedelta, timezone
import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.modules.iam.seed import ensure_base_seed
from app.modules.recruitment.models import ApplicationStatus, JobApplication
from app.modules.student.models import Student
from app.modules.recruitment.seed import ensure_recruitment_seed
from app.modules.training.seed import ensure_training_seed
from app.shared.database import AsyncSessionLocal, Base, engine


@pytest.fixture(autouse=True)
async def setup_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as session:
        await ensure_base_seed(session)
        await ensure_training_seed(session)
        await ensure_recruitment_seed(session)
        await session.commit()
    yield


@pytest.mark.asyncio
async def test_interview_scheduling_conflict_and_offer_acceptance_lifecycle():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Student logs in and applies to Flipkart Internship (eligible by default)
        stu_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "full_name": "Aarav Sharma",
                "password": "123456",
                "role": "STUDENT",
            },
        )
        stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}

        jobs = (await client.get("/api/v1/recruitment/jobs", headers=stu_headers)).json()
        flipkart_intern = next(j for j in jobs if j["job_code"] == "DRV-2026-FLIPKART-INT")

        apply_res = await client.post(
            f"/api/v1/recruitment/jobs/{flipkart_intern['id']}/apply",
            json={"cover_note": "ML & SQL Analytics track"},
            headers=stu_headers,
        )
        assert apply_res.status_code == 201
        application_id = apply_res.json()["id"]

        # 2. Recruiter logs in and schedules Round 1 Technical Interview
        reg_res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "talent@flipkart.com",
                "full_name": "Flipkart Campus Hiring",
                "role": "RECRUITER",
                "password": "123456",
                "organization_or_dept": "Flipkart Campus Hiring",
            },
        )
        assert reg_res.status_code == 201
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "full_name": "Placement Admin",
                "role": "ADMIN",
                "password": "123456",
            },
        )
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        approve_res = await client.post(
            f"/api/v1/admin/registrations/{reg_res.json()['user_id']}/decision",
            json={"decision": "APPROVED"},
            headers=admin_headers,
        )
        assert approve_res.status_code == 200

        rec_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "talent@flipkart.com",
                "full_name": "Flipkart Campus Hiring",
                "role": "RECRUITER",
                "password": "123456",
            },
        )
        rec_headers = {"Authorization": f"Bearer {rec_login.json()['access_token']}"}

        # Register and approve a second recruiter
        reg2_res = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "talent2@zoho.com",
                "full_name": "Zoho Campus Hiring",
                "role": "RECRUITER",
                "password": "123456",
                "organization_or_dept": "Zoho",
            },
        )
        assert reg2_res.status_code == 201, reg2_res.text

        approve2_res = await client.post(
            f"/api/v1/admin/registrations/{reg2_res.json()['user_id']}/decision",
            json={"decision": "APPROVED"},
            headers=admin_headers,
        )
        assert approve2_res.status_code == 200, approve2_res.text

        rec2_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "talent2@zoho.com",
                "full_name": "Zoho Campus Hiring",
                "password": "123456",
                "role": "RECRUITER",
            },
        )
        assert rec2_login.status_code == 200, rec2_login.text

        rec2_headers = {"Authorization": f"Bearer {rec2_login.json()['access_token']}"}

        # Create a job owned by this recruiter
        new_job = await client.post(
            "/api/v1/recruitment/jobs",
            json={
                "job_code": "DRV-2026-FLIPKART-OWNED",
                "company_name": "Flipkart",
                "title": "Data Science Intern",
                "role_type": "INTERNSHIP",
                "domain": "DATA_SCIENCE",
                "location": "Bengaluru",
                "compensation_label": "₹60,000 / month",
                "description": "Data science internship.",
                "min_cgpa": "7.50",
                "max_active_backlogs": 0,
                "allowed_levels": ["DIPLOMA", "BSC", "BS"],
                "require_placement_readiness": False,
                "required_skill_tags": [],
            },
            headers=rec_headers,
        )

        assert new_job.status_code == 201, new_job.text

        # Student applies to this recruiter-owned job
        owned_apply = await client.post(
            f"/api/v1/recruitment/jobs/{new_job.json()['id']}/apply",
            json={"cover_note": "Interested in data science"},
            headers=stu_headers,
        )
        assert owned_apply.status_code == 201, owned_apply.text

        application_id = owned_apply.json()["id"]

        slot_time = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0)
        iv_res = await client.post(
            "/api/v1/placement/interviews",
            json={
                "application_id": application_id,
                "round_number": 1,
                "round_type": "TECHNICAL_1",
                "mode": "ONLINE_MEET",
                "scheduled_at": slot_time.isoformat(),
                "duration_minutes": 45,
                "meeting_link_or_venue": "https://meet.google.com/iitm-flipkart-r1",
                "panelist_name": "Rohan Kulkarni (Staff DS)",
            },
            headers=rec_headers,
        )
        assert iv_res.status_code == 201
        interview_id = iv_res.json()["id"]

        recruiter_cannot_skip_offer_issuance = await client.patch(
            f"/api/v1/recruitment/applications/{application_id}/status",
            json={"status": "OFFERED"},
            headers=rec_headers,
        )
        assert recruiter_cannot_skip_offer_issuance.status_code == 409
        recruiter_cannot_accept_offer = await client.patch(
            f"/api/v1/recruitment/applications/{application_id}/status",
            json={"status": "OFFER_ACCEPTED"},
            headers=rec_headers,
        )
        assert recruiter_cannot_accept_offer.status_code == 403

        valid_interview_transition = await client.patch(
            f"/api/v1/recruitment/applications/{application_id}/status",
            json={"status": "INTERVIEW_SCHEDULED"},
            headers=rec_headers,
        )
        assert valid_interview_transition.status_code == 200
        assert valid_interview_transition.json()["status"] == "INTERVIEW_SCHEDULED"

        # Second recruiter cannot schedule an interview for the first
        # recruiter's application
        rec2_schedule = await client.post(
            "/api/v1/placement/interviews",
            json={
                "application_id": application_id,
                "round_number": 2,
                "round_type": "MANAGERIAL",
                "mode": "ONLINE_MEET",
                "scheduled_at": (slot_time + timedelta(days=1)).isoformat(),
                "duration_minutes": 45,
                "meeting_link_or_venue": "https://meet.google.com/unauthorized",
                "panelist_name": "Unauthorized Panelist",
            },
            headers=rec2_headers,
        )
        assert rec2_schedule.status_code == 403, rec2_schedule.text

        # Second recruiter cannot see the first recruiter's interview
        rec2_interviews = await client.get(
            "/api/v1/placement/interviews",
            headers=rec2_headers,
        )
        assert rec2_interviews.status_code == 200
        assert interview_id not in [item["id"] for item in rec2_interviews.json()]

        # Second recruiter cannot modify the first recruiter's interview
        rec2_update = await client.patch(
            f"/api/v1/placement/interviews/{interview_id}",
            json={"status": "CONFIRMED"},
            headers=rec2_headers,
        )
        assert rec2_update.status_code == 403, rec2_update.text

        # Second recruiter cannot issue an offer for the first recruiter's application
        rec2_offer = await client.post(
            "/api/v1/placement/offers",
            json={
                "application_id": application_id,
                "ctc_lpa": "7.20",
                "joining_date": "2027-01-11",
                "offer_expires_at": "2026-12-05",
            },
            headers=rec2_headers,
        )
        assert rec2_offer.status_code == 403, rec2_offer.text

        # 3. BRULE-31: Overlapping interview within 45 mins returns 409 Conflict
        conflict_res = await client.post(
            "/api/v1/placement/interviews",
            json={
                "application_id": application_id,
                "round_number": 2,
                "round_type": "MANAGERIAL",
                "mode": "ONLINE_MEET",
                "scheduled_at": (slot_time + timedelta(minutes=20)).isoformat(),
                "duration_minutes": 45,
                "meeting_link_or_venue": "https://meet.google.com/iitm-flipkart-r2",
                "panelist_name": "Priya Menon",
            },
            headers=rec_headers,
        )
        assert conflict_res.status_code == 409

        # 4. Student confirms interview attendance
        confirm_res = await client.patch(
            f"/api/v1/placement/interviews/{interview_id}",
            json={"status": "CONFIRMED"},
            headers=stu_headers,
        )
        assert confirm_res.status_code == 200
        assert confirm_res.json()["status"] == "CONFIRMED"

        pass_interview = await client.patch(
            f"/api/v1/placement/interviews/{interview_id}",
            json={"status": "PASSED"},
            headers=rec_headers,
        )
        assert pass_interview.status_code == 200
        assert pass_interview.json()["status"] == "PASSED"
        cannot_reopen_interview = await client.patch(
            f"/api/v1/placement/interviews/{interview_id}",
            json={"status": "SCHEDULED"},
            headers=rec_headers,
        )
        assert cannot_reopen_interview.status_code == 409

        # 5. Recruiter issues Offer Letter and Student accepts
        offer_res = await client.post(
            "/api/v1/placement/offers",
            json={
                "application_id": application_id,
                "ctc_lpa": "7.20",
                "joining_date": "2027-01-11",
                "offer_expires_at": "2026-12-05",
            },
            headers=rec_headers,
        )
        assert offer_res.status_code == 201

        offer_id = offer_res.json()["id"]

        # Owning recruiter can see the issued offer
        rec_offers = await client.get(
            "/api/v1/placement/offers",
            headers=rec_headers,
        )
        assert rec_offers.status_code == 200
        assert offer_id in [item["id"] for item in rec_offers.json()]

        # Second recruiter cannot see another recruiter's offer
        rec2_offers = await client.get(
            "/api/v1/placement/offers",
            headers=rec2_headers,
        )
        assert rec2_offers.status_code == 200
        assert offer_id not in [item["id"] for item in rec2_offers.json()]

        # Admin retains visibility of all offers
        admin_offers = await client.get(
            "/api/v1/placement/offers",
            headers=admin_headers,
        )
        assert admin_offers.status_code == 200
        assert offer_id in [item["id"] for item in admin_offers.json()]

        accept_res = await client.post(
            f"/api/v1/placement/offers/{offer_id}/respond",
            json={"decision": "ACCEPTED", "student_remarks": "Excited to join Flipkart!"},
            headers=stu_headers,
        )
        assert accept_res.status_code == 200
        assert accept_res.json()["status"] == "ACCEPTED"
        async with AsyncSessionLocal() as db:
            application = await db.get(JobApplication, uuid.UUID(application_id))
            assert application is not None
            assert application.status == ApplicationStatus.OFFER_ACCEPTED
            student = await db.get(Student, application.student_id)
            assert student is not None
            assert student.is_placed is True

        # 6. Analytics overview is restricted to ADMIN
        rec_analytics = await client.get(
            "/api/v1/placement/analytics/overview",
            headers=rec_headers,
        )
        assert rec_analytics.status_code == 403

        student_analytics = await client.get(
            "/api/v1/placement/analytics/overview",
            headers=stu_headers,
        )
        assert student_analytics.status_code == 403

        admin_analytics = await client.get(
            "/api/v1/placement/analytics/overview",
            headers=admin_headers,
        )
        assert admin_analytics.status_code == 200
        assert admin_analytics.json()["kpis"]["offers_accepted"] == 1
        assert len(admin_analytics.json()["audit_logs"]) >= 3
