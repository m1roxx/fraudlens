import {
  BellIcon,
  ChatsTeardropIcon,
  FlaskIcon,
  GearSixIcon,
  PhoneCallIcon,
  SignOutIcon,
  SquaresFourIcon,
  UserSwitchIcon,
  UsersThreeIcon,
  WaveformIcon,
  type Icon,
} from '@phosphor-icons/react';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router';

import { useLogout } from '@/features/logout';
import { NotificationBell } from '@/features/notification-inbox';
import { can, useGetMeQuery, UserAvatar, type Permission } from '@/entities/session';
import { RoleBadge } from '@/entities/user';
import type { Role } from '@/shared/api';
import { routes } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { Logo } from '@/shared/ui/logo';
import { LoadingState } from '@/shared/ui/query-state';

const NAV: { to: string; key: Exclude<keyof typeof routes, 'login'>; Icon: Icon; needs?: Permission }[] = [
  { to: routes.dashboard, key: 'dashboard', Icon: SquaresFourIcon },
  { to: routes.calls, key: 'calls', Icon: PhoneCallIcon, needs: 'calls.read' },
  { to: routes.assignments, key: 'assignments', Icon: UserSwitchIcon, needs: 'calls.assign' },
  { to: routes.analyses, key: 'analyses', Icon: WaveformIcon, needs: 'recordings.analyse' },
  { to: routes.corpus, key: 'corpus', Icon: ChatsTeardropIcon, needs: 'corpus.read' },
  { to: routes.experiments, key: 'experiments', Icon: FlaskIcon, needs: 'experiments.read' },
  { to: routes.notifications, key: 'notifications', Icon: BellIcon },
  { to: routes.users, key: 'users', Icon: UsersThreeIcon, needs: 'users.manage' },
  { to: routes.settings, key: 'settings', Icon: GearSixIcon },
];

/** The links the role may see. The routes and the server check the role again. */
const navFor = (role: Role | undefined) => NAV.filter(({ needs }) => !needs || (role && can(role, needs)));

function UserMenu() {
  const { t } = useTranslation();
  const { data: user } = useGetMeQuery();
  const logout = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label={t('nav.account')}>
          <UserAvatar name={user?.name ?? ''} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {user && (
          <>
            <DropdownMenuLabel>
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-xs font-normal text-muted-foreground">{user.email}</p>
              <p className="mt-1.5">
                <RoleBadge role={user.role} />
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link to={routes.settings}>
            <GearSixIcon />
            {t('nav.settings')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={logout}>
          <SignOutIcon />
          {t('nav.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The shell of every signed-in page: navigation, header and the page itself. */
export function AppLayout() {
  const { t } = useTranslation();
  const { data: user } = useGetMeQuery();
  const nav = navFor(user?.role);

  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      {/* Desktop: a sidebar. */}
      <aside className="hidden w-60 shrink-0 border-r bg-sidebar text-sidebar-foreground lg:block">
        <div className="sticky top-0">
          <div className="flex h-14 items-center gap-2 px-4 font-heading text-lg font-semibold">
            <Logo />
            FraudLens
          </div>
          <nav aria-label={t('nav.main')} className="flex flex-col gap-1 px-2">
            {nav.map(({ to, key, Icon }) => (
              <NavLink
                key={key}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                    isActive
                      ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-4" weight={isActive ? 'fill' : 'duotone'} />
                    {t(`nav.${key}`)}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-background/90 px-4 backdrop-blur">
          <div className="flex items-center gap-2 font-heading text-lg font-semibold lg:hidden">
            <Logo />
            FraudLens
          </div>
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        {/* The bottom padding keeps the last content above the tab bar on phones and tablets. */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6">
          <Suspense fallback={<LoadingState label={t('common.loading')} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {/* Phones and tablets: a tab bar within reach of the thumb. */}
      <nav
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-30 grid border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
      >
        {nav.map(({ to, key, Icon }) => (
          <NavLink
            key={key}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-w-0 flex-col items-center gap-1 px-0.5 py-2 text-[10px] leading-none transition-colors sm:text-xs',
                isActive ? 'text-foreground' : 'text-muted-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-5" weight={isActive ? 'fill' : 'duotone'} />
                <span className="max-w-full truncate">{t(`nav.${key}`)}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
