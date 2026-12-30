'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { AppSidebar, type AppSidebarGroup, type AppSidebarItem } from '@bengo-hub/shared-ui-lib/navigation';
import { useTenantBranding } from '@/providers/tenant-branding-provider';
import { useAuthStore } from '@/store/auth';
import { TenantFilter } from '@/components/tenant-filter';
import { useNavRoutes, type NavRoute } from '@/components/nav-routes';

interface SidebarProps {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}

export function Sidebar({ open = false, onOpenChange }: SidebarProps) {
    const pathname = usePathname();
    const { dashboard, tenantRoutes, platformRoutes, showTenantRoutes, isPlatformOwner } = useNavRoutes();
    const { tenant } = useTenantBranding();
    const user = useAuthStore((s) => s.user);
    const logout = useAuthStore((s) => s.logout);
    const { resolvedTheme, setTheme } = useTheme();

    // Unfinished areas: platform owners can still open them for testing (with a "Soon" chip),
    // tenants see them greyed out and cannot.
    const toItem = (route: NavRoute): AppSidebarItem => ({
        key: route.key,
        href: route.href,
        label: route.label,
        icon: route.icon,
        exact: route.href === '/',
        soon: route.comingSoon && !isPlatformOwner,
        badge: route.comingSoon && isPlatformOwner ? 'Soon' : undefined,
    });
    const pick = (routes: NavRoute[], keys: string[]) =>
        keys.map((k) => routes.find((r) => r.key === k)).filter((r): r is NavRoute => !!r).map(toItem);

    const groups: AppSidebarGroup[] = [
        { key: 'overview', label: 'Overview', collapsible: false, items: [toItem(dashboard)] },
        { key: 'subscription', label: 'Subscription', hidden: !showTenantRoutes, items: pick(tenantRoutes, ['plans', 'usage', 'billing', 'agreement']) },
        { key: 'services', label: 'Services', hidden: !showTenantRoutes, items: pick(tenantRoutes, ['email', 'partner']) },
        { key: 'workspace', label: 'Workspace', hidden: !showTenantRoutes, items: pick(tenantRoutes, ['settings']) },
        {
            key: 'platform',
            label: 'Platform admin',
            hidden: !isPlatformOwner,
            items: pick(platformRoutes, ['tenants', 'subscriptions', 'licenses', 'configs']),
        },
        {
            key: 'platform-billing',
            label: 'Platform billing',
            hidden: !isPlatformOwner,
            items: pick(platformRoutes, ['service-charges', 'support', 'agreements', 'coupons']),
        },
    ];

    const tenantName = tenant?.orgName || tenant?.name || 'Codevertex';
    const userName = user?.fullName || user?.email?.split('@')[0] || null;

    return (
        <AppSidebar
            id="app-sidebar"
            brand={{
                name: tenantName,
                logoUrl: tenant?.logoUrl ?? null,
                href: '/',
                badge: isPlatformOwner ? 'Platform' : user?.roles?.[0],
            }}
            headerExtra={
                isPlatformOwner ? (
                    <div className="grid gap-2">
                        {/* The header hides the tenant switcher below md, so it lives in the drawer there. */}
                        <TenantFilter className="md:hidden" />
                        {!showTenantRoutes && (
                            <p className="px-1 text-[11px] italic leading-relaxed text-muted-foreground">
                                Select a tenant to view Plans, Usage, Billing and Settings.
                            </p>
                        )}
                    </div>
                ) : undefined
            }
            groups={groups}
            pathname={pathname}
            LinkComponent={Link}
            user={user ? { name: userName, email: user.email } : null}
            onSignOut={() => void logout()}
            theme={{
                isDark: resolvedTheme === 'dark',
                onToggle: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
            }}
            mobileOpen={open}
            onMobileOpenChange={onOpenChange}
        />
    );
}
