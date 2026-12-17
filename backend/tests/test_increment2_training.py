import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.iam.models import User
from app.modules.iam.seed import ensure_base_seed
from app.modules.portal_state.models import OneOnOneSlotRecordModel, PortalExaminerEvaluationRecord
from app.modules.student.models import Student
from app.modules.training.models import QuizQuestionBank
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
        await session.commit()
    yield


@pytest.mark.asyncio
async def test_full_student_registration_marksheet_and_social_handles():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "22f3001234@ds.study.iitm.ac.in",
                "password": "123456",
                "full_name": "Aarav Sharma",
                "role": "STUDENT",
            },
        )
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        valid_reg = await client.put(
            "/api/v1/students/me/registration",
            json={
                "full_name": "Aarav Sharma",
                "password": "123456",
                "cgpa": "9.14",
                "gender": "MALE",
                "mobile_number": "+919876543210",
                "personal_email": "aarav.personal@gmail.com",
                "state": "Maharashtra",
                "category": "OBC_NCL",
                "degree_type": "DUAL_DEGREE",
                "is_working_professional": True,
                "years_of_experience": "2.5",
                "work_domain": "DATA_SCIENCE",
                "present_company": "Fractal Analytics",
                "work_location": "Bengaluru",
                "current_ctc_lpa": "14.50",
            },
            headers=headers,
        )
        assert valid_reg.status_code == 200
        assert valid_reg.json()["profile"]["category"] == "OBC_NCL"


@pytest.mark.asyncio
async def test_question_bank_random_15_draw_and_auto_evaluation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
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

        # Admin adds a custom question to DATA_SCIENCE / INTERNSHIP bank
        admin_switch = await client.post(
            "/api/v1/auth/switch-role",
            json={"target_role": "ADMIN"},
            headers=stu_headers,
        )
        admin_headers = {"Authorization": f"Bearer {admin_switch.json()['access_token']}"}

        add_q = await client.post(
            "/api/v1/training/question-bank",
            json={
                "domain": "DATA_SCIENCE",
                "track": "INTERNSHIP",
                "prompt": "What does AUC-ROC measure for a binary classifier?",
                "options": [
                    "Probability a random positive ranks higher than a random negative",
                    "Mean squared residual",
                    "Training epoch count",
                    "Feature sparsity",
                ],
                "correct_index": 0,
                "difficulty": "MEDIUM",
            },
            headers=admin_headers,
        )
        assert add_q.status_code == 201

        # Fetch student courses (4 tracks: DS/SD x Internship/Software Development)
        courses = (await client.get("/api/v1/training/courses", headers=stu_headers)).json()
        assert len(courses) == 4
        ds_intern = next(c for c in courses if c["code"] == "DS-INT-101")
        assert ds_intern["questions_per_quiz"] == 15
        assert ds_intern["question_pool_size"] == 21

        # Start randomized 15-question session
        start_res = await client.post(
            f"/api/v1/training/courses/{ds_intern['id']}/sessions/start",
            headers=stu_headers,
        )
        assert start_res.status_code == 200
        session_data = start_res.json()
        assert len(session_data["questions"]) == 15
        attempt_id = session_data["attempt_id"]

        # Look up ground-truth answers in DB for the 15 randomly drawn questions
        drawn_ids = [uuid.UUID(q["id"]) for q in session_data["questions"]]
        async with AsyncSessionLocal() as db:
            q_rows = (
                (await db.execute(select(QuizQuestionBank).where(QuizQuestionBank.id.in_(drawn_ids))))
                .scalars()
                .all()
            )
            answer_key = {str(q.id): q.correct_index for q in q_rows}

        submit_res = await client.post(
            f"/api/v1/training/quiz-sessions/{attempt_id}/submit",
            json={
                "answers": answer_key,
                "termination_reason": "NORMAL",
                "elapsed_seconds": 420,
            },
            headers=stu_headers,
        )
        assert submit_res.status_code == 200
        res_body = submit_res.json()
        assert res_body["total_questions"] == 15
        assert res_body["correct_count"] == 15
        assert res_body["score_pct"] == 100
        assert res_body["passed"] is True
        assert res_body["badge"]["verification_code"].startswith("BADGE-IITM-DSINT101-")


@pytest.mark.asyncio
async def test_examiner_final_interview_evaluation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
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
        await client.get("/api/v1/students/me", headers=stu_headers)

        admin_switch = await client.post(
            "/api/v1/auth/switch-role",
            json={"target_role": "ADMIN"},
            headers=stu_headers,
        )
        examiner_headers = {"Authorization": f"Bearer {admin_switch.json()['access_token']}"}

        eval_res = await client.post(
            "/api/v1/training/examiner/evaluations",
            json={
                "student_roll_number": "22F3001234",
                "skillsets_observed": ["Python", "SQL", "FastAPI"],
                "programming_rating": 4,
                "data_science_rating": 5,
                "communication_rating": 4,
                "is_placement_ready": True,
                "performing_exceptionally_good": True,
            },
            headers=examiner_headers,
        )
        assert eval_res.status_code == 201
        assert eval_res.json()["performing_exceptionally_good"] is True


@pytest.mark.asyncio
async def test_examiner_can_evaluate_only_approved_assigned_student():
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Create the student record.
        student_email = "22f3001234@ds.study.iitm.ac.in"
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

        student_workspace = await client.get(
            "/api/v1/students/me",
            headers=student_headers,
        )
        assert student_workspace.status_code == 200

        # Authenticate as ADMIN for examiner registration and approval.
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

        # Create and approve a second student for the ownership test.
        other_student_email = "22f3001235@ds.study.iitm.ac.in"
        other_student_registration = await client.post(
            "/api/v1/auth/register",
            json={
                "email": other_student_email,
                "full_name": "Other Test Student",
                "role": "STUDENT",
                "password": "StudentPass_123!",
                "organization_or_dept": "IIT Madras",
                "student_profile": {
                    "rollNumber": "22F3001235",
                    "program": "BS_DATA_SCIENCE",
                    "currentLevel": "BSC",
                    "degreeType": "STANDALONE",
                    "cgpa": "8.00",
                    "activeBacklogs": 0,
                    "gender": "Prefer not to say",
                    "personalEmail": "other.student.personal@example.com",
                    "mobileNumber": "9876543210",
                    "state": "Tamil Nadu",
                    "category": "GENERAL",
                    "isWorkingProfessional": False,
                    "applyingTrack": "FULL_TIME",
                    "targetDomain": "DATA_SCIENCE",
                },
            },
        )
        assert other_student_registration.status_code == 201

        other_student_approval = await client.post(
            f"/api/v1/admin/registrations/{other_student_registration.json()['user_id']}/decision",
            headers=admin_headers,
            json={"decision": "APPROVED"},
        )
        assert other_student_approval.status_code == 200

        other_student_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": other_student_email,
                "password": "StudentPass_123!",
                "role": "STUDENT",
            },
        )
        assert other_student_login.status_code == 200

        other_student_headers = {"Authorization": f"Bearer {other_student_login.json()['access_token']}"}

        other_student_workspace = await client.get(
            "/api/v1/students/me",
            headers=other_student_headers,
        )
        assert other_student_workspace.status_code == 200

        other_student_headers = {"Authorization": f"Bearer {other_student_login.json()['access_token']}"}

        other_student_workspace = await client.get(
            "/api/v1/students/me",
            headers=other_student_headers,
        )
        assert other_student_workspace.status_code == 200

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
            assert registration.status_code == 201

            approval = await client.post(
                f"/api/v1/admin/registrations/{registration.json()['user_id']}/decision",
                headers=admin_headers,
                json={"decision": "APPROVED"},
            )
            assert approval.status_code == 200

            login = await client.post(
                "/api/v1/auth/sso-login",
                json={
                    "email": email,
                    "password": "ExaminerPass_123!",
                    "role": "EXAMINER",
                },
            )
            assert login.status_code == 200
            return {"Authorization": f"Bearer {login.json()['access_token']}"}

        examiner_a_email = "examiner.assignment.a@test.iitm.ac.in"
        examiner_b_email = "examiner.assignment.b@test.iitm.ac.in"

        examiner_a_headers = await register_examiner(examiner_a_email, "Examiner Assignment A")
        examiner_b_headers = await register_examiner(examiner_b_email, "Examiner Assignment B")

        # Confirm the student account and create an approved session for A.
        async with AsyncSessionLocal() as db:
            student = (
                await db.execute(select(Student).where(Student.roll_number == "22F3001234"))
            ).scalar_one()
            student_user = await db.get(User, student.user_id)
            assert student_user is not None
            assert student_user.email.lower() == student_email.lower()

            db.add(
                OneOnOneSlotRecordModel(
                    id="TRAINING-EVAL-ASSIGNED-001",
                    student_email=student_email,
                    student_name="Aarav Sharma",
                    date="2026-12-15",
                    slot_time="10:00 AM",
                    instructor="Examiner Assignment A",
                    instructor_email=examiner_a_email,
                    status="SCHEDULED",
                )
            )

            db.add(
                OneOnOneSlotRecordModel(
                    id="TRAINING-EVAL-PENDING-002",
                    student_email=student_email,
                    student_name="Aarav Sharma",
                    date="2026-12-16",
                    slot_time="11:00 AM",
                    instructor="Examiner Assignment A",
                    instructor_email=examiner_a_email,
                    status="REQUESTED",
                )
            )

            db.add(
                OneOnOneSlotRecordModel(
                    id="TRAINING-EVAL-WRONG-STUDENT-003",
                    student_email=other_student_email,
                    student_name="Other Test Student",
                    date="2026-12-17",
                    slot_time="12:00 PM",
                    instructor="Examiner Assignment A",
                    instructor_email=examiner_a_email,
                    status="SCHEDULED",
                )
            )
            await db.commit()

        evaluation_payload = {
            "student_roll_number": "22F3001234",
            "slot_id": "TRAINING-EVAL-ASSIGNED-001",
            "skillsets_observed": ["Python", "SQL"],
            "programming_rating": 4,
            "data_science_rating": 4,
            "communication_rating": 4,
            "is_placement_ready": True,
        }

        # An examiner must provide an approved session slot.
        missing_slot_payload = {key: value for key, value in evaluation_payload.items() if key != "slot_id"}
        denied_missing_slot = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=missing_slot_payload,
            headers=examiner_a_headers,
        )
        assert denied_missing_slot.status_code == 422

        # A non-existent slot must be rejected.
        nonexistent_slot_payload = {
            **evaluation_payload,
            "slot_id": "NONEXISTENT-SLOT-999",
        }
        denied_nonexistent_slot = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=nonexistent_slot_payload,
            headers=examiner_a_headers,
        )
        assert denied_nonexistent_slot.status_code == 404

        # A different examiner cannot evaluate a slot assigned to A.
        denied_other_examiner = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=evaluation_payload,
            headers=examiner_b_headers,
        )
        assert denied_other_examiner.status_code == 403

        # Examiner A cannot evaluate Student B's slot using Student A's roll.
        wrong_student_payload = {
            **evaluation_payload,
            "slot_id": "TRAINING-EVAL-WRONG-STUDENT-003",
        }
        denied_wrong_student = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=wrong_student_payload,
            headers=examiner_a_headers,
        )
        assert denied_wrong_student.status_code == 403

        # Assigned examiner A is allowed.
        allowed = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=evaluation_payload,
            headers=examiner_a_headers,
        )
        assert allowed.status_code == 201, allowed.text

        # A student cannot submit an examiner evaluation.
        denied_student_evaluation = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=evaluation_payload,
            headers=student_headers,
        )
        assert denied_student_evaluation.status_code == 403

        # The same slot cannot be evaluated twice.
        duplicate = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=evaluation_payload,
            headers=examiner_a_headers,
        )
        assert duplicate.status_code == 409

        # A pending REQUESTED slot cannot be evaluated.
        pending_payload = {
            **evaluation_payload,
            "slot_id": "TRAINING-EVAL-PENDING-002",
        }
        denied_pending = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=pending_payload,
            headers=examiner_a_headers,
        )
        assert denied_pending.status_code == 409

        # A pending REQUESTED slot is not an approved assignment.
        pending_payload = {
            **evaluation_payload,
            "slot_id": "TRAINING-EVAL-PENDING-002",
        }
        denied_pending = await client.post(
            "/api/v1/training/examiner/evaluations",
            json=pending_payload,
            headers=examiner_a_headers,
        )
        assert denied_pending.status_code == 409

        # Verify successful evaluation persisted against the correct slot.
        async with AsyncSessionLocal() as db:
            completed_slot = await db.get(
                OneOnOneSlotRecordModel,
                "TRAINING-EVAL-ASSIGNED-001",
            )
            assert completed_slot is not None
            assert completed_slot.status == "COMPLETED"
            assert completed_slot.completed_at is not None

            saved_evaluations = (
                (
                    await db.execute(
                        select(PortalExaminerEvaluationRecord).where(
                            PortalExaminerEvaluationRecord.slot_id == "TRAINING-EVAL-ASSIGNED-001"
                        )
                    )
                )
                .scalars()
                .all()
            )

            assert len(saved_evaluations) == 1
            assert saved_evaluations[0].examiner_email == examiner_a_email
            assert saved_evaluations[0].student_roll == "22F3001234"

            assert saved_evaluations[0].programming_rating == 4
            assert saved_evaluations[0].data_science_rating == 4
            assert saved_evaluations[0].communication_rating == 4
            assert saved_evaluations[0].is_placement_ready is True


@pytest.mark.asyncio
async def test_question_bank_rejects_blank_prompt_options_and_difficulty():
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
        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        admin_switch = await client.post(
            "/api/v1/auth/switch-role",
            json={"target_role": "ADMIN"},
            headers=student_headers,
        )
        admin_headers = {"Authorization": f"Bearer {admin_switch.json()['access_token']}"}

        valid_payload = {
            "domain": "DATA_SCIENCE",
            "track": "INTERNSHIP",
            "prompt": "What does AUC-ROC measure?",
            "options": [
                "Classifier ranking performance",
                "Mean squared error",
                "Training duration",
                "Feature count",
            ],
            "correct_index": 0,
            "difficulty": "MEDIUM",
        }

        invalid_payloads = []

        blank_prompt = valid_payload.copy()
        blank_prompt["prompt"] = "     "
        invalid_payloads.append(blank_prompt)

        blank_option = valid_payload.copy()
        blank_option["options"] = [
            "   ",
            "Mean squared error",
            "Training duration",
            "Feature count",
        ]
        invalid_payloads.append(blank_option)

        blank_difficulty = valid_payload.copy()
        blank_difficulty["difficulty"] = "   "
        invalid_payloads.append(blank_difficulty)

        for payload in invalid_payloads:
            response = await client.post(
                "/api/v1/training/question-bank",
                json=payload,
                headers=admin_headers,
            )
            assert response.status_code == 422, response.text


@pytest.mark.asyncio
async def test_question_bank_bulk_import_limit_and_success():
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
        student_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        admin_switch = await client.post(
            "/api/v1/auth/switch-role",
            json={"target_role": "ADMIN"},
            headers=student_headers,
        )
        admin_headers = {"Authorization": f"Bearer {admin_switch.json()['access_token']}"}

        question = {
            "domain": "DATA_SCIENCE",
            "track": "INTERNSHIP",
            "prompt": "What does a confusion matrix summarize?",
            "options": [
                "Classification predictions",
                "Training time",
                "Feature dimensions",
                "Model parameters",
            ],
            "correct_index": 0,
            "difficulty": "MEDIUM",
        }

        valid_response = await client.post(
            "/api/v1/training/question-bank/bulk",
            json=[question, question.copy()],
            headers=admin_headers,
        )
        assert valid_response.status_code == 201, valid_response.text
        assert valid_response.json() == {"inserted": 2}

        oversized_response = await client.post(
            "/api/v1/training/question-bank/bulk",
            json=[question] * 501,
            headers=admin_headers,
        )
        assert oversized_response.status_code == 422, oversized_response.text
