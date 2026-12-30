# IITM Placement & Career Portal

An end-to-end campus placement, technical-readiness and recruitment-governance platform built with **FastAPI, PostgreSQL, React, TypeScript and Playwright**.

The platform provides role-based workflows for students, recruiters, examiners, placement coordinators and administrators, with centralized governance, eligibility enforcement and auditability.

## 1. Core Capabilities

| Role | Key Capabilities |
|---|---|
| **Student** | Institutional Google SSO, academic and skill profiles, resume management (maximum 3), job eligibility checks, applications, readiness assessments and offer management. |
| **Recruiter** | Registration with Admin approval, job posting, eligibility criteria, applicant tracking (ATS), interview scheduling and offer release. |
| **Examiner** | Admin-approved registration, question-bank access, candidate evaluations, skill ratings and remedial recommendations. |
| **Placement Coordinator** | Cohort readiness, training and workshop management, activity catalogue administration and question-bank curation. |
| **Admin** | Account approvals, governance, question-bank management, helpdesk, audit logs and placement analytics. |

## 2. Activity Catalogue & Readiness

The Activity Catalogue provides centralized management of student technical-readiness activities.

- Download the current catalogue or CSV template.
- Upload CSV files and preview validation results before publication.
- Publish a new version with full replacement of the active catalogue.
- Maintain version history and activity snapshots for student submissions.
- Track student readiness using activity points and programme eligibility rules.

**Readiness thresholds**

| Requirement | Internship | Full-Time |
|---|---:|---:|
| Common activities | 10 | 10 |
| Internship activities | 15 | 15 |
| Full-Time activities | — | 25 |
| **Combined minimum** | **25** | **50** |

A student registered for Full-Time is eligible for both Internship and Full-Time opportunities. An Internship-registered student is eligible only for Internship opportunities.

## 3. Technology Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy Async |
| Database | PostgreSQL |
| Migrations | Alembic |
| Frontend | React, TypeScript, Vite |
| Authentication | Google OAuth, JWT and role-based access control |
| Testing | Pytest, Playwright |
| Infrastructure | Docker, GitHub Actions |

## 4. Project Structure

```text
placement_platform_gemini/
├── backend/
│   ├── alembic/                  # Database migrations
│   ├── app/
│   │   ├── main.py               # FastAPI application
│   │   └── modules/
│   │       ├── activities/       # Activity catalogue and versioning
│   │       ├── audit/            # Audit trail
│   │       ├── iam/              # Authentication and access control
│   │       ├── placement/        # Placement and analytics
│   │       ├── portal_state/     # Cross-role workflows
│   │       ├── recruitment/      # Jobs and ATS
│   │       ├── student/          # Student profiles
│   │       └── training/         # Courses and assessments
│   ├── templates/                # CSV templates
│   └── tests/                    # Backend tests
└── frontend/
    ├── e2e/                      # Playwright tests and helpers
    ├── src/
    │   ├── components/
    │   ├── services/
    │   └── utils/
    └── playwright.config.ts
```

## 5. Local Development Setup

### Prerequisites

- Python 3.12
- Node.js 20+
- Docker Desktop
- PostgreSQL 16

### Step 1: Start PostgreSQL

```bash
docker start placement_postgres
```

Ensure the backend `.env` contains the appropriate local database URL and application configuration.

### Step 2: Run database migrations

From the project root:

```bash
cd backend
.venv/Scripts/python.exe -m alembic upgrade head
```

### Step 3: Start the backend

```bash
cd backend
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

API documentation:

http://127.0.0.1:8000/docs

### Step 4: Start the frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite development server uses the configured API base URL. Set `VITE_API_BASE_URL` if the backend is running on a different port.

## 6. Testing

### Backend tests

Use a dedicated disposable PostgreSQL test database. Never point automated tests at development or production databases.

```bash
cd backend

unset DATABASE_URL
python -m pytest -q
```

The backend test configuration must resolve to the intended isolated test database. GitHub Actions uses a separate PostgreSQL service.

### Frontend unit tests and production build

```bash
cd frontend

npm run test:unit
npm run build
```

### Playwright end-to-end tests

```bash
cd frontend
npm run test:e2e
```

The Playwright configuration starts isolated backend and frontend instances:

- Local backend: `127.0.0.1:8001`
- Local frontend: `127.0.0.1:5174`
- CI backend: `127.0.0.1:8010`

The global setup resets the dedicated E2E database and restores baseline seed data before tests. Global teardown performs cleanup after execution.

To view the HTML report:

```bash
npm run test:e2e:report
```

### Current E2E Coverage

**16 Playwright tests passing locally.**

| Area | Coverage |
|---|---|
| Authentication and governance | Role access, account approval and permissions |
| Recruiter workflows | Job creation and eligibility criteria |
| Student lifecycle | Profiles, resumes, applications and duplicate prevention |
| Training and assessment | Question banks, assessments and examiner RBAC |
| Viva eligibility | Activity points, training requirements and candidate evaluation |
| Recruitment lifecycle | ATS progression, interviews and offers |
| Governance | Helpdesk, analytics and audit records |

## 7. CI/CD

GitHub Actions validates the project through separate backend, frontend and full-stack E2E jobs.

- Backend linting, migrations and Pytest.
- Frontend TypeScript checks, unit tests and production build.
- Full-stack Playwright E2E tests against an isolated PostgreSQL service.

All three CI jobs must pass before integration into `main`.

## 8. Security & Configuration

Store secrets in environment variables or local `.env` files. Never commit credentials.

Required configuration may include:

```env
DATABASE_URL=
SECRET_KEY=
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
REDIS_URL=
```

Keep `.env` files excluded from Git. Use separate credentials and databases for development, testing and production.

---

**Project:** IITM Placement & Career Portal  
**Repository:** `placement_portal_gemini`  
**Architecture:** Role-based, API-driven, database-backed placement platform
