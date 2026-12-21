import pytest
from fastapi import HTTPException

from app.modules.iam.models import RoleName
from app.modules.iam.security import validate_email_for_role


@pytest.mark.parametrize(
    "email",
    [
        "student@ds.study.iitm.ac.in",
        "student@es.study.iitm.ac.in",
        "student@newprogram.study.iitm.ac.in",
        "student@study.iitm.ac.in",
        "Student@DS.STUDY.IITM.AC.IN",
    ],
)
def test_student_accepts_iitm_study_email_domains(email):
    validate_email_for_role(email, RoleName.STUDENT)


@pytest.mark.parametrize(
    "email",
    [
        "student@gmail.com",
        "student@study.iitm.ac.in.malicious.com",
        "student@notstudy.iitm.ac.in",
        "student@iitm.ac.in",
        "student-without-domain",
    ],
)
def test_student_rejects_non_iitm_study_email_domains(email):
    with pytest.raises(HTTPException) as exc:
        validate_email_for_role(email, RoleName.STUDENT)

    assert exc.value.status_code == 403


@pytest.mark.parametrize(
    "email",
    [
        "recruiter@gmail.com",
        "recruiter@yahoo.com",
        "recruiter@ds.study.iitm.ac.in",
        "recruiter@newprogram.study.iitm.ac.in",
    ],
)
def test_recruiter_rejects_personal_and_iitm_student_domains(email):
    with pytest.raises(HTTPException) as exc:
        validate_email_for_role(email, RoleName.RECRUITER)

    assert exc.value.status_code == 403


@pytest.mark.parametrize(
    "email",
    [
        "recruiter@company.com",
        "hr@enterprise.co.in",
    ],
)
def test_recruiter_accepts_corporate_email_domains(email):
    validate_email_for_role(email, RoleName.RECRUITER)
