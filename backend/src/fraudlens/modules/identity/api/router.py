from fastapi import APIRouter

from fraudlens.modules.identity.api.schemas import LoginIn, LoginOut, UserOut, UserRoleUpdateIn, UserUpdateIn
from fraudlens.modules.identity.application.login import Login
from fraudlens.modules.identity.application.manage_users import ChangeUserRole, ListUsers
from fraudlens.modules.identity.application.profile import GetProfile, UpdateProfile
from fraudlens.shared.api.auth import CurrentActor


def build_router(
    *,
    login: Login,
    get_profile: GetProfile,
    update_profile: UpdateProfile,
    list_users: ListUsers,
    change_user_role: ChangeUserRole,
) -> APIRouter:
    router = APIRouter()

    @router.post("/auth/login", operation_id="login", tags=["auth"])
    async def login_(body: LoginIn) -> LoginOut:
        session = await login(body.email, body.password)
        return LoginOut(token=session.token, user=UserOut.model_validate(session.user))

    @router.get("/users/me", operation_id="getMe", tags=["users"])
    async def get_me(actor: CurrentActor) -> UserOut:
        return UserOut.model_validate(await get_profile(actor))

    @router.patch("/users/me", operation_id="updateMe", tags=["users"])
    async def update_me(body: UserUpdateIn, actor: CurrentActor) -> UserOut:
        user = await update_profile(actor, name=body.name, organization=body.organization)
        return UserOut.model_validate(user)

    @router.get("/users", operation_id="listUsers", tags=["users"])
    async def list_users_(actor: CurrentActor) -> list[UserOut]:
        return [UserOut.model_validate(user) for user in await list_users(actor)]

    @router.patch("/users/{user_id}", operation_id="updateUserRole", tags=["users"])
    async def update_user_role(user_id: str, body: UserRoleUpdateIn, actor: CurrentActor) -> UserOut:
        return UserOut.model_validate(await change_user_role(actor, user_id, body.role))

    return router
