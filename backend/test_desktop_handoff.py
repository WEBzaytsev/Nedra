import os
import secrets
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path

from sqlalchemy import select

from crud.auth import AuthCRUD
from crud.connections import REVOKED_RETENTION, ConnectionsCRUD
from crud.engine import Database
from errors import ConnectionRevoked, NotFound, SessionRequired
from helpers import VaultKey
from models import ClientConnectionModel, utc_now
from schemas import UserRole
from vault_sessions import Instant, Scope, VaultSessions, pkce_challenge


class Clock:
    def __init__(self) -> None:
        self.value = 1000.0

    def __call__(self) -> Instant:
        return Instant(self.value, self.value)

    def advance(self, seconds: float) -> None:
        self.value += seconds


def _secret() -> str:
    return secrets.token_urlsafe(32)


def _device() -> str:
    return secrets.token_urlsafe(16)


class DesktopHandoffTests(unittest.TestCase):
    def start(self) -> tuple[VaultSessions, Clock, str, str, str, str, str]:
        clock = Clock()
        sessions = VaultSessions(idle_timeout_ms=60_000, clock=clock)
        web_token = sessions.open(VaultKey(os.urandom(32)), user_id=7)
        verifier = _secret()
        request, secret, code = sessions.start_desktop_handoff(
            "Laptop", "Linux", _device(), pkce_challenge(verifier)
        )
        return sessions, clock, web_token, request, secret, verifier, code

    def test_approval_opens_no_session_and_is_single_use(self) -> None:
        sessions, _, web_token, request, secret, verifier, code = self.start()
        self.assertRegex(code, r"^\d{4}$")
        self.assertEqual(
            sessions.describe_desktop_handoff(request), ("Laptop", "Linux", code)
        )
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, verifier),
            ("pending", None),
        )
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, _secret())[0],
            "unavailable",
        )
        self.assertEqual(
            sessions.poll_desktop_handoff(request, _secret(), verifier)[0],
            "unavailable",
        )
        self.assertTrue(sessions.answer_desktop_handoff(request, True, 7, web_token))
        self.assertEqual(len(sessions), 1)
        state, approval = sessions.poll_desktop_handoff(request, secret, verifier)
        self.assertEqual(state, "approved")
        assert approval is not None
        self.assertEqual((approval.user_id, approval.device_name), (7, "Laptop"))
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, verifier)[0], "expired"
        )
        self.assertEqual(len(sessions), 1)

    def test_decline_and_cancel_create_nothing(self) -> None:
        sessions, _, web_token, request, secret, verifier, _ = self.start()
        self.assertTrue(sessions.answer_desktop_handoff(request, False, 7, web_token))
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, verifier),
            ("denied", None),
        )
        sessions, _, web_token, request, secret, verifier, _ = self.start()
        sessions.cancel_desktop_handoff(request, _secret())
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, verifier)[0], "pending"
        )
        sessions.cancel_desktop_handoff(request, secret)
        self.assertFalse(sessions.answer_desktop_handoff(request, True, 7, web_token))

    def test_answer_needs_an_unlocked_web_session_of_that_user(self) -> None:
        sessions, _, web_token, request, *_ = self.start()
        self.assertFalse(sessions.answer_desktop_handoff(request, True, 7, "x" * 43))
        self.assertFalse(sessions.answer_desktop_handoff(request, True, 8, web_token))
        extension = sessions.open_extension(
            VaultKey(os.urandom(32)), 7, None, "Chrome", _device()
        )
        self.assertFalse(sessions.answer_desktop_handoff(request, True, 7, extension))

    def test_expiry_ends_the_request(self) -> None:
        sessions, clock, _, request, secret, verifier, _ = self.start()
        clock.advance(301)
        self.assertEqual(
            sessions.poll_desktop_handoff(request, secret, verifier)[0], "expired"
        )

    def test_ticket_is_single_use_and_lasts_60_seconds(self) -> None:
        sessions, clock, *_ = self.start()
        ticket = sessions.issue_ticket("c" * 22, 7)
        self.assertIsNotNone(sessions.open_window(ticket))
        self.assertIsNone(sessions.open_window(ticket))
        late = sessions.issue_ticket("c" * 22, 7)
        clock.advance(61)
        self.assertIsNone(sessions.open_window(late))

    def test_window_key_outlives_the_ticket_and_belongs_to_its_owner(self) -> None:
        sessions, clock, *_ = self.start()
        key = sessions.open_window(sessions.issue_ticket("c" * 22, 7))
        assert key is not None
        clock.advance(3600)
        self.assertEqual(sessions.window_connection(key, 7), "c" * 22)
        self.assertIsNone(sessions.window_connection(key, 8))
        newer = sessions.open_window(sessions.issue_ticket("c" * 22, 7))
        assert newer is not None
        with self.assertRaises(ConnectionRevoked):
            sessions.window_connection(key, 7)
        sessions.window_connection(newer, 7)

    def test_revoke_connection_ends_sessions_tickets_and_windows(self) -> None:
        sessions, *_ = self.start()
        key = VaultKey(os.urandom(32))
        bound = sessions.open(key, 7, None, "c" * 22)
        other = sessions.open(key, 7, None, "d" * 22)
        ticket = sessions.issue_ticket("c" * 22, 7)
        window = sessions.open_window(sessions.issue_ticket("c" * 22, 7))
        assert window is not None
        sessions.revoke_connection("c" * 22)
        with self.assertRaises(SessionRequired):
            sessions.resolve(bound)
        sessions.resolve(other)
        self.assertIsNone(sessions.open_window(ticket))
        with self.assertRaises(ConnectionRevoked):
            sessions.window_connection(window, 7)


class ConnectionTests(unittest.IsolatedAsyncioTestCase):
    admin_password = "test-only-admin-password"
    member_password = "test-only-member-password"

    async def asyncSetUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmpdir.cleanup)
        self.database = Database(Path(self.tmpdir.name))
        await self.database.prepare()
        self.clock = Clock()
        self.sessions = VaultSessions(idle_timeout_ms=60_000, clock=self.clock)
        async with self.database.transaction() as session:
            auth = AuthCRUD(session, self.sessions)
            bootstrap = await auth.bootstrap("admin", self.admin_password)
            assert bootstrap.session_token is not None
            admin = await auth.context(bootstrap.session_token)
            self.admin_id = admin.user.id
            member = await auth.create_user(
                admin,
                username="member",
                role=UserRole.member,
                temporary_password=self.member_password,
                current_password=None,
            )
            self.member_id = member.id

    async def desktop(self, user_id: int, device_id: str | None = None):
        async with self.database.transaction() as session:
            row, grant = await ConnectionsCRUD(session, self.sessions).create_desktop(
                user_id, "Laptop", device_id or _device()
            )
            return row.id, grant

    async def exchange(self, connection_id: str, grant: str) -> tuple[str, str]:
        async with self.database.transaction() as session:
            return await ConnectionsCRUD(session, self.sessions).exchange_grant(
                connection_id, grant
            )

    async def revoke(self, user_id: int, connection_id: str) -> None:
        async with self.database.transaction() as session:
            await ConnectionsCRUD(session, self.sessions).revoke(user_id, connection_id)

    async def window(self, connection_id: str, grant: str) -> str:
        ticket, _ = await self.exchange(connection_id, grant)
        async with self.database.transaction() as session:
            return ConnectionsCRUD(session, self.sessions).open_window(ticket)

    async def login(
        self, username: str, password: str, window: str | None = None
    ) -> str | None:
        async with self.database.transaction() as session:
            response = await AuthCRUD(session, self.sessions).login(
                username, password, window
            )
            return response.session_token

    async def row(self, connection_id: str) -> ClientConnectionModel:
        async with self.database.transaction(write=False) as session:
            row = await session.get(ClientConnectionModel, connection_id)
        assert row is not None
        return row

    async def test_window_login_binds_the_session_and_needs_the_owner(self) -> None:
        connection_id, grant = await self.desktop(self.admin_id)
        window = await self.window(connection_id, grant)

        self.assertIsNone(await self.login("admin", "wrong-password", window))
        self.assertIsNone(
            await self.login("member", self.member_password, window),
            "another user's name must not use the window key",
        )
        self.assertIsNone(await self.login("nobody", "x", window))

        plain = await self.login("admin", self.admin_password)
        assert plain is not None
        self.assertIsNone(self.sessions.connection_id(plain))

    async def test_every_sign_in_of_a_window_is_bound(self) -> None:
        connection_id, grant = await self.desktop(self.admin_id)
        window = await self.window(connection_id, grant)
        self.clock.advance(300)  # the form stood far longer than the ticket lives
        self.assertIsNone(await self.login("admin", "wrong-password", window))

        first = await self.login("admin", self.admin_password, window)
        assert first is not None
        self.assertEqual(self.sessions.connection_id(first), connection_id)
        self.sessions.revoke(first)  # lock
        second = await self.login("admin", self.admin_password, window)
        assert second is not None
        self.assertEqual(self.sessions.connection_id(second), connection_id)

        await self.revoke(self.admin_id, connection_id)
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(second)
        with self.assertRaises(ConnectionRevoked):
            await self.login("admin", self.admin_password, window)

    async def test_password_change_and_recovery_keep_the_binding(self) -> None:
        connection_id, grant = await self.desktop(self.admin_id)
        window = await self.window(connection_id, grant)
        token = await self.login("admin", self.admin_password, window)
        assert token is not None
        async with self.database.transaction() as session:
            auth = AuthCRUD(session, self.sessions)
            changed = await auth.change_password(
                await auth.context(token), self.admin_password, "Changed-Pass-2026!"
            )
        self.assertEqual(
            self.sessions.connection_id(changed.session_token), connection_id
        )
        assert changed.session_token is not None
        async with self.database.transaction() as session:
            auth = AuthCRUD(session, self.sessions)
            code = await auth.create_recovery_code(
                await auth.context(changed.session_token), "Changed-Pass-2026!"
            )
        async with self.database.transaction() as session:
            recovered = await AuthCRUD(session, self.sessions).recover_password(
                "admin", code.recovery_code, "Recovered-Pass-2026!", window
            )
        self.assertEqual(
            self.sessions.connection_id(recovered.session_token), connection_id
        )
        await self.revoke(self.admin_id, connection_id)
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(recovered.session_token)

    async def test_grant_rotates_and_reuse_revokes(self) -> None:
        connection_id, first = await self.desktop(self.admin_id)
        _, second = await self.exchange(connection_id, first)
        _, third = await self.exchange(connection_id, second)
        self.assertEqual(len({first, second, third}), 3)

        # The response that carried `third` may be lost: `second` works once more.
        await self.exchange(connection_id, second)
        with self.assertRaises(ConnectionRevoked):
            await self.exchange(connection_id, second)
        revoked = await self.row(connection_id)
        self.assertIsNotNone(revoked.revoked_at)
        self.assertIsNone(revoked.grant_digest)
        with self.assertRaises(ConnectionRevoked):
            await self.exchange(connection_id, third)

    async def test_grant_expires_after_90_days_without_use(self) -> None:
        connection_id, grant = await self.desktop(self.admin_id)
        _, fresh = await self.exchange(connection_id, grant)
        expiry = (await self.row(connection_id)).grant_expires_at
        assert expiry is not None
        self.assertGreater(expiry, utc_now() + timedelta(days=89))
        async with self.database.transaction() as session:
            row = await session.get(ClientConnectionModel, connection_id)
            assert row is not None
            row.grant_expires_at = utc_now() - timedelta(seconds=1)
        with self.assertRaises(ConnectionRevoked):
            await self.exchange(connection_id, fresh)

    async def test_rebind_keeps_one_record_and_revoked_gets_a_fresh_one(self) -> None:
        device_id = _device()
        connection_id, grant = await self.desktop(self.admin_id, device_id)
        again, regrant = await self.desktop(self.admin_id, device_id)
        self.assertEqual(again, connection_id)
        self.assertNotEqual(grant, regrant)
        await self.revoke(self.admin_id, connection_id)
        with self.assertRaises(ConnectionRevoked):
            await self.exchange(connection_id, regrant)
        fresh, _ = await self.desktop(self.admin_id, device_id)
        self.assertNotEqual(fresh, connection_id)
        async with self.database.transaction(write=False) as session:
            rows = (await session.scalars(select(ClientConnectionModel))).all()
        self.assertEqual([row.id for row in rows], [fresh])

    async def test_forget_by_grant_revokes_without_rotating(self) -> None:
        connection_id, first = await self.desktop(self.admin_id)
        _, second = await self.exchange(connection_id, first)
        window = await self.window(connection_id, second)
        token = await self.login("admin", self.admin_password, window)
        assert token is not None
        async with self.database.transaction() as session:
            # `second` is the previous grant: still accepted.
            await ConnectionsCRUD(session, self.sessions).revoke_grant(
                connection_id, second
            )
        self.assertIsNotNone((await self.row(connection_id)).revoked_at)
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(token)
        for grant in (second, "x" * 43):
            async with self.database.transaction() as session:
                with self.assertRaises(ConnectionRevoked):
                    await ConnectionsCRUD(session, self.sessions).revoke_grant(
                        connection_id, grant
                    )

    async def test_revoke_ends_a_live_session_at_once(self) -> None:
        connection_id, grant = await self.desktop(self.admin_id)
        window = await self.window(connection_id, grant)
        token = await self.login("admin", self.admin_password, window)
        assert token is not None
        self.sessions.resolve(token)
        await self.revoke(self.admin_id, connection_id)
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(token)

    async def test_list_shows_own_connections_with_state_and_current(self) -> None:
        mine, _ = await self.desktop(self.admin_id)
        theirs, _ = await self.desktop(self.member_id)
        async with self.database.transaction(write=False) as session:
            listed = await ConnectionsCRUD(session, self.sessions).list(
                self.admin_id, mine
            )
        self.assertEqual([item.id for item in listed], [mine])
        self.assertEqual(
            (listed[0].kind, listed[0].state, listed[0].current),
            ("desktop", "password_needed", True),
        )
        async with self.database.transaction() as session:
            crud = ConnectionsCRUD(session, self.sessions)
            with self.assertRaises(NotFound):
                await crud.revoke(self.admin_id, theirs)
            with self.assertRaises(NotFound):
                await crud.rename(self.admin_id, "x" * 22, "name")
            await crud.rename(self.admin_id, mine, "Work")
        self.assertEqual((await self.row(mine)).name, "Work")
        self.assertIsNone((await self.row(theirs)).revoked_at)

    async def test_revoked_records_are_listed_then_removed(self) -> None:
        connection_id, _ = await self.desktop(self.admin_id)
        await self.revoke(self.admin_id, connection_id)
        async with self.database.transaction(write=False) as session:
            listed = await ConnectionsCRUD(session, self.sessions).list(
                self.admin_id, None
            )
        self.assertEqual([item.state for item in listed], ["revoked"])
        async with self.database.transaction() as session:
            row = await session.get(ClientConnectionModel, connection_id)
            assert row is not None
            row.revoked_at = utc_now() - REVOKED_RETENTION - timedelta(seconds=1)
        async with self.database.transaction(write=False) as session:
            expired = await ConnectionsCRUD(session, self.sessions).list(
                self.admin_id, None
            )
        self.assertEqual(expired, [])
        await self.desktop(self.admin_id)
        async with self.database.transaction(write=False) as session:
            rows = (await session.scalars(select(ClientConnectionModel))).all()
        self.assertEqual(len(rows), 1)

    async def test_extension_unlock_needs_approval_again_after_revoke(self) -> None:
        client = _device()

        async def unlock() -> str:
            async with self.database.transaction() as session:
                created = await AuthCRUD(session, self.sessions).login_extension(
                    "admin", self.admin_password, "Firefox", client
                )
            assert created is not None
            return created.session_token

        async def approve() -> None:
            async with self.database.transaction() as session:
                full = await AuthCRUD(session, self.sessions).login(
                    "admin", self.admin_password
                )
                assert full.session_token is not None
                token = self.sessions.open_extension(
                    self.sessions.resolve(full.session_token),
                    self.admin_id,
                    self.sessions.credential_fingerprint(full.session_token),
                    "Firefox",
                    client,
                )
                await ConnectionsCRUD(session, self.sessions).attach_extension(
                    token, "Firefox", client
                )

        with self.assertRaises(ConnectionRevoked):
            await unlock()
        await approve()
        first = await unlock()
        second = await unlock()
        async with self.database.transaction(write=False) as session:
            rows = (await session.scalars(select(ClientConnectionModel))).all()
        self.assertEqual(
            [(row.kind, row.name) for row in rows], [("extension", "Firefox")]
        )
        connection_id = rows[0].id
        self.assertEqual(
            self.sessions.connection_id(second, scope=Scope.EXTENSION), connection_id
        )
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(first, scope=Scope.EXTENSION)

        await self.revoke(self.admin_id, connection_id)
        with self.assertRaises(SessionRequired):
            self.sessions.resolve(second, scope=Scope.EXTENSION)
        self.assertEqual(self.sessions.live_connection_ids(), frozenset())
        with self.assertRaises(ConnectionRevoked):
            await unlock()
        await approve()
        third = await unlock()
        fresh = self.sessions.connection_id(third, scope=Scope.EXTENSION)
        self.assertNotEqual(fresh, connection_id)
        async with self.database.transaction(write=False) as session:
            rows = (await session.scalars(select(ClientConnectionModel))).all()
        self.assertEqual([row.id for row in rows], [fresh])

    async def test_revoke_all_keeps_the_calling_connection(self) -> None:
        keep, _ = await self.desktop(self.admin_id)
        drop, _ = await self.desktop(self.admin_id)
        other, _ = await self.desktop(self.member_id)
        async with self.database.transaction() as session:
            await ConnectionsCRUD(session, self.sessions).revoke_all(
                self.admin_id, keep=keep
            )
        self.assertIsNone((await self.row(keep)).revoked_at)
        self.assertIsNotNone((await self.row(drop)).revoked_at)
        self.assertIsNone((await self.row(other)).revoked_at)

    async def test_admin_reset_and_deactivation_revoke_connections(self) -> None:
        reset, _ = await self.desktop(self.member_id)
        async with self.database.transaction() as session:
            auth = AuthCRUD(session, self.sessions)
            admin = await auth.context(
                (await auth.login("admin", self.admin_password)).session_token or ""
            )
            await auth.reset_password(
                admin, self.member_id, "another-test-only-password", self.admin_password
            )
        self.assertIsNotNone((await self.row(reset)).revoked_at)

        fresh, _ = await self.desktop(self.member_id)
        async with self.database.transaction() as session:
            auth = AuthCRUD(session, self.sessions)
            admin = await auth.context(
                (await auth.login("admin", self.admin_password)).session_token or ""
            )
            await auth.update_user(admin, self.member_id, role=None, active=False)
        self.assertIsNotNone((await self.row(fresh)).revoked_at)


if __name__ == "__main__":
    unittest.main()
