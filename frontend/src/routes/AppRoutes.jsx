import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useHeartbeat } from '../hooks/useHeartbeat';
import { usePlayerWalletSocketSync } from '../hooks/usePlayerWalletSocketSync';
import AppHeader from '../components/AppHeader';
import BottomNavbar from '../components/BottomNavbar';
import Home from '../pages/Home';
import Login from '../pages/Login';
import Signup from '../pages/Signup';
import { API_BASE_URL } from '../config/api';
import { clearCurrentUser, getCurrentUser, setCurrentUser } from '../session/userSession';

const BidOptions = lazy(() => import('../pages/BidOptions'));
const GameBid = lazy(() => import('../pages/GameBid/index'));
const Bank = lazy(() => import('../pages/Bank'));
const Funds = lazy(() => import('../pages/Funds'));
const Download = lazy(() => import('../pages/Download'));
const Passbook = lazy(() => import('../pages/Passbook'));
const SupportLanding = lazy(() => import('../pages/Support/SupportLanding'));
const SupportNew = lazy(() => import('../pages/Support/SupportNew'));
const SupportStatus = lazy(() => import('../pages/Support/SupportStatus'));
const Bids = lazy(() => import('../pages/Bids'));
const Profile = lazy(() => import('../pages/Profile'));
const BetHistory = lazy(() => import('../pages/BetHistory'));
const MarketResultHistory = lazy(() => import('../pages/MarketResultHistory'));
const TopWinners = lazy(() => import('../pages/TopWinners'));
const GameRate = lazy(() => import('../pages/GameRate'));
const LotteryDashboard = lazy(() => import('../components/lottery/2d-lottery/LotteryDashboard'));
const ThreeDGame = lazy(() => import('../components/lottery/3d-lottery/ThreeDGame'));
const LotteryQuizPage = lazy(() => import('../pages/LotteryQuizPage'));
const ThreeDQuizPage = lazy(() => import('../pages/ThreeDQuizPage'));
const GamesHub = lazy(() => import('../pages/GamesHub'));
const GameLaunchEmbed = lazy(() => import('../pages/GameLaunchEmbed'));
const ZoomTestPage = lazy(() => import('../pages/ZoomTestPage'));

const RouteLoader = () => (
  <div className="flex min-h-[50vh] items-center justify-center bg-[#0d1017] text-xs font-semibold text-slate-400">
    Loading...
  </div>
);

// Scroll to top on route change
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const prevPathRef = useRef(null);

  useEffect(() => {
    // Store previous pathname for "Back" buttons that shouldn't step through in-page state.
    try {
      if (prevPathRef.current) {
        sessionStorage.setItem('prevPathname', prevPathRef.current);
      }
    } catch {
      // ignore sessionStorage error
    }
    prevPathRef.current = pathname;

    // Use requestAnimationFrame to ensure DOM has updated, then scroll
    const scrollToTop = () => {
      // Scroll window and document elements
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
      
      // Scroll any scrollable containers (with a small delay to catch dynamically rendered ones)
      setTimeout(() => {
        const scrollableElements = document.querySelectorAll('[class*="overflow-y-auto"], [class*="overflow-y-scroll"], [class*="overflow-auto"]');
        scrollableElements.forEach((el) => {
          if (el.scrollTop > 0) {
            el.scrollTop = 0;
          }
        });
      }, 10);
    };

    // Immediate scroll
    scrollToTop();
    
    // Also scroll after a short delay to catch any late-rendering containers
    const timer = setTimeout(scrollToTop, 50);

    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
};
// Only /login is accessible without being logged in; all other routes redirect to login
const PUBLIC_PATHS = ['/login', '/signup'];

const Layout = ({ children }) => {
  const location = useLocation();
  const isTwoDGamePage = location.pathname === '/lottery';
  const isThreeDGamePage = location.pathname === '/lottery/3d';
  const isLotteryQuizPage = location.pathname === '/lottery/quiz';
  const isThreeDQuizPage = location.pathname === '/lottery/3d/quiz';
  const isGamePlayPage = location.pathname.startsWith('/games/play/');
  const isLotteryFullScreenPage = isTwoDGamePage || isThreeDGamePage || isLotteryQuizPage || isThreeDQuizPage || isGamePlayPage;
  const isZoomTestPage = location.pathname === '/zoom-test';
  const isIOSDevice = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const [hasUser, setHasUser] = useState(null);
  const isLoginPage = location.pathname === '/login' || location.pathname === '/signup';
  const isHomePage = location.pathname === '/';
  const [showPortraitPrompt, setShowPortraitPrompt] = useState(false);

  usePlayerWalletSocketSync(
    Boolean(hasUser && !isLotteryFullScreenPage && !isLoginPage && !isZoomTestPage),
  );

  useEffect(() => {
    const bg = '#0d1017';
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
  }, [isHomePage]);

  useEffect(() => {
    const viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) return undefined;

    const zoomEnabledContent =
      'width=device-width, initial-scale=1.0, maximum-scale=10.0, user-scalable=yes';
    const zoomDisabledContent =
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';

    const applyViewport = () => {
      const isLottery2d3d = isTwoDGamePage || isThreeDGamePage || isLotteryQuizPage || isThreeDQuizPage;
      const bodyEl = document.body;
      if (bodyEl) bodyEl.classList.remove('lottery-mobile-zoom-enabled');
      if (isLottery2d3d) {
        viewportMeta.setAttribute('content', zoomDisabledContent);
        return;
      }
      viewportMeta.setAttribute('content', zoomEnabledContent);
    };

    applyViewport();

    const onFs = () => applyViewport();
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    document.addEventListener('mozfullscreenchange', onFs);
    document.addEventListener('MSFullscreenChange', onFs);

    const onViewportHint = () => applyViewport();
    window.addEventListener('orientationchange', onViewportHint);

    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      document.removeEventListener('mozfullscreenchange', onFs);
      document.removeEventListener('MSFullscreenChange', onFs);
      window.removeEventListener('orientationchange', onViewportHint);
      document.body?.classList.remove('lottery-mobile-zoom-enabled');
      viewportMeta.setAttribute('content', zoomEnabledContent);
    };
  }, [isTwoDGamePage, isThreeDGamePage, isLotteryQuizPage, isThreeDQuizPage]);

  useEffect(() => {
    const isDebugRoute = isLotteryFullScreenPage || isZoomTestPage;
    if (!isDebugRoute) return undefined;
    const logState = () => {
      const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content');
      const htmlTouch = getComputedStyle(document.documentElement).touchAction;
      const bodyTouch = getComputedStyle(document.body).touchAction;
      const rootOverflow = getComputedStyle(document.getElementById('root')).overflow;
      const visualViewportScale = window.visualViewport?.scale;
      console.log({
        viewport,
        htmlTouch,
        bodyTouch,
        rootOverflow,
        visualViewportScale,
      });
    };
    const onPinchTouchMove = (e) => {
      if (e.touches?.length >= 2) {
        console.log('PINCH DETECTED');
      }
    };
    logState();
    window.visualViewport?.addEventListener('resize', logState);
    window.addEventListener('touchmove', onPinchTouchMove, { passive: true });
    return () => {
      window.visualViewport?.removeEventListener('resize', logState);
      window.removeEventListener('touchmove', onPinchTouchMove);
    };
  }, [isLotteryFullScreenPage, isZoomTestPage]);

  useEffect(() => {
    if (!isLotteryFullScreenPage || !isIOSDevice) return undefined;
    const exitAnyFullscreen = async () => {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore browser policy failures.
      }
    };
    exitAnyFullscreen();
    document.addEventListener('fullscreenchange', exitAnyFullscreen);
    document.addEventListener('webkitfullscreenchange', exitAnyFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', exitAnyFullscreen);
      document.removeEventListener('webkitfullscreenchange', exitAnyFullscreen);
    };
  }, [isIOSDevice, isLotteryFullScreenPage]);

  useEffect(() => {
    const check = async () => {
      const isPublicNow = PUBLIC_PATHS.includes(location.pathname);
      if (isPublicNow) {
        const user = getCurrentUser();
        setHasUser(!!(user && (user.id || user._id)));
        return;
      }

      // Partner embedded games should still be playable even if /users/me is temporarily unreachable.
      // We already authenticated the launch request earlier (via /games/launch/:gameCode).
      if (isGamePlayPage) {
        const user = getCurrentUser();
        setHasUser(!!(user && (user.id || user._id)));
        return;
      }

      const user = getCurrentUser();
      if (user && (user.id || user._id)) {
        setHasUser(true);
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/users/me`, { credentials: 'include' });
        const data = await res.json();
        if (res.ok && data?.success && data?.data) {
          const existingUser = getCurrentUser() || {};
          setCurrentUser({
            ...existingUser,
            ...data.data,
            token: existingUser?.token || 'cookie-auth',
          }, { emitEvent: false });
          setHasUser(true);
          return;
        }
      } catch {
        // ignore network check error and mark as logged out
      }
      clearCurrentUser({ emitEvent: false });
      setHasUser(false);
    };

    check();
    window.addEventListener('userLogin', check);
    window.addEventListener('userLogout', check);
    return () => {
      window.removeEventListener('userLogin', check);
      window.removeEventListener('userLogout', check);
    };
  }, [isGamePlayPage, location.pathname]);

  useEffect(() => {
    if (isLotteryFullScreenPage) return;
    const releaseFullscreenAndRotatePortrait = async () => {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore if browser blocks fullscreen exit.
      }

      try {
        if (window.screen?.orientation?.unlock) {
          window.screen.orientation.unlock();
        }
        if (window.screen?.orientation?.lock) {
          await window.screen.orientation.lock('portrait');
        }
      } catch {
        // Not supported on all mobile browsers/devices.
      }
    };
    releaseFullscreenAndRotatePortrait();
  }, [isLotteryFullScreenPage, location.pathname]);

  useEffect(() => {
    const checkPortraitNeed = () => {
      const isMobile = window.innerWidth <= 900;
      const isLandscape = window.innerWidth > window.innerHeight;
      setShowPortraitPrompt(!isLotteryFullScreenPage && !isLoginPage && isMobile && isLandscape);
    };
    checkPortraitNeed();
    window.addEventListener('resize', checkPortraitNeed);
    window.addEventListener('orientationchange', checkPortraitNeed);
    return () => {
      window.removeEventListener('resize', checkPortraitNeed);
      window.removeEventListener('orientationchange', checkPortraitNeed);
    };
  }, [isLoginPage, isLotteryFullScreenPage, location.pathname]);

  const handleRotatePortrait = async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen exit error
    }

    try {
      if (window.screen?.orientation?.unlock) {
        window.screen.orientation.unlock();
      }
      if (window.screen?.orientation?.lock) {
        await window.screen.orientation.lock('portrait');
      }
    } catch {
      // Some browsers require manual device rotation.
    }
  };

  const portraitPromptOverlay = showPortraitPrompt ? (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#121722] p-5 text-center text-white shadow-2xl">
        <h3 className="mb-1.5 text-base font-extrabold text-amber-400">Rotate Screen</h3>
        <p className="mb-4 text-xs text-slate-300">
          This screen works best in portrait mode. Please rotate your phone vertically.
        </p>
        <button
          type="button"
          onClick={handleRotatePortrait}
          className="h-10 w-full rounded-xl bg-amber-500 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors"
        >
          Switch to Portrait
        </button>
      </div>
    </div>
  ) : null;

  // Unauthenticated: redirect to login (first visit or after logout)
  const isPublicPath = PUBLIC_PATHS.includes(location.pathname);
  if (hasUser === null) {
    return null;
  }
  if (!hasUser && !isPublicPath) {
    return <Navigate to="/login" replace />;
  }

  if (isLoginPage) {
    return (
      <>
        {children}
        {portraitPromptOverlay}
      </>
    );
  }

  if (isZoomTestPage) {
    return <>{children}</>;
  }

  // Lottery / embedded partner game: full-screen, no header or navbar
  if (isLotteryFullScreenPage) {
    return <>{children}</>;
  }

  // Same header (logoipsum, Download App, bell) for all pages - mobile-style
  if (isHomePage) {
    return (
      <div className="min-h-screen min-h-ios-screen bg-[#0d1017] w-full">
        <AppHeader />
        <div>
          {children}
        </div>
        <BottomNavbar />
        {portraitPromptOverlay}
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-ios-screen pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pb-8 w-full max-w-full overflow-x-hidden bg-[#0d1017] text-white">
      <AppHeader />
      <div className="pt-[var(--app-header-height,56px)]">
        {children}
      </div>
      <BottomNavbar />
      {portraitPromptOverlay}
    </div>
  );
};

const AppRoutes = () => {
  useHeartbeat();
  return (
    <Router>
      <ScrollToTop />
      <Layout>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/bidoptions" element={<BidOptions />} />
            <Route path="/game-bid" element={<GameBid />} />
            <Route path="/bank" element={<Bank />} />
            <Route path="/funds" element={<Funds />} />
            <Route path="/download" element={<Download />} />
            <Route path="/passbook" element={<Passbook />} />
            <Route path="/support" element={<SupportLanding />} />
            <Route path="/support/new" element={<SupportNew />} />
            <Route path="/support/status" element={<SupportStatus />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/bids" element={<Bids />} />
            <Route path="/bet-history" element={<BetHistory />} />
            <Route path="/market-result-history" element={<MarketResultHistory />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/top-winners" element={<TopWinners />} />
            <Route path="/game-rate" element={<GameRate />} />
            <Route path="/games" element={<GamesHub />} />
            <Route path="/games/play/:gameCode" element={<GameLaunchEmbed />} />
            <Route path="/lottery" element={<LotteryDashboard />} />
            <Route path="/lottery/quiz" element={<LotteryQuizPage />} />
            <Route path="/lottery/3d/quiz" element={<ThreeDQuizPage />} />
            <Route path="/lottery/3d" element={<ThreeDGame />} />
            <Route path="/zoom-test" element={<ZoomTestPage />} />
          </Routes>
        </Suspense>
      </Layout>
    </Router>
  );
};

export default AppRoutes;

