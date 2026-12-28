from urllib.parse import quote

from fastapi import APIRouter, Request

from api.endpoints.deps import AuthContextDep, ConnectionsCRUDDep, VaultSessionsDep
from api.rate_limit import limiter, rate
from errors import Forbidden, NotFound
from schemas import (
    DesktopConnectionAnswer,
    DesktopConnectionApproved,
    DesktopConnectionCancel,
    DesktopConnectionDescription,
    DesktopConnectionPoll,
    DesktopConnectionRequest,
    DesktopConnectionStart,
    DesktopConnectionStatus,
    DesktopTicket,
    DesktopTicketRequest,
    DesktopWindow,
    DesktopWindowRequest,
    SimpleDetailSchema,
    VaultLock,
)
from vault_sessions import DESKTOP_HANDOFF_TTL_MS

router = APIRouter(tags=["desktop"])


@router.post("/connections", response_model=DesktopConnectionStart)
@limiter.limit(rate("10/hour"))
async def start_connection(
    request: Request, body: DesktopConnectionRequest, vault_sessions: VaultSessionsDep
) -> DesktopConnectionStart:
    request_id, secret, code = vault_sessions.start_desktop_handoff(
        body.device_name, body.platform, body.device_id, body.challenge
    )
    return DesktopConnectionStart(
        request=request_id,
        secret=secret,
        code=code,
        verification_url=f"/desktop-connect?request={quote(request_id)}",
        expires_in_ms=DESKTOP_HANDOFF_TTL_MS,
    )


@router.get("/connections/{request_id}", response_model=DesktopConnectionDescription)
async def describe_connection(
    request_id: str, context: AuthContextDep, vault_sessions: VaultSessionsDep
) -> DesktopConnectionDescription:
    described = vault_sessions.describe_desktop_handoff(request_id)
    if described is None:
        raise NotFound("Desktop connection request is unavailable.")
    device_name, platform, code = described
    return DesktopConnectionDescription(
        device_name=device_name, platform=platform, code=code
    )


@router.post("/connections/poll", response_model=DesktopConnectionStatus)
@limiter.limit(rate("600/hour"))
async def poll_connection(
    request: Request,
    body: DesktopConnectionPoll,
    vault_sessions: VaultSessionsDep,
    crud: ConnectionsCRUDDep,
) -> DesktopConnectionStatus:
    state, approval = vault_sessions.poll_desktop_handoff(
        body.request, body.secret, body.verifier
    )
    if approval is None:
        return DesktopConnectionStatus(state=state)
    row, grant = await crud.create_desktop(
        approval.user_id, approval.device_name, approval.device_id
    )
    return DesktopConnectionStatus(state=state, connection_id=row.id, grant=grant)


@router.post("/connections/cancel", response_model=VaultLock)
@limiter.limit(rate("600/hour"))
async def cancel_connection(
    request: Request, body: DesktopConnectionCancel, vault_sessions: VaultSessionsDep
) -> VaultLock:
    vault_sessions.cancel_desktop_handoff(body.request, body.secret)
    return VaultLock(locked=True)


@router.post("/connections/answer", response_model=DesktopConnectionApproved)
@limiter.limit(rate("20/hour"))
async def answer_connection(
    request: Request,
    body: DesktopConnectionAnswer,
    context: AuthContextDep,
    vault_sessions: VaultSessionsDep,
) -> DesktopConnectionApproved:
    assert context.token is not None
    if not vault_sessions.answer_desktop_handoff(
        body.request, body.allow, context.user.id, context.token
    ):
        raise Forbidden("Desktop connection request is unavailable.")
    return DesktopConnectionApproved(state="approved" if body.allow else "denied")


@router.post("/connections/ticket", response_model=DesktopTicket)
@limiter.limit(rate("60/hour"))
async def ticket_connection(
    request: Request, body: DesktopTicketRequest, crud: ConnectionsCRUDDep
) -> DesktopTicket:
    ticket, grant = await crud.exchange_grant(body.connection_id, body.grant)
    return DesktopTicket(ticket=ticket, grant=grant)


@router.post("/connections/window", response_model=DesktopWindow)
@limiter.limit(rate("60/hour"))
async def window_connection(
    request: Request, body: DesktopWindowRequest, crud: ConnectionsCRUDDep
) -> DesktopWindow:
    return DesktopWindow(window=crud.open_window(body.ticket))


@router.post("/connections/revoke", response_model=SimpleDetailSchema)
@limiter.limit(rate("60/hour"))
async def revoke_connection(
    request: Request, body: DesktopTicketRequest, crud: ConnectionsCRUDDep
) -> SimpleDetailSchema:
    await crud.revoke_grant(body.connection_id, body.grant)
    return SimpleDetailSchema(detail="Connection revoked.")
