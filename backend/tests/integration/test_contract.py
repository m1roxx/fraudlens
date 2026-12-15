import re

from fraudlens.bootstrap.app import API_PREFIX, create_app
from fraudlens.bootstrap.container import Container
from tests.integration.conftest import CONTRACT

METHODS = {"get", "post", "put", "patch", "delete"}


def operations(
    paths: dict[str, dict[str, dict[str, object]]], prefix: str = ""
) -> set[tuple[str, str, object]]:
    return {
        # The names of path parameters differ (callId / call_id); their positions must not.
        (method, re.sub(r"\{[^}]+\}", "{}", path.removeprefix(prefix)), operation["operationId"])
        for path, item in paths.items()
        for method, operation in item.items()
        if method in METHODS
    }


def test_the_api_has_exactly_the_operations_of_the_contract(container: Container) -> None:
    implemented = operations(create_app(container).openapi()["paths"], prefix=API_PREFIX)
    assert implemented == operations(CONTRACT["paths"])
