# Module Note: Communication & Collaboration (`collaboration/`, Module 7)

**Domain:** 2 — School Operations & Collaboration  
**Wave:** Wave 3 (`3.3.3` Part 4 v1.1.2, `DB-CHG-006`)  
**SSOTs:** [`client-and-realtime-integration-design.md`](../../docs/04-system-design/frontend/client-and-realtime-integration-design.md), [`external-integrations-and-operations.md`](../../docs/04-system-design/infrastructure/external-integrations-and-operations.md)  
**Last Updated:** 2026-12-23

## Owned Entities

`CommunicationBookEntry`, `ConversationThread`, `Message`, `Announcement`, `StaffChannel`, `SharedTeachingResource`, `conversation_participants`.

## Non-Negotiable Invariants

- **Persistence-First (`ADR-011`):** PostgreSQL owns all threads, messages, and unread states. Socket.IO + Redis adapter is delivery-only; reconnect uses `GET /threads/:id/messages?after=<lastMessageId>`.
- Announcements expose `status = 'PUBLISHED'` rule; channel delivery (Telegram/In-App) is delegated to Module 15 via transactional outbox (`ADR-006`).
- Staff-only channels are strictly isolated from parent/student views; direct messages never expose personal phone numbers.
- External Telegram outages never block or roll back message/announcement writes (`BR-016`, `NFR-002`).
