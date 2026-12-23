export type AppRoute =
  | 'home'
  | 'login'
  | 'app'
  | 'admin'
  | 'terms'
  | 'privacy'
  | 'delete-account';

export interface ParsedRoute {
  route: AppRoute;
  driverCode: string | null;
  merchOrderId: string | null;
}

function cleanDriverCode(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
  return cleaned || null;
}

/**
 * Parses both `window.location.hash` (`#/home`, `#/login?driver=...`, `#/app`, `#/admin`)
 * and `window.location.search` (`?driver=...`) so QR scan URLs work uniformly.
 */
export function parseHashRoute(): ParsedRoute {
  if (typeof window === 'undefined') {
    return { route: 'home', driverCode: null, merchOrderId: null };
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

  return { route, driverCode, merchOrderId };
}

/**
 * Navigates to a hash route (`#/home`, `#/login`, `#/app`, `#/admin`) with optional query params.
 */
export function navigateHash(
  route: AppRoute,
  params?: { driver?: string | null; merchOrderId?: string | null },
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
      ? 'admin@tarif'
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
