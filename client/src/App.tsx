import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { PassengerApp } from './apps/PassengerApp';
import { safeStorageGet, safeStorageSet } from './lib/api';
import { navigateHash, parseHashRoute, type ParsedRoute } from './lib/router';
import { isRunningInsideSuperApp } from './lib/telebirrBridge';
import type { LegalTab } from './pages/LegalDocumentsPage';
import type { Lang, PassengerProfile } from './types';

const AdminApp = lazy(() =>
  import('./apps/AdminApp').then((m) => ({ default: m.AdminApp })),
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const LegalDocumentsPage = lazy(() =>
  import('./pages/LegalDocumentsPage').then((m) => ({
    default: m.LegalDocumentsPage,
  })),
);
const DeleteAccountPage = lazy(() =>
  import('./pages/DeleteAccountPage').then((m) => ({
    default: m.DeleteAccountPage,
  })),
);
const PassengerLoginPage = lazy(() =>
  import('./pages/PassengerLoginPage').then((m) => ({
    default: m.PassengerLoginPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="flex h-dvh items-center justify-center bg-[#F5F8FB]">
      <div
        role="status"
        aria-label="Loading"
        className="h-14 w-14 animate-spin rounded-full border-[5px] border-amber-200 border-t-[#FDB82B]"
      />
    </div>
  );
}

function resolveInitialRoute(): ParsedRoute {
  const parsed = parseHashRoute();

  // If running inside SuperApp container, jump straight to Mini App
  if (isRunningInsideSuperApp() && parsed.route === 'home') {
    return { ...parsed, route: 'app' };
  }

  // When a passenger scans a driver QR code (e.g. ?driver=380058), go directly
  // to the passenger seat selection screen — phone is filled during AddisPay checkout.
  if (parsed.driverCode && parsed.route !== 'admin') {
    return {
      ...parsed,
      route: 'app',
    };
  }

  return parsed;
}

const LANG_KEY = 'tarifpay_lang';

function getInitialLang(): Lang {
  const saved = safeStorageGet(LANG_KEY);
  return saved === 'en' ? 'en' : 'am';
}

export function App() {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [routeState, setRouteState] = useState<ParsedRoute>(resolveInitialRoute);
  const [authedPassenger, setAuthedPassenger] =
    useState<PassengerProfile | null>(null);

  useEffect(() => {
    // Keep `/` and `#/home` rendering the same home page; promote any `?driver=` search
    // parameter cleanly into the hash (`#/app?driver=...`) so it is never duplicated.
    const current = parseHashRoute();
    const searchParams = new URLSearchParams(window.location.search);
    const hasSearchRouteParams =
      searchParams.has('driver') ||
      searchParams.has('driverCode') ||
      searchParams.has('merchOrderId') ||
      searchParams.has('orderId');

    if (routeState.route !== current.route || hasSearchRouteParams) {
      navigateHash(
        routeState.route,
        {
          driver: routeState.driverCode,
          merchOrderId: routeState.merchOrderId,
        },
        true,
      );
    }

    const onHashChange = () => {
      setRouteState(parseHashRoute());
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLang = useCallback((next: Lang) => {
    setLang(next);
    safeStorageSet(LANG_KEY, next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang((l) => {
      const next: Lang = l === 'en' ? 'am' : 'en';
      safeStorageSet(LANG_KEY, next);
      return next;
    });
  }, []);

  const openPassengerApp = useCallback(() => {
    navigateHash('app', { driver: routeState.driverCode });
  }, [routeState.driverCode]);

  const goHome = useCallback(() => {
    navigateHash('home');
  }, []);

  const openLegal = useCallback((tab: LegalTab) => {
    navigateHash(tab);
    window.scrollTo({ top: 0 });
  }, []);

  if (routeState.route === 'admin') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminApp onGoHome={goHome} />
      </Suspense>
    );
  }

  if (routeState.route === 'terms' || routeState.route === 'privacy') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <LegalDocumentsPage
          tab={routeState.route}
          onSelectTab={openLegal}
          onGoHome={goHome}
        />
      </Suspense>
    );
  }

  if (routeState.route === 'delete-account') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <DeleteAccountPage
          lang={lang}
          onToggleLang={toggleLang}
          onGoHome={goHome}
          onOpenPrivacy={() => openLegal('privacy')}
        />
      </Suspense>
    );
  }

  if (routeState.route === 'login') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <PassengerLoginPage
          lang={lang}
          onToggleLang={toggleLang}
          onGoHome={goHome}
          onAuthenticated={(passenger) => {
            setAuthedPassenger(passenger);
            navigateHash('app', { driver: routeState.driverCode });
          }}
        />
      </Suspense>
    );
  }

  if (routeState.route === 'app') {
    return (
      <PassengerApp
        lang={lang}
        initialDriverCode={routeState.driverCode}
        initialOrderId={routeState.merchOrderId}
        initialPassenger={authedPassenger}
        onChangeLang={changeLang}
        onRequireLogin={(driverCode) => {
          navigateHash('login', { driver: driverCode ?? null });
        }}
        onLeaveTrip={() => {
          navigateHash('app');
        }}
        onGoHome={goHome}
      />
    );
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <LandingPage
        lang={lang}
        onToggleLang={toggleLang}
        onOpenApp={openPassengerApp}
        onOpenTerms={() => openLegal('terms')}
        onOpenPrivacy={() => openLegal('privacy')}
        onOpenDeleteAccount={() => {
          navigateHash('delete-account');
          window.scrollTo({ top: 0 });
        }}
      />
    </Suspense>
  );
}

export default App;
