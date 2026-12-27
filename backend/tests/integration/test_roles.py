"""Every operation of the contract called with every role, compared with its ``x-roles``."""

from typing import Any

import pytest
from httpx import AsyncClient

from tests.integration.conftest import CONTRACT, assert_error, sign_in

ACCOUNTS = {
    "analyst": "researcher@fraudlens.dev",
    "manager": "manager@fraudlens.dev",
    "admin": "admin@fraudlens.dev",
}
# Bodies that pass the schema, so that a refusal comes from the role and not from the validation.
BODIES: dict[str, dict[str, Any]] = {
    "updateMe": {"json": {}},
    "updateUserRole": {"json": {"role": "analyst"}},
    "reviewCall": {"json": {"label": "fraud"}},
    "assignCall": {"json": {"assigneeId": None}},
    "submitAnalysis": {"files": {"file": ("call.wav", b"RIFF", "audio/wav")}},
}
OPERATIONS = [
    (method, path, operation)
    for path, item in CONTRACT["paths"].items()
    for method, operation in item.items()
    if operation["operationId"] != "login"
]


@pytest.mark.parametrize("role", ACCOUNTS)
async def test_operations_are_open_to_the_roles_of_the_contract(anonymous: AsyncClient, role: str) -> None:
    await sign_in(anonymous, ACCOUNTS[role])
    for method, path, operation in OPERATIONS:
        name = operation["operationId"]
        for parameter in ("callId", "userId", "analysisId"):
            path = path.replace(f"{{{parameter}}}", "missing")
        response = await anonymous.request(method, path, **BODIES.get(name, {}))
        if role in operation.get("x-roles", ACCOUNTS):
            # The ids do not exist, so an open operation answers 404 or succeeds.
            assert response.status_code in (200, 202, 204, 404), f"{role} {name}: {response.text}"
        else:
            assert_error(response, 403, "forbidden")


async def test_no_operation_but_the_login_is_open_without_a_token(anonymous: AsyncClient) -> None:
    for method, path, operation in OPERATIONS:
        response = await anonymous.request(method, path, **BODIES.get(operation["operationId"], {}))
        assert_error(response, 401, "unauthorized")
