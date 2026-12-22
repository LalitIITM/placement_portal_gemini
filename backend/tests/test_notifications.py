import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_notification_lifecycle(
    isolated_test_database,
    register_approved_student,
):
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Login as seeded Admin.
        admin_login = await client.post(
            "/api/v1/auth/sso-login",
            json={
                "email": "placement.admin@iitm.ac.in",
                "password": "123456",
                "role": "ADMIN",
            },
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        # Register and approve a DS Internship student.
        student = await register_approved_student(
            client,
            admin_headers,
            email="notification.test@ds.study.iitm.ac.in",
            full_name="Notification Test Student",
            roll_number="26F3009101",
        )
        student_headers = student["headers"]

        # Admin can access the eligible recipient directory.
        directory = await client.get(
            "/api/v1/notifications/recipient-directory",
            headers=admin_headers,
        )
        assert directory.status_code == 200, directory.text

        directory_users = directory.json()
        directory_student = next(item for item in directory_users if item["user_id"] == student["user_id"])
        assert "STUDENT" in directory_student["roles"]

        # Students cannot access the recipient directory.
        forbidden_directory = await client.get(
            "/api/v1/notifications/recipient-directory",
            headers=student_headers,
        )
        assert forbidden_directory.status_code == 403

        # Admin sends an in-app and email notification.
        sent = await client.post(
            "/api/v1/notifications",
            headers=admin_headers,
            json={
                "title": "Internship Application Reminder",
                "message": "Please complete your internship application.",
                "recipient_groups": ["DS_INTERNSHIP"],
                "priority": "IMPORTANT",
                "delivery_channel": "IN_APP_EMAIL",
            },
        )
        assert sent.status_code == 201, sent.text
        sent_data = sent.json()
        notification_id = sent_data["id"]
        assert sent_data["recipient_count"] >= 1
        assert sent_data["email_queued_count"] == sent_data["recipient_count"]

        # Student sees the notification.
        listing = await client.get(
            "/api/v1/notifications",
            headers=student_headers,
        )
        assert listing.status_code == 200, listing.text
        assert listing.json()["total"] == 1
        assert listing.json()["unread_count"] == 1
        assert listing.json()["items"][0]["id"] == notification_id
        assert listing.json()["items"][0]["is_read"] is False

        # Verify unread-count endpoint.
        unread = await client.get(
            "/api/v1/notifications/unread-count",
            headers=student_headers,
        )
        assert unread.status_code == 200, unread.text
        assert unread.json()["unread_count"] == 1

        # Student marks the notification as read.
        marked = await client.patch(
            f"/api/v1/notifications/{notification_id}/read",
            headers=student_headers,
        )
        assert marked.status_code == 200, marked.text
        assert marked.json()["is_read"] is True
        assert marked.json()["read_at"] is not None

        unread_after = await client.get(
            "/api/v1/notifications/unread-count",
            headers=student_headers,
        )
        assert unread_after.json()["unread_count"] == 0

        # Admin can see sent history and recipient-level status.
        history = await client.get(
            "/api/v1/notifications/sent",
            headers=admin_headers,
        )
        assert history.status_code == 200, history.text
        assert any(item["id"] == notification_id for item in history.json())

        recipients = await client.get(
            f"/api/v1/notifications/{notification_id}/recipients",
            headers=admin_headers,
        )
        assert recipients.status_code == 200, recipients.text
        recipient = next(item for item in recipients.json()["items"] if item["user_id"] == student["user_id"])
        assert recipient["is_read"] is True
        assert recipient["email_status"] == "PENDING"
        assert recipient["email_attempt_count"] == 0

        # A student cannot access Admin-only sent history.
        forbidden = await client.get(
            "/api/v1/notifications/sent",
            headers=student_headers,
        )
        assert forbidden.status_code == 403
