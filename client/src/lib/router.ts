export type AppRoute =
  | 'home'
  | 'login'
  | 'app'
  | 'admin'
  | 'faq'
  | 'contact'
  | 'terms'
  | 'privacy'
  | 'delete-account';

export type AdminRoutePage =
  | 'dashboard'
  | 'campaigns'
  | 'drivers'
  | 'transactions'
  | 'withdrawals'
  | 'refunds'
  | 'users'
  | 'profile'
  | 'settings'
  | 'audit-logs';

const VALID_ADMIN_PAGES = new Set<AdminRoutePage>([
  'dashboard',
  'campaigns',
  'drivers',
  'transactions',
  'withdrawals',
  'refunds',
  'users',
  'profile',
  'settings',
  'audit-logs',
]);

export interface ParsedRoute {
  route: AppRoute;
  adminPage: AdminRoutePage;
  adminPrefix: 'admin@tarif' | 'staff';
  driverCode: string | null;
  merchOrderId: string | null;
}

function cleanDriverCode(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
  return cleaned || null;
}

function parseAdminRoutePageWithPrefix(
  normalizedPath: string,
  prefix: 'admin@tarif' | 'staff',
): AdminRoutePage {
  const sub = normalizedPath
    .slice(prefix.length)
    .replace(/^\/+/, '')
    .split('/')[0];
  if (sub === 'overview') return 'dashboard';
  if (VALID_ADMIN_PAGES.has(sub as AdminRoutePage)) {
    return sub as AdminRoutePage;
  }
  return 'dashboard';
}

/**
 * Parses both `window.location.hash` (`#/home`, `#/login?driver=...`, `#/app`, `#/staff`, `#/admin@tarif`)
 * and `window.location.search` (`?driver=...`) so QR scan URLs work uniformly.
 */
export function parseHashRoute(): ParsedRoute {
  if (typeof window === 'undefined') {
    return {
      route: 'home',
      adminPage: 'dashboard',
      adminPrefix: 'admin@tarif',
      driverCode: null,
      merchOrderId: null,
    };
  }

  const rawHash = window.location.hash || '';
  const withoutHash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const [rawHashPath, rawHashQuery = ''] = withoutHash.split('?');

  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(rawHashQuery);

  const rawPath = rawHashPath || window.location.pathname;
  const normalizedPath = rawPath.replace(/^\/+|\/+$/g, '').toLowerCase();
  const pathDriverMatch = rawPath
    .replace(/^\/+|\/+$/g, '')
    .match(/^driver\/([^/]+)$/i);

  const driverCode = cleanDriverCode(
    hashParams.get('driver') ||
      hashParams.get('driverCode') ||
      searchParams.get('driver') ||
      searchParams.get('driverCode') ||
      (pathDriverMatch ? pathDriverMatch[1] : null),
  );

  const merchOrderId =
    hashParams.get('merchOrderId') ||
    hashParams.get('orderId') ||
    searchParams.get('merchOrderId') ||
    searchParams.get('orderId') ||
    null;

  let route: AppRoute = 'home';
  let adminPage: AdminRoutePage = 'dashboard';
  let adminPrefix: 'admin@tarif' | 'staff' = 'admin@tarif';
  if (normalizedPath === 'login') {
    route = 'login';
  } else if (
    normalizedPath === 'app' ||
    normalizedPath === 'passenger' ||
    normalizedPath === 'join' ||
    normalizedPath.startsWith('driver')
  ) {
    route = 'app';
  } else if (
    normalizedPath === 'admin@tarif' ||
    normalizedPath.startsWith('admin@tarif/')
  ) {
    route = 'admin';
    adminPrefix = 'admin@tarif';
    adminPage = parseAdminRoutePageWithPrefix(normalizedPath, 'admin@tarif');
  } else if (
    normalizedPath === 'staff' ||
    normalizedPath.startsWith('staff/')
  ) {
    route = 'admin';
    adminPrefix = 'staff';
    adminPage = parseAdminRoutePageWithPrefix(normalizedPath, 'staff');
  } else if (
    normalizedPath === 'faq' ||
    normalizedPath === 'support'
  ) {
    route = 'faq';
  } else if (normalizedPath === 'contact') {
    route = 'contact';
  } else if (
    normalizedPath === 'policy/terms' ||
    normalizedPath === 'terms'
  ) {
    route = 'terms';
  } else if (
    normalizedPath === 'policy/privacy' ||
    normalizedPath === 'privacy'
  ) {
    route = 'privacy';
  } else if (
    normalizedPath === 'policy/delete-account' ||
    normalizedPath === 'delete-account'
  ) {
    route = 'delete-account';
  } else {
    route = 'home';
  }

  return { route, adminPage, adminPrefix, driverCode, merchOrderId };
}

/**
 * Navigates to a hash route (`#/home`, `#/login`, `#/app`, `#/staff/dashboard`, `#/admin@tarif/dashboard`) with optional query params.
 */
export function navigateHash(
  route: AppRoute,
  params?: {
    driver?: string | null;
    merchOrderId?: string | null;
    adminPage?: AdminRoutePage;
    adminPrefix?: 'admin@tarif' | 'staff';
  },
  replace = false,
): void {
  if (typeof window === 'undefined') return;
  const qs = new URLSearchParams();
  if (params?.driver) {
    qs.set('driver', params.driver);
  }
  if (params?.merchOrderId) {
    qs.set('merchOrderId', params.merchOrderId);
  }
  const routeSegment =
    route === 'admin'
      ? `${params?.adminPrefix ?? 'admin@tarif'}/${params?.adminPage ?? 'dashboard'}`
      : route === 'terms'
        ? 'policy/terms'
        : route === 'privacy'
          ? 'policy/privacy'
          : route;
  const query = qs.toString();
  const nextHash = `#/${routeSegment}${query ? `?${query}` : ''}`;

  const cleanPath = window.location.pathname.replace(/\/{2,}/g, '/') || '/';
  const cleanSearch = new URLSearchParams(window.location.search);
  let searchChanged = false;
  for (const key of ['driver', 'driverCode', 'merchOrderId', 'orderId']) {
    if (cleanSearch.has(key)) {
      cleanSearch.delete(key);
      searchChanged = true;
    }
  }
  const remainingQuery = cleanSearch.toString();
  const base = `${cleanPath}${remainingQuery ? `?${remainingQuery}` : ''}`;

  if (replace || searchChanged) {
    const nextUrl = `${base}${nextHash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  } else if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}
