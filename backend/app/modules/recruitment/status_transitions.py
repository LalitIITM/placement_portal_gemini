from app.modules.placement.models import InterviewStatus, OfferStatus
from app.modules.recruitment.models import ApplicationStatus


APPLICATION_TRANSITIONS = {
    ApplicationStatus.APPLIED: {
        ApplicationStatus.SHORTLISTED,
        ApplicationStatus.INTERVIEW_SCHEDULED,
        ApplicationStatus.OFFERED,
        ApplicationStatus.REJECTED,
    },
    ApplicationStatus.SHORTLISTED: {
        ApplicationStatus.INTERVIEW_SCHEDULED,
        ApplicationStatus.OFFERED,
        ApplicationStatus.REJECTED,
    },
    ApplicationStatus.INTERVIEW_SCHEDULED: {
        ApplicationStatus.OFFERED,
        ApplicationStatus.REJECTED,
    },
    ApplicationStatus.OFFERED: {
        ApplicationStatus.OFFER_ACCEPTED,
    },
}

INTERVIEW_TRANSITIONS = {
    InterviewStatus.SCHEDULED: {
        InterviewStatus.CONFIRMED,
        InterviewStatus.PASSED,
        InterviewStatus.FAILED,
        InterviewStatus.NO_SHOW,
        InterviewStatus.CANCELLED,
    },
    InterviewStatus.CONFIRMED: {
        InterviewStatus.PASSED,
        InterviewStatus.FAILED,
        InterviewStatus.NO_SHOW,
        InterviewStatus.CANCELLED,
    },
}

OFFER_TRANSITIONS = {
    OfferStatus.ISSUED: {OfferStatus.ACCEPTED, OfferStatus.DECLINED},
}


def is_application_transition_allowed(current: ApplicationStatus, requested: ApplicationStatus) -> bool:
    return current == requested or requested in APPLICATION_TRANSITIONS.get(current, set())


def is_interview_transition_allowed(current: InterviewStatus, requested: InterviewStatus) -> bool:
    return current == requested or requested in INTERVIEW_TRANSITIONS.get(current, set())


def is_offer_transition_allowed(current: OfferStatus, requested: OfferStatus) -> bool:
    return current == requested or requested in OFFER_TRANSITIONS.get(current, set())
