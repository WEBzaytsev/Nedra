import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from crud.base import BaseCRUD
from crud.engine import after_commit
from errors import ConnectionRevoked, NotFound
from models import ClientConnectionModel, utc_now
from schemas import ConnectionInfo
from vault_sessions import HANDLE_BYTES, TOKEN_BYTES, Scope, VaultSessions

GRANT_LIFETIME = timedelta(days=90)
REVOKED_RETENTION = timedelta(days=30)

_REVOKED = "This connection was revoked."


def _digest(grant: str) -> bytes:
    return hashlib.sha256(grant.encode("ascii")).digest()


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC)


class ConnectionsCRUD(BaseCRUD):
    def __init__(self, session: AsyncSession, vault_sessions: VaultSessions) -> None:
        super().__init__(session)
        self.vault_sessions = vault_sessions

    async def _purge(self) -> None:
        await self.session.execute(
            delete(ClientConnectionModel).where(
                ClientConnectionModel.revoked_at < utc_now() - REVOKED_RETENTION
            )
        )

    async def _owned(self, user_id: int, connection_id: str) -> ClientConnectionModel:
        row = await self.session.scalar(
            select(ClientConnectionModel).where(
                ClientConnectionModel.id == connection_id,
                ClientConnectionModel.user_id == user_id,
            )
        )
        if row is None:
            raise NotFound("No such connection.")
        return row

    def _revoke(self, row: ClientConnectionModel) -> None:
        if row.revoked_at is not None:
            return
        row.revoked_at = utc_now()
        row.grant_digest = None
        row.grant_prev_digest = None
        connection_id = row.id
        after_commit(
            self.session,
            lambda: self.vault_sessions.revoke_connection(connection_id),
        )

    async def create_desktop(
        self, user_id: int, name: str, device_id: str
    ) -> tuple[ClientConnectionModel, str]:
        await self._purge()
        row = await self.session.scalar(
            select(ClientConnectionModel).where(
                ClientConnectionModel.user_id == user_id,
                ClientConnectionModel.kind == "desktop",
                ClientConnectionModel.client_key == device_id,
            )
        )
        if row is not None and row.revoked_at is not None:
            await self.session.delete(row)
            await self.session.flush()
            row = None
        grant = secrets.token_urlsafe(TOKEN_BYTES)
        if row is None:
            row = ClientConnectionModel(
                id=secrets.token_urlsafe(HANDLE_BYTES),
                user_id=user_id,
                kind="desktop",
                client_key=device_id,
            )
            self.session.add(row)
        row.name = name
        row.grant_digest = _digest(grant)
        row.grant_prev_digest = None
        row.grant_expires_at = utc_now() + GRANT_LIFETIME
        row.last_used_at = utc_now()
        await self.session.flush()
        return row, grant

    async def _verified(
        self, connection_id: str, grant: str
    ) -> tuple[ClientConnectionModel, bool]:
        """Return the row and whether `grant` is the current (not previous) one."""
        row = await self.session.get(ClientConnectionModel, connection_id)
        if (
            row is None
            or row.kind != "desktop"
            or row.revoked_at is not None
            or row.grant_expires_at is None
            or row.grant_expires_at <= utc_now()
        ):
            raise ConnectionRevoked(_REVOKED)
        presented = _digest(grant)
        current = row.grant_digest is not None and secrets.compare_digest(
            row.grant_digest, presented
        )
        previous = row.grant_prev_digest is not None and secrets.compare_digest(
            row.grant_prev_digest, presented
        )
        if not (current or previous):
            self._revoke(row)
            await self.session.commit()
            self.vault_sessions.revoke_connection(row.id)
            raise ConnectionRevoked(_REVOKED)
        return row, current

    async def exchange_grant(self, connection_id: str, grant: str) -> tuple[str, str]:
        row, current = await self._verified(connection_id, grant)
        fresh = secrets.token_urlsafe(TOKEN_BYTES)
        row.grant_prev_digest = row.grant_digest if current else None
        row.grant_digest = _digest(fresh)
        row.grant_expires_at = utc_now() + GRANT_LIFETIME
        row.last_used_at = utc_now()
        ticket = self.vault_sessions.issue_ticket(row.id, row.user_id)
        return ticket, fresh

    def open_window(self, ticket: str) -> str:
        window = self.vault_sessions.open_window(ticket)
        if window is None:
            raise ConnectionRevoked(_REVOKED)
        return window

    async def touch(self, connection_id: str) -> bool:
        result = await self.session.execute(
            update(ClientConnectionModel)
            .where(
                ClientConnectionModel.id == connection_id,
                ClientConnectionModel.revoked_at.is_(None),
            )
            .values(last_used_at=utc_now())
        )
        return result.rowcount == 1

    async def extension_approved(self, user_id: int, client: str) -> bool:
        row = await self.session.scalar(
            select(ClientConnectionModel).where(
                ClientConnectionModel.user_id == user_id,
                ClientConnectionModel.kind == "extension",
                ClientConnectionModel.client_key == client,
                ClientConnectionModel.revoked_at.is_(None),
            )
        )
        return row is not None

    async def attach_extension(self, token: str, browser: str, client: str) -> None:
        user_id = self.vault_sessions.user_id(token, scope=Scope.EXTENSION)
        await self._purge()
        row = await self.session.scalar(
            select(ClientConnectionModel).where(
                ClientConnectionModel.user_id == user_id,
                ClientConnectionModel.kind == "extension",
                ClientConnectionModel.client_key == client,
            )
        )
        if row is not None and row.revoked_at is not None:
            await self.session.delete(row)
            await self.session.flush()
            row = None
        if row is None:
            row = ClientConnectionModel(
                id=secrets.token_urlsafe(HANDLE_BYTES),
                user_id=user_id,
                kind="extension",
                name=browser,
                client_key=client,
            )
            self.session.add(row)
        row.last_used_at = utc_now()
        await self.session.flush()
        self.vault_sessions.bind_connection(token, row.id)

    async def list(self, user_id: int, current: str | None) -> list[ConnectionInfo]:
        live = self.vault_sessions.live_connection_ids()
        rows = await self.session.scalars(
            select(ClientConnectionModel)
            .where(
                ClientConnectionModel.user_id == user_id,
                ClientConnectionModel.revoked_at.is_(None)
                | (ClientConnectionModel.revoked_at > utc_now() - REVOKED_RETENTION),
            )
            .order_by(ClientConnectionModel.created_at.desc())
        )
        return [
            ConnectionInfo(
                id=row.id,
                kind=row.kind,
                name=row.name,
                created=_utc(row.created_at),
                last_used=_utc(row.last_used_at),
                state=(
                    "revoked"
                    if row.revoked_at is not None
                    else "active"
                    if row.id in live
                    else "password_needed"
                ),
                current=row.id == current,
            )
            for row in rows
        ]

    async def rename(self, user_id: int, connection_id: str, name: str) -> None:
        (await self._owned(user_id, connection_id)).name = name

    async def revoke(self, user_id: int, connection_id: str) -> None:
        self._revoke(await self._owned(user_id, connection_id))

    async def revoke_grant(self, connection_id: str, grant: str) -> None:
        row, _ = await self._verified(connection_id, grant)
        self._revoke(row)

    async def revoke_all(self, user_id: int, *, keep: str | None = None) -> None:
        rows = await self.session.scalars(
            select(ClientConnectionModel).where(
                ClientConnectionModel.user_id == user_id,
                ClientConnectionModel.revoked_at.is_(None),
                ClientConnectionModel.id != (keep or ""),
            )
        )
        for row in rows:
            self._revoke(row)
