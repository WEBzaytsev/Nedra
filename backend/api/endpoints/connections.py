from fastapi import APIRouter

from api.endpoints.deps import AuthContextDep, ConnectionsCRUDDep, VaultSessionsDep
from schemas import ConnectionInfo, ConnectionRename, SimpleDetailSchema

router = APIRouter(tags=["connections"])


@router.get("", response_model=list[ConnectionInfo])
async def list_connections(
    context: AuthContextDep, crud: ConnectionsCRUDDep, vault_sessions: VaultSessionsDep
) -> list[ConnectionInfo]:
    return await crud.list(context.user.id, vault_sessions.connection_id(context.token))


@router.patch("/{connection_id}", response_model=SimpleDetailSchema)
async def rename_connection(
    connection_id: str,
    body: ConnectionRename,
    context: AuthContextDep,
    crud: ConnectionsCRUDDep,
) -> SimpleDetailSchema:
    await crud.rename(context.user.id, connection_id, body.name)
    return SimpleDetailSchema(detail="Connection renamed.")


@router.delete("/{connection_id}", response_model=SimpleDetailSchema)
async def revoke_connection(
    connection_id: str, context: AuthContextDep, crud: ConnectionsCRUDDep
) -> SimpleDetailSchema:
    await crud.revoke(context.user.id, connection_id)
    return SimpleDetailSchema(detail="Connection revoked.")


@router.delete("", response_model=SimpleDetailSchema)
async def revoke_other_connections(
    context: AuthContextDep, crud: ConnectionsCRUDDep, vault_sessions: VaultSessionsDep
) -> SimpleDetailSchema:
    await crud.revoke_all(
        context.user.id, keep=vault_sessions.connection_id(context.token)
    )
    return SimpleDetailSchema(detail="Other connections revoked.")
