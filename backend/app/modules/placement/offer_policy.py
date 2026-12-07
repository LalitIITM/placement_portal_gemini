import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.placement.models import OfferLetter, OfferStatus
from app.modules.portal_state.models import PortalOfferLetterRecord
from app.modules.recruitment.models import JobRoleType
from app.modules.student.models import Student

BRULE35_CONFLICT_DETAIL = (
    "BRULE-35: Student has already accepted an offer or is marked placed and cannot accept another offer."
)
BRULE49_CONFLICT_DETAIL = "BRULE-49: Student has already accepted an offer or is marked placed and cannot submit another placement application."
BRULE35_AUTO_DECLINE_REMARK = "BRULE-35: Auto-declined because the student accepted another offer."
LEGACY_ACCEPTED_OFFER_STATUSES = ("ACCEPTED", "OFFER_ACCEPTED")


async def lock_student_for_placement_policy(db: AsyncSession, student_id: uuid.UUID) -> Student:
    result = await db.execute(select(Student.is_placed).where(Student.id == student_id).with_for_update())
    is_placed = result.scalar_one_or_none()

    if is_placed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile not found.",
        )

    student = await db.get(Student, student_id)
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile not found.",
        )

    student.is_placed = is_placed
    return student


async def student_has_accepted_offer(db: AsyncSession, student: Student) -> bool:
    canonical_offer_id = (
        await db.execute(
            select(OfferLetter.id)
            .where(
                OfferLetter.student_id == student.id,
                OfferLetter.status == OfferStatus.ACCEPTED,
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if canonical_offer_id is not None:
        return True

    legacy_offer_id = (
        await db.execute(
            select(PortalOfferLetterRecord.id)
            .where(
                PortalOfferLetterRecord.student_roll == student.roll_number,
                PortalOfferLetterRecord.status.in_(LEGACY_ACCEPTED_OFFER_STATUSES),
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    return legacy_offer_id is not None


async def student_has_other_accepted_offer(
    db: AsyncSession,
    student: Student,
    *,
    accepted_offer_code: str,
) -> bool:
    canonical_offer_id = (
        await db.execute(
            select(OfferLetter.id)
            .where(
                OfferLetter.student_id == student.id,
                OfferLetter.status == OfferStatus.ACCEPTED,
                OfferLetter.offer_code != accepted_offer_code,
            )
            .limit(1)
        )
    ).scalar_one_or_none()

    if canonical_offer_id is not None:
        return True

    legacy_offer_id = (
        await db.execute(
            select(PortalOfferLetterRecord.id)
            .where(
                PortalOfferLetterRecord.student_roll == student.roll_number,
                PortalOfferLetterRecord.status.in_(LEGACY_ACCEPTED_OFFER_STATUSES),
                PortalOfferLetterRecord.offer_code != accepted_offer_code,
            )
            .limit(1)
        )
    ).scalar_one_or_none()

    return legacy_offer_id is not None


async def student_has_placement_lock(db: AsyncSession, student: Student) -> bool:
    return student.is_placed or await student_has_accepted_offer(db, student)


async def decline_other_issued_full_time_offers(
    db: AsyncSession,
    student: Student,
    *,
    accepted_offer_code: str,
) -> None:
    now = datetime.now(timezone.utc)
    canonical_offers = (
        (
            await db.execute(
                select(OfferLetter).where(
                    OfferLetter.student_id == student.id,
                    OfferLetter.role_type == JobRoleType.FULL_TIME.value,
                    OfferLetter.status == OfferStatus.ISSUED,
                    OfferLetter.offer_code != accepted_offer_code,
                )
            )
        )
        .scalars()
        .all()
    )
    for offer in canonical_offers:
        offer.status = OfferStatus.DECLINED
        offer.student_remarks = BRULE35_AUTO_DECLINE_REMARK
        offer.responded_at = now

    legacy_offers = (
        (
            await db.execute(
                select(PortalOfferLetterRecord).where(
                    PortalOfferLetterRecord.student_roll == student.roll_number,
                    PortalOfferLetterRecord.role_type == JobRoleType.FULL_TIME.value,
                    PortalOfferLetterRecord.status == OfferStatus.ISSUED.value,
                    PortalOfferLetterRecord.offer_code != accepted_offer_code,
                )
            )
        )
        .scalars()
        .all()
    )
    for offer in legacy_offers:
        offer.status = OfferStatus.DECLINED.value
        offer.remarks = BRULE35_AUTO_DECLINE_REMARK
