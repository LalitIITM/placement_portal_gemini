import uuid
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.training.built_in_questions import BUILT_IN_QUESTIONS
from app.modules.training.models import (
    Course,
    CourseModule,
    QuizDomain,
    QuizQuestionBank,
    QuizTrack,
)

PORTAL_QUESTION_NAMESPACE = uuid.UUID("5b0d6c1e-52a4-4a55-9c0e-2a0c5f3f7d11")


def portal_question_id(portal_id: str) -> uuid.UUID:
    """The row id for a question in the portal's bank, whose own ids are plain text."""
    return uuid.uuid5(PORTAL_QUESTION_NAMESPACE, portal_id)


async def mirror_question_bank(session: AsyncSession, bank: list[dict[str, Any]]) -> None:
    """Makes the quiz draw from the bank coordinators edit in the portal.

    Questions that left the bank are switched off, not deleted, so quizzes in progress can still be
    marked. Questions added through the API have a created_by and are left alone.
    """
    rows = {
        portal_question_id(str(q["id"])): {
            "domain": QuizDomain(q["domain"]),
            "track": QuizTrack(q["track"]),
            "prompt": q["prompt"],
            "options_json": q["options"],
            "correct_index": q["correctIndex"],
        }
        for q in bank
        if 0 <= q["correctIndex"] <= 3
    }
    if not rows:
        return
    insert = pg_insert(QuizQuestionBank).values(
        [{"id": row_id, "difficulty": "MEDIUM", "is_active": True, **row} for row_id, row in rows.items()]
    )
    updated = ("domain", "track", "prompt", "options_json", "correct_index", "is_active")
    await session.execute(
        insert.on_conflict_do_update(
            index_elements=[QuizQuestionBank.id],
            set_={column: insert.excluded[column] for column in updated},
        )
    )
    await session.execute(
        update(QuizQuestionBank)
        .where(QuizQuestionBank.created_by.is_(None), QuizQuestionBank.id.not_in(rows))
        .values(is_active=False)
        .execution_options(synchronize_session=False)
    )

SEED_COURSES = [
    {
        "code": "DS-INT-101",
        "title": "Data Science — Internship Readiness Track",
        "category": "Data Science • Internship",
        "domain": QuizDomain.DATA_SCIENCE,
        "track": QuizTrack.INTERNSHIP,
        "skill_tag": "Data Science Internship Ready",
        "description": "Core statistics, SQL analytics, leakage-free ML pipelines, and randomized 15-question assessment.",
        "modules": [
            (1, "SQL Analytics & Window Functions", 25, "Master cohort analysis, ranking, and query optimization."),
            (2, "Leakage-Free Feature Engineering & CV", 30, "Build reproducible scikit-learn pipelines."),
            (3, "Experimental Design & Metrics Selection", 20, "Precision-recall tradeoffs and A/B hypothesis testing."),
        ],
    },
    {
        "code": "DS-SDE-201",
        "title": "Data Science — Software Development & ML Engineering",
        "category": "Data Science • Software Development",
        "domain": QuizDomain.DATA_SCIENCE,
        "track": QuizTrack.SOFTWARE_DEVELOPMENT,
        "skill_tag": "Production ML & Data Engineering",
        "description": "Production model serving, drift monitoring, calibration, and randomized 15-question assessment.",
        "modules": [
            (1, "Model Calibration & Threshold Optimization", 25, "Align classifier probabilities with business SLAs."),
            (2, "Covariate Drift & Production Telemetry", 30, "Monitor PSI, KS tests, and latency budgets."),
            (3, "Feature Stores & Batch/Online Parity", 20, "Eliminate training-serving skew."),
        ],
    },
    {
        "code": "SD-INT-102",
        "title": "Software Development — Internship Readiness Track",
        "category": "Software Development • Internship",
        "domain": QuizDomain.SOFTWARE_DEVELOPMENT,
        "track": QuizTrack.INTERNSHIP,
        "skill_tag": "Software Dev Internship Ready",
        "description": "Data structures, REST APIs, relational indexing, and randomized 15-question assessment.",
        "modules": [
            (1, "Core Data Structures & Complexity Analysis", 25, "Hash maps, heaps, trees, and graph traversals."),
            (2, "RESTful API Design & HTTP Semantics", 25, "Status codes, validation, and pagination."),
            (3, "Relational Schema Design & Indexing", 25, "B-Tree vs GIN indexes and query plans."),
        ],
    },
    {
        "code": "SD-SDE-202",
        "title": "Software Development — Full-Time SDE Track",
        "category": "Software Development • Software Development",
        "domain": QuizDomain.SOFTWARE_DEVELOPMENT,
        "track": QuizTrack.SOFTWARE_DEVELOPMENT,
        "skill_tag": "Full-Stack & Distributed SDE",
        "description": "High-concurrency FastAPI, distributed resilience, RBAC governance, and 15-question assessment.",
        "modules": [
            (1, "Async FastAPI & Connection Pooling", 25, "Prevent event-loop blocking at 50k concurrent users."),
            (2, "Idempotency, Circuit Breakers & Rate Limiting", 30, "Build fault-tolerant backend services."),
            (3, "Zero-Trust RBAC & Tamper-Proof Audit Logs", 20, "Enforce enterprise governance rules."),
        ],
    },
]

# Courses are only created here, so these are all the badges a student can earn.
QUIZ_BADGE_NAMES = frozenset(item["skill_tag"] for item in SEED_COURSES)


async def ensure_training_seed(session: AsyncSession) -> None:
    first_id = portal_question_id(BUILT_IN_QUESTIONS[0]["id"])
    if await session.get(QuizQuestionBank, first_id) is None:
        await mirror_question_bank(session, BUILT_IN_QUESTIONS)

    existing_c = (await session.execute(select(Course.id).limit(1))).scalar_one_or_none()
    if existing_c is None:
        for item in SEED_COURSES:
            course = Course(
                code=item["code"],
                title=item["title"],
                category=item["category"],
                domain=item["domain"],
                track=item["track"],
                skill_tag=item["skill_tag"],
                description=item["description"],
                pass_threshold_pct=75,
                time_limit_seconds=1800,
                questions_per_quiz=15,
                questions_json=[],
            )
            session.add(course)
            await session.flush()

            for seq, mod_title, duration, summary in item["modules"]:
                session.add(
                    CourseModule(
                        course_id=course.id,
                        sequence_order=seq,
                        title=mod_title,
                        duration_minutes=duration,
                        summary=summary,
                    )
                )
        await session.flush()
