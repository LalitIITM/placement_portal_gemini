from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.iam.models import Role, RoleName, User, UserRole
from app.modules.iam.security import CurrentPrincipal, require_roles
from app.modules.notifications.models import (
    Notification,
    NotificationEmailDelivery,
    UserNotification,
)
from app.modules.notifications.schemas import (
    NotificationCreatedOut,
    NotificationCreateIn,
    NotificationDirectoryUserOut,
    NotificationListOut,
    NotificationOut,
    NotificationReadOut,
    NotificationRecipientListOut,
    NotificationRecipientOut,
    NotificationSentOut,
)
from app.modules.notifications.service import create_notification
from app.modules.student.models import Student
from app.shared.database import get_db

router = APIRouter(
    prefix="/api/v1/notifications",
    tags=["Notifications"],
)


@router.post(
    "",
    response_model=NotificationCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def send_notification(
    payload: NotificationCreateIn,
    request: Request,
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR)),
    db: AsyncSession = Depends(get_db),
) -> NotificationCreatedOut:
    notification, recipient_count, email_count = await create_notification(
        db,
        payload=payload,
        sender=principal.user,
        sender_role=principal.active_role.value,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )

    return NotificationCreatedOut(
        id=notification.id,
        title=notification.title,
        priority=notification.priority,
        delivery_channel=notification.delivery_channel,
        recipient_count=recipient_count,
        email_queued_count=email_count,
        created_at=notification.created_at,
    )


@router.get("", response_model=NotificationListOut)
async def list_my_notifications(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    unread_only: bool = Query(False),
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.STUDENT,
            RoleName.RECRUITER,
            RoleName.EXAMINER,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> NotificationListOut:
    recipient_id = principal.user.id

    unread_count = await db.scalar(
        select(func.count(UserNotification.id)).where(
            UserNotification.recipient_user_id == recipient_id,
            UserNotification.is_read.is_(False),
        )
    )

    base_stmt = (
        select(Notification, UserNotification)
        .join(
            UserNotification,
            UserNotification.notification_id == Notification.id,
        )
        .where(UserNotification.recipient_user_id == recipient_id)
    )

    count_stmt = (
        select(func.count(UserNotification.id))
        .join(
            Notification,
            Notification.id == UserNotification.notification_id,
        )
        .where(UserNotification.recipient_user_id == recipient_id)
    )

    if unread_only:
        base_stmt = base_stmt.where(UserNotification.is_read.is_(False))
        count_stmt = count_stmt.where(UserNotification.is_read.is_(False))

    total = await db.scalar(count_stmt) or 0

    rows = (
        await db.execute(
            base_stmt.order_by(Notification.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
    ).all()

    items = [
        NotificationOut(
            id=notification.id,
            title=notification.title,
            message=notification.message,
            priority=notification.priority,
            action_url=notification.action_url,
            is_read=user_notification.is_read,
            created_at=notification.created_at,
        )
        for notification, user_notification in rows
    ]

    return NotificationListOut(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        unread_count=unread_count or 0,
    )


@router.get("/unread-count")
async def get_unread_count(
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.STUDENT,
            RoleName.RECRUITER,
            RoleName.EXAMINER,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
):
    unread_count = await db.scalar(
        select(func.count(UserNotification.id)).where(
            UserNotification.recipient_user_id == principal.user.id,
            UserNotification.is_read.is_(False),
        )
    )

    return {"unread_count": unread_count or 0}


@router.patch("/{notification_id}/read")
async def mark_notification_read(
    notification_id: UUID,
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.STUDENT,
            RoleName.RECRUITER,
            RoleName.EXAMINER,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
) -> NotificationReadOut:
    result = await db.execute(
        select(UserNotification).where(
            UserNotification.notification_id == notification_id,
            UserNotification.recipient_user_id == principal.user.id,
        )
    )
    user_notification = result.scalar_one_or_none()

    if user_notification is None:
        raise HTTPException(
            status_code=404,
            detail="Notification not found.",
        )

    if not user_notification.is_read:
        user_notification.is_read = True
        user_notification.read_at = datetime.now(timezone.utc)
        await db.flush()

    return NotificationReadOut(
        id=user_notification.notification_id,
        is_read=user_notification.is_read,
        read_at=user_notification.read_at,
    )


@router.patch("/read-all")
async def mark_all_notifications_read(
    principal: CurrentPrincipal = Depends(
        require_roles(
            RoleName.STUDENT,
            RoleName.RECRUITER,
            RoleName.EXAMINER,
            RoleName.PLACEMENT_COORDINATOR,
            RoleName.ADMIN,
        )
    ),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(UserNotification).where(
            UserNotification.recipient_user_id == principal.user.id,
            UserNotification.is_read.is_(False),
        )
    )
    rows = result.scalars().all()

    read_at = datetime.now(timezone.utc)
    for row in rows:
        row.is_read = True
        row.read_at = read_at

    await db.flush()

    return {"updated_count": len(rows)}


@router.get("/sent", response_model=list[NotificationSentOut])
async def list_sent_notifications(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR)),
    db: AsyncSession = Depends(get_db),
) -> list[NotificationSentOut]:
    recipient_count = (
        select(func.count(UserNotification.id))
        .where(UserNotification.notification_id == Notification.id)
        .correlate(Notification)
        .scalar_subquery()
    )

    email_queued_count = (
        select(func.count(NotificationEmailDelivery.id))
        .where(NotificationEmailDelivery.notification_id == Notification.id)
        .correlate(Notification)
        .scalar_subquery()
    )

    email_sent_count = (
        select(func.count(NotificationEmailDelivery.id))
        .where(
            NotificationEmailDelivery.notification_id == Notification.id,
            NotificationEmailDelivery.status == "SENT",
        )
        .correlate(Notification)
        .scalar_subquery()
    )

    email_failed_count = (
        select(func.count(NotificationEmailDelivery.id))
        .where(
            NotificationEmailDelivery.notification_id == Notification.id,
            NotificationEmailDelivery.status == "FAILED",
        )
        .correlate(Notification)
        .scalar_subquery()
    )

    stmt = (
        select(
            Notification,
            recipient_count.label("recipient_count"),
            email_queued_count.label("email_queued_count"),
            email_sent_count.label("email_sent_count"),
            email_failed_count.label("email_failed_count"),
        )
        .order_by(Notification.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )

    rows = (await db.execute(stmt)).all()

    return [
        NotificationSentOut(
            id=notification.id,
            title=notification.title,
            priority=notification.priority,
            delivery_channel=notification.delivery_channel,
            recipient_count=recipients,
            email_queued_count=queued,
            email_sent_count=sent,
            email_failed_count=failed,
            created_at=notification.created_at,
        )
        for notification, recipients, queued, sent, failed in rows
    ]


@router.get(
    "/{notification_id}/recipients",
    response_model=NotificationRecipientListOut,
)
async def list_notification_recipients(
    notification_id: UUID,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR)),
    db: AsyncSession = Depends(get_db),
) -> NotificationRecipientListOut:
    notification = await db.get(Notification, notification_id)

    if notification is None:
        raise HTTPException(
            status_code=404,
            detail="Notification not found.",
        )

    total = (
        await db.scalar(
            select(func.count(UserNotification.id)).where(UserNotification.notification_id == notification_id)
        )
        or 0
    )

    stmt = (
        select(
            User.id,
            User.full_name,
            UserNotification.is_read,
            UserNotification.read_at,
            NotificationEmailDelivery.status,
            NotificationEmailDelivery.attempt_count,
        )
        .join(
            User,
            User.id == UserNotification.recipient_user_id,
        )
        .outerjoin(
            NotificationEmailDelivery,
            (NotificationEmailDelivery.notification_id == UserNotification.notification_id)
            & (NotificationEmailDelivery.recipient_user_id == UserNotification.recipient_user_id),
        )
        .where(UserNotification.notification_id == notification_id)
        .order_by(User.full_name.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )

    rows = (await db.execute(stmt)).all()

    return NotificationRecipientListOut(
        items=[
            NotificationRecipientOut(
                user_id=row.id,
                full_name=row.full_name,
                is_read=row.is_read,
                read_at=row.read_at,
                email_status=row.status,
                email_attempt_count=row.attempt_count or 0,
            )
            for row in rows
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/recipient-directory",
    response_model=list[NotificationDirectoryUserOut],
)
async def get_notification_recipient_directory(
    search: str | None = Query(None, min_length=1, max_length=100),
    role: str | None = Query(None),
    principal: CurrentPrincipal = Depends(require_roles(RoleName.ADMIN, RoleName.PLACEMENT_COORDINATOR)),
    db: AsyncSession = Depends(get_db),
) -> list[NotificationDirectoryUserOut]:
    eligible_roles = (
        RoleName.STUDENT,
        RoleName.RECRUITER,
        RoleName.EXAMINER,
    )

    stmt = (
        select(User.id, User.full_name, Role.name)
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .outerjoin(Student, Student.user_id == User.id)
        .where(
            User.is_active.is_(True),
            func.upper(User.approval_status) == "APPROVED",
            Role.name.in_(eligible_roles),
            or_(
                Role.name != RoleName.STUDENT,
                (Student.id.is_not(None) & Student.is_suspended.is_(False)),
            ),
        )
    )

    if role:
        normalized_role = role.strip().upper()
        if normalized_role not in {item.value for item in eligible_roles}:
            raise HTTPException(status_code=400, detail="Invalid recipient role.")
        stmt = stmt.where(Role.name == RoleName(normalized_role))

    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(search_term),
                User.email.ilike(search_term),
            )
        )

    stmt = stmt.order_by(User.full_name.asc(), Role.name.asc())

    rows = (await db.execute(stmt.distinct())).all()

    grouped: dict[UUID, NotificationDirectoryUserOut] = {}

    for user_id, full_name, role_name in rows:
        if user_id not in grouped:
            grouped[user_id] = NotificationDirectoryUserOut(
                user_id=user_id,
                full_name=full_name,
                roles=[],
            )

        role_value = role_name.value
        if role_value not in grouped[user_id].roles:
            grouped[user_id].roles.append(role_value)

    return list(grouped.values())
