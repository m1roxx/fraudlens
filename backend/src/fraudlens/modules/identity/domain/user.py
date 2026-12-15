from dataclasses import dataclass

from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import Conflict, Invalid


@dataclass(slots=True)
class User:
    id: str
    email: str
    name: str
    organization: str
    role: Role
    password_hash: str

    @staticmethod
    def normalize_email(email: str) -> str:
        return email.strip().lower()

    def as_actor(self) -> Actor:
        return Actor(id=self.id, name=self.name, role=self.role)

    def update_profile(self, *, name: str | None, organization: str | None) -> None:
        if name is not None:
            if not name.strip():
                raise Invalid("The name cannot be empty.")
            self.name = name.strip()
        if organization is not None:
            self.organization = organization.strip()

    def change_role(self, role: Role, *, by: Actor) -> None:
        by.require_admin()
        if by.id == self.id:
            raise Conflict("You cannot change your own role.", code="own_role")
        self.role = role
