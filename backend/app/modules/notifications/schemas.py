from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

AudienceGroup = Literal[
    "ALL_STUDENTS",
    "DS_INTERNSHIP",
    "DS_FULL_TIME",
    "SOFTWARE_DEVELOPMENT_INTERNSHIP",
    "SOFTWARE_DEVELOPMENT_FULL_TIME",
    "ALL_RECRUITERS",
    "ALL_EXAMINERS",
]

NotificationPriority = Literal["NORMAL", "IMPORTANT", "URGENT"]
DeliveryChannel = Literal["IN_APP", "IN_APP_EMAIL"]


class NotificationCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    message: str = Field(..., min_length=1, max_length=10000)
    recipient_groups: list[AudienceGroup] = Field(default_factory=list)
    recipient_user_ids: list[UUID] = Field(default_factory=list)
    priority: NotificationPriority = "NORMAL"
    delivery_channel: DeliveryChannel = "IN_APP_EMAIL"
    action_url: Optional[str] = Field(None, max_length=512)

    @model_validator(mode="after")
    def validate_notification(self) -> "NotificationCreateIn":
        self.title = self.title.strip()
        self.message = self.message.strip()

        if not self.title:
            raise ValueError("Notification title cannot be blank.")

        if not self.message:
            raise ValueError("Notification message cannot be blank.")

        if not self.recipient_groups and not self.recipient_user_ids:
            raise ValueError("Select at least one recipient group or individual.")

        if len(self.recipient_user_ids) != len(set(self.recipient_user_ids)):
            raise ValueError("Duplicate recipient user IDs are not allowed.")

        if self.action_url is not None:
            self.action_url = self.action_url.strip() or None

        return self


class NotificationCreatedOut(BaseModel):
    id: UUID
    title: str
    priority: NotificationPriority
    delivery_channel: DeliveryChannel
    recipient_count: int
    email_queued_count: int
    created_at: datetime


class NotificationOut(BaseModel):
    id: UUID
    title: str
    message: str
    priority: NotificationPriority
    action_url: Optional[str]
    is_read: bool
    created_at: datetime


class NotificationListOut(BaseModel):
    items: list[NotificationOut]
    total: int
    page: int
    page_size: int
    unread_count: int


class NotificationUnreadCountOut(BaseModel):
    unread_count: int


class NotificationReadOut(BaseModel):
    id: UUID
    is_read: bool
    read_at: Optional[datetime]


class NotificationSentOut(BaseModel):
    id: UUID
    title: str
    priority: NotificationPriority
    delivery_channel: DeliveryChannel
    recipient_count: int
    email_queued_count: int
    email_sent_count: int
    email_failed_count: int
    created_at: datetime


class NotificationRecipientOut(BaseModel):
    user_id: UUID
    full_name: str
    is_read: bool
    read_at: Optional[datetime]
    email_status: Optional[str]
    email_attempt_count: int


class NotificationRecipientListOut(BaseModel):
    items: list[NotificationRecipientOut]
    total: int
    page: int
    page_size: int


class NotificationDirectoryUserOut(BaseModel):
    user_id: UUID
    full_name: str
    roles: list[str]
