"""Uploading the Level 1, 2 and 3 stages as a CSV."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.main import app
from app.modules.audit.models import AuditLog
from app.modules.training_config.seed import TEMPLATE
from app.modules.training_config.service import HEADERS, parse_training_csv
from app.shared.database import AsyncSessionLocal
from tests.test_viva_rules import ADMIN, COORDINATOR, login

CONFIG = "/api/v1/training/config"
STATE = "/api/v1/portal-state"
ROLL, ROLL2 = "26F1005001", "26F1005002"

NEW_LEVELS = [
    "L1-A,1,1,Speaking,Speak,MARKS,50,20,40",
    "L1-B,1,2,Group interview,Talk,AI_MOCK,0,0,40",
    "L2-A,2,1,Aptitude,Solve,MARKS,10,5,50",
    "L3-S1,3,1,Coding test,Code,MARKS,40,30,0",
    "L3-VIVA,3,2,Viva,Talk,ONE_ON_ONE,0,0,0",
]


def as_csv(*rows: str) -> bytes:
    return "\n".join([",".join(HEADERS), *rows]).encode()


def messages(*rows: str) -> str:
    result = parse_training_csv(as_csv(*rows))
    assert not result["valid"]
    return " ".join(error["message"] for error in result["errors"])


def test_the_template_is_valid():
    result = parse_training_csv(TEMPLATE.read_bytes())
    assert result["valid"], result["errors"]
    assert [row["stage_id"] for row in result["rows"]][-1] == "L3-S3"


@pytest.mark.parametrize(
    "index, row, expected",
    [
        (0, "L1-A,4,1,Speaking,Speak,MARKS,50,20,40", "level must be"),
        (0, "L2-X,1,1,Speaking,Speak,MARKS,50,20,40", "must start with L1-"),
        (0, "L1-A,1,1,Speaking,Speak,MARKS,50,51,40", "min_required cannot be more"),
        (0, "L1-A,1,1,Speaking,Speak,MARKS,0,0,40", "more than 0"),
        (0, "L1-A,1,1,Speaking,Speak,MARKS,5.5,2,40", "max_marks must be a whole number"),
        (0, "L1-A,1,1,,Speak,MARKS,50,20,40", "title must be"),
        (0, "L1-A,1,1,Speaking,Speak,ESSAY,50,20,40", "evaluation_type must be"),
        (0, "L1-A,1,1,Speaking,Speak,MARKS,50,20", "Expected 9 columns"),
        (0, "L1-B,1,1,Speaking,Speak,MARKS,50,20,40", "used twice"),
        (0, "L1-A,1,2,Speaking,Speak,MARKS,50,20,40", "already has a stage 2"),
        (0, "L1-A,1,1,Speaking,Speak,MARKS,50,20,60", "same on every Level 1 row"),
        (1, "L1-B,1,2,Group interview,Talk,AI_MOCK,10,5,40", "has no marks"),
        (2, "", "Level 2 needs at least one"),
        (4, "", "Exactly one ONE_ON_ONE"),
        (4, "L3-VIVA,3,1,Viva,Talk,ONE_ON_ONE,0,0,0", "already has a stage 1"),
        (3, "L3-S1,3,3,Coding test,Code,MARKS,40,30,0", "last stage of Level 3"),
    ],
)
def test_wrong_files_are_explained(index, row, expected):
    assert expected in messages(*NEW_LEVELS[:index], row, *NEW_LEVELS[index + 1 :])


def test_unreadable_files_are_explained():
    assert "columns in this order" in parse_training_csv(b"a,b\n1,2")["errors"][0]["message"]
    assert "UTF-8" in parse_training_csv(b"\xff\xfe\x00")["errors"][0]["message"]
    assert not parse_training_csv(b"")["valid"]
    assert not parse_training_csv(as_csv())["valid"]


@pytest.fixture
async def client(isolated_test_database):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
async def admin(client):
    return await login(client, *ADMIN)


async def upload(client, headers, action="publish", content=None, name="levels.csv"):
    content = as_csv(*NEW_LEVELS) if content is None else content
    return await client.post(f"{CONFIG}/{action}", headers=headers, files={"file": (name, content, "text/csv")})


async def save(client, headers, roll, *results):
    body = {
        "studentRoll": roll,
        "results": [
            {"stageId": stage, "attempt": 1, **({"outcome": r} if isinstance(r, str) else {"marks": r})}
            for stage, r in results
        ],
    }
    return await client.post(f"{STATE}/training-results", headers=headers, json=body)


async def register(client, admin, register_approved_student, roll):
    return await register_approved_student(
        client, admin, email=f"{roll.lower()}@ds.study.iitm.ac.in", full_name="Level Student", roll_number=roll
    )


@pytest.mark.asyncio
async def test_students_keep_a_started_level_and_move_to_the_new_ones(client, admin, register_approved_student):
    for roll in (ROLL, ROLL2):
        await register(client, admin, register_approved_student, roll)
    assert (await save(client, admin, ROLL, ("L1-S1", 18))).status_code == 200  # started Level 1

    preview = (await upload(client, admin, "preview")).json()
    assert preview["valid"] and preview["studentsStarted"] == {"1": 1, "2": 0, "3": 0}
    assert (await client.get(f"{CONFIG}/current", headers=admin)).json()["versionNumber"] == 1

    published = await upload(client, admin)
    assert published.status_code == 200, published.text
    assert published.json() == {"versionNumber": 2, "stageCount": 5}

    rest = [("L1-S2", 18), ("L1-S3", 18), ("L1-S4", 36), ("L1-S5", 18)]
    old = await save(client, admin, ROLL, *rest)
    assert old.status_code == 200, old.text
    stages = old.json()["trainingStages"]
    assert [s["id"] for s in stages] == [
        "L1-S1", "L1-S2", "L1-S3", "L1-S4", "L1-S5", "L2-A", "L3-S1", "L3-VIVA",
    ]  # fmt: skip
    assert stages[0]["obtainedMarks"] == 18 and stages[0]["levelPassPct"] == 80
    assert (await save(client, admin, ROLL, ("L2-A", 6))).status_code == 200

    # A student who had not started gets the new Level 1, with its own marks and total.
    assert (await save(client, admin, ROLL2, ("L1-S1", 18))).status_code == 404
    assert (await save(client, admin, ROLL2, ("L1-A", 51))).status_code == 422
    assert (await save(client, admin, ROLL2, ("L1-A", 20), ("L1-B", "No-Hire"))).status_code == 200
    blocked = await save(client, admin, ROLL2, ("L2-A", 6))
    assert blocked.status_code == 409 and "Level 1" in blocked.json()["detail"]


@pytest.mark.asyncio
async def test_a_wrong_file_changes_nothing(client, admin):
    before = (await client.get(f"{CONFIG}/current", headers=admin)).json()
    assert (await upload(client, admin, content=as_csv(*NEW_LEVELS[:3]))).status_code == 400
    assert (await upload(client, admin, name="levels.xlsx")).status_code == 400
    assert (await upload(client, admin, content=b"x" * (1024 * 1024 + 1))).status_code == 413
    assert (await client.get(f"{CONFIG}/current", headers=admin)).json() == before


@pytest.mark.asyncio
async def test_only_staff_can_upload_and_it_is_audited(client, admin, register_approved_student):
    student = (await register(client, admin, register_approved_student, ROLL))["headers"]
    for action in ("preview", "publish"):
        assert (await upload(client, student, action)).status_code == 403
    assert (await client.get(f"{CONFIG}/template", headers=student)).status_code == 403
    assert (await client.get(f"{CONFIG}/current", headers=student)).status_code == 200

    coordinator = await login(client, *COORDINATOR)
    assert (await client.get(f"{CONFIG}/template", headers=coordinator)).content == TEMPLATE.read_bytes()
    assert (await upload(client, coordinator)).status_code == 200
    async with AsyncSessionLocal() as db:
        log = (
            await db.execute(select(AuditLog).where(AuditLog.action == "TRAINING_CONFIG_PUBLISHED"))
        ).scalar_one()
    assert log.after_state["version_number"] == 2
