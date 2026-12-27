from dataclasses import dataclass
from enum import StrEnum

from fraudlens.shared.domain.errors import Forbidden


class Role(StrEnum):
    ANALYST = "analyst"
    MANAGER = "manager"
    ADMIN = "admin"


@dataclass(frozen=True, slots=True)
class Actor:
    """The authenticated user on whose behalf a use case runs."""

    id: str
    name: str
    role: Role

    @property
    def is_admin(self) -> bool:
        return self.role is Role.ADMIN

    @property
    def is_manager(self) -> bool:
        return self.role is Role.MANAGER

    def require(self, *roles: Role) -> None:
        """Refuses a role that has no access to this part of the service at all."""
        if self.role not in roles:
            raise Forbidden("Your role does not allow this.")

    def require_admin(self) -> None:
        if not self.is_admin:
            raise Forbidden("Only an administrator can do this.")
