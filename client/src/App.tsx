import { useCallback, useEffect, useState } from 'react';
import { AdminApp } from './apps/AdminApp';
import { PassengerApp } from './apps/PassengerApp';
import { safeStorageGet, safeStorageSet } from './lib/api';
import { navigateHash, parseHashRoute, type ParsedRoute } from './lib/router';
import { isRunningInsideSuperApp } from './lib/telebirrBridge';
import { DeleteAccountPage } from './pages/DeleteAccountPage';
import { LandingPage } from './pages/LandingPage';
import { LegalDocumentsPage, type LegalTab } from './pages/LegalDocumentsPage';
import { PassengerLoginPage } from './pages/PassengerLoginPage';
import type { Lang, PassengerProfile } from './types';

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
    return <AdminApp onGoHome={goHome} />;
  }

  if (routeState.route === 'terms' || routeState.route === 'privacy') {
    return (
      <LegalDocumentsPage
        tab={routeState.route}
        onSelectTab={openLegal}
        onGoHome={goHome}
      />
    );
  }

  if (routeState.route === 'delete-account') {
    return (
      <DeleteAccountPage
        lang={lang}
        onToggleLang={toggleLang}
        onGoHome={goHome}
        onOpenPrivacy={() => openLegal('privacy')}
      />
    );
  }

  if (routeState.route === 'login') {
    return (
      <PassengerLoginPage
        lang={lang}
        onToggleLang={toggleLang}
        onGoHome={goHome}
        onAuthenticated={(passenger) => {
          setAuthedPassenger(passenger);
          navigateHash('app', { driver: routeState.driverCode });
        }}
      />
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
  );
}

export default App;
