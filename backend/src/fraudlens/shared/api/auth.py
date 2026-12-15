from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from fraudlens.shared.application.ports import Authenticator
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import Unauthorized

_bearer = HTTPBearer(auto_error=False)


async def current_actor(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Actor:
    if credentials is None:
        raise Unauthorized("Sign in to continue.")
    # The composition root puts the implementation of the identity module here.
    authenticate: Authenticator = request.app.state.authenticator
    return await authenticate(credentials.credentials)


CurrentActor = Annotated[Actor, Depends(current_actor)]
