import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.audit.service import record_audit_event
from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.notifications.models import (
    Notification,
    NotificationEmailDelivery,
    UserNotification,
)
from app.modules.notifications.schemas import NotificationCreateIn
from app.modules.student.models import (
    Student,
    StudentApplyingTrack,
    StudentTargetDomain,
)

ROLE_AUDIENCES = {
    "ALL_RECRUITERS": RoleName.RECRUITER,
    "ALL_EXAMINERS": RoleName.EXAMINER,
}

STUDENT_AUDIENCES = {
    "ALL_STUDENTS": (None, None),
    "DS_INTERNSHIP": (
        StudentTargetDomain.DATA_SCIENCE,
        StudentApplyingTrack.INTERNSHIP,
    ),
    "DS_FULL_TIME": (
        StudentTargetDomain.DATA_SCIENCE,
        StudentApplyingTrack.FULL_TIME,
    ),
    "SOFTWARE_DEVELOPMENT_INTERNSHIP": (
        StudentTargetDomain.SOFTWARE_DEVELOPMENT,
        StudentApplyingTrack.INTERNSHIP,
    ),
    "SOFTWARE_DEVELOPMENT_FULL_TIME": (
        StudentTargetDomain.SOFTWARE_DEVELOPMENT,
        StudentApplyingTrack.FULL_TIME,
    ),
}

ELIGIBLE_ROLES = (
    RoleName.STUDENT,
    RoleName.RECRUITER,
    RoleName.EXAMINER,
)


async def _eligible_users_for_role(
    db: AsyncSession,
    role_name: RoleName,
    *,
    domain: StudentTargetDomain | None = None,
    track: StudentApplyingTrack | None = None,
) -> list[User]:
    stmt = (
        select(User)
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .where(
            Role.name == role_name,
            User.is_active.is_(True),
            func.upper(User.approval_status) == "APPROVED",
        )
    )

    if role_name == RoleName.STUDENT:
        stmt = stmt.join(Student, Student.user_id == User.id).where(Student.is_suspended.is_(False))
        if domain is not None:
            stmt = stmt.where(Student.target_domain == domain)
        if track is not None:
            stmt = stmt.where(Student.applying_track == track)

    result = await db.execute(stmt.distinct())
    return list(result.scalars().all())


async def resolve_recipients(
    db: AsyncSession,
    payload: NotificationCreateIn,
) -> list[User]:
    recipients: dict[uuid.UUID, User] = {}

    for group in payload.recipient_groups:
        if group in STUDENT_AUDIENCES:
            domain, track = STUDENT_AUDIENCES[group]
            users = await _eligible_users_for_role(
                db,
                RoleName.STUDENT,
                domain=domain,
                track=track,
            )
        else:
            users = await _eligible_users_for_role(
                db,
                ROLE_AUDIENCES[group],
            )

        for user in users:
            recipients[user.id] = user

    if payload.recipient_user_ids:
        selected_result = await db.execute(select(User).where(User.id.in_(payload.recipient_user_ids)))
        selected_users = list(selected_result.scalars().all())
        selected_by_id = {user.id: user for user in selected_users}

        missing_ids = set(payload.recipient_user_ids) - set(selected_by_id)
        if missing_ids:
            raise HTTPException(
                status_code=400,
                detail="One or more selected users do not exist.",
            )

        for user_id in payload.recipient_user_ids:
            user = selected_by_id[user_id]

            if not user.is_active or user.approval_status.upper() != "APPROVED":
                raise HTTPException(
                    status_code=400,
                    detail="Selected users must have active, approved accounts.",
                )

            role_result = await db.execute(
                select(Role.name)
                .join(UserRole, UserRole.role_id == Role.id)
                .where(
                    UserRole.user_id == user.id,
                    Role.name.in_(ELIGIBLE_ROLES),
                )
            )
            assigned_roles = set(role_result.scalars().all())

            if not assigned_roles:
                raise HTTPException(
                    status_code=400,
                    detail="Selected users must be Students, Recruiters or Examiners.",
                )

            if RoleName.STUDENT in assigned_roles:
                student_result = await db.execute(select(Student).where(Student.user_id == user.id))
                student = student_result.scalar_one_or_none()

                if student is None or student.is_suspended:
                    assigned_roles.discard(RoleName.STUDENT)

            if not assigned_roles:
                raise HTTPException(
                    status_code=400,
                    detail="Suspended students cannot receive notifications.",
                )

            recipients[user.id] = user

    if not recipients:
        raise HTTPException(
            status_code=400,
            detail="No eligible recipients were found for the selected audience.",
        )

    return list(recipients.values())


async def create_notification(
    db: AsyncSession,
    *,
    payload: NotificationCreateIn,
    sender: User,
    sender_role: str,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[Notification, int, int]:
    recipients = await resolve_recipients(db, payload)

    audience: dict[str, Any] = {
        "groups": list(payload.recipient_groups),
        "selected_user_ids": [str(user_id) for user_id in payload.recipient_user_ids],
    }

    notification = Notification(
        sender_id=sender.id,
        title=payload.title,
        message=payload.message,
        priority=payload.priority,
        delivery_channel=payload.delivery_channel,
        action_url=payload.action_url,
        audience=audience,
    )
    db.add(notification)
    await db.flush()

    in_app_rows = [
        UserNotification(
            notification_id=notification.id,
            recipient_user_id=user.id,
        )
        for user in recipients
    ]
    db.add_all(in_app_rows)

    email_count = 0
    if payload.delivery_channel == "IN_APP_EMAIL":
        email_rows = [
            NotificationEmailDelivery(
                notification_id=notification.id,
                recipient_user_id=user.id,
                recipient_email=user.email,
            )
            for user in recipients
        ]
        db.add_all(email_rows)
        email_count = len(email_rows)

    await record_audit_event(
        db,
        actor_id=sender.id,
        actor_role=sender_role,
        action="NOTIFICATION_CREATED",
        entity_type="Notification",
        entity_id=str(notification.id),
        after_state={
            "title": notification.title,
            "priority": notification.priority,
            "delivery_channel": notification.delivery_channel,
            "recipient_count": len(recipients),
            "email_queued_count": email_count,
            "audience": audience,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )

    await db.flush()
    return notification, len(recipients), email_count
