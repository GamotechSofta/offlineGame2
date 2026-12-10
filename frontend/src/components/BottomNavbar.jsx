import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';

const scrollToTop = () => {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    // Also scroll any scrollable containers (match AppRoutes behavior)
    setTimeout(() => {
      const scrollableElements = document.querySelectorAll(
        '[class*="overflow-y-auto"], [class*="overflow-y-scroll"], [class*="overflow-auto"]'
      );
      scrollableElements.forEach((el) => {
        if (el && typeof el.scrollTop === 'number') el.scrollTop = 0;
      });
    }, 10);
  } catch {
    // ignore scroll errors
  }
};

const BottomNavbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [casinoEnabled, setCasinoEnabled] = useState(() => {
    try {
      const saved = sessionStorage.getItem('og2CasinoEnabled');
      if (saved === 'false') return false;
    } catch {
      // ignore storage error
    }
    return true;
  });

  useEffect(() => {
    let active = true;
    const syncVisibility = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/games/settings`);
        const json = await res.json().catch(() => ({}));
        if (!active) return;
        if (json?.success && json?.data && typeof json.data.casinoGamesEnabled === 'boolean') {
          const next = json.data.casinoGamesEnabled;
          setCasinoEnabled(next);
          try {
            sessionStorage.setItem('og2CasinoEnabled', String(next));
          } catch {
            // ignore storage error
          }
        }
      } catch {
        // keep cached visibility
      }
    };

    const onVisibilityEvent = (e) => {
      if (typeof e?.detail?.enabled === 'boolean') {
        setCasinoEnabled(e.detail.enabled);
      }
    };

    syncVisibility();
    window.addEventListener('casinoVisibilityUpdated', onVisibilityEvent);
    return () => {
      active = false;
      window.removeEventListener('casinoVisibilityUpdated', onVisibilityEvent);
    };
  }, []);

  const navItems = [
    {
      id: 'my-bids',
      label: 'My Bets',
      path: '/bids',
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 7.5A1.5 1.5 0 016 6h12a1.5 1.5 0 011.5 1.5V9a1.5 1.5 0 010 3 1.5 1.5 0 010 3v1.5A1.5 1.5 0 0118 18H6a1.5 1.5 0 01-1.5-1.5V15a1.5 1.5 0 010-3 1.5 1.5 0 010-3V7.5z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 9.75h6M9 14.25h3.75" />
        </svg>
      )
    },
    {
      id: 'games',
      label: 'Games',
      path: '/games',
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5h13.5A2.25 2.25 0 0121 9.75v4.5A2.25 2.25 0 0118.75 16.5H5.25A2.25 2.25 0 013 14.25v-4.5A2.25 2.25 0 015.25 7.5z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 10.5v3M6.75 12h3M15.75 11.25h.008v.008h-.008v-.008zM17.25 12.75h.008v.008h-.008v-.008z" />
        </svg>
      )
    },
    {
      id: 'home',
      label: 'Home',
      path: '/',
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 10.5L12 4.5l8.25 6v8.25a1.5 1.5 0 01-1.5 1.5h-4.5v-5.25a1.5 1.5 0 00-1.5-1.5h-1.5a1.5 1.5 0 00-1.5 1.5v5.25h-4.5a1.5 1.5 0 01-1.5-1.5V10.5z" />
        </svg>
      ),
      isCenter: true
    },
    {
      id: 'funds',
      label: 'Funds',
      path: '/funds',
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 8.5h6M9 11h5.25M9.75 8.5c2.4 0 3.75 1.2 3.75 3 0 1.9-1.55 3.2-3.9 3.2h-.6L13.5 18" />
        </svg>
      )
    },
    {
      id: 'support',
      label: 'Support',
      path: '/support',
      icon: (
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75h6.75M8.625 13.5h4.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 4.5h9A3.75 3.75 0 0120.25 8.25v5.25a3.75 3.75 0 01-3.75 3.75h-4.25l-3.75 2.25v-2.25H7.5a3.75 3.75 0 01-3.75-3.75V8.25A3.75 3.75 0 017.5 4.5z" />
        </svg>
      )
    }
  ];

  const visibleNavItems = casinoEnabled ? navItems : navItems.filter((item) => item.id !== 'games');

  const isActive = (path) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden pointer-events-none [transform:translate3d(0,0,0)]"
      style={{
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.55rem, env(safe-area-inset-bottom, 0px))',
        WebkitTransform: 'translate3d(0,0,0)',
      }}
    >
      <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-around gap-1 rounded-2xl border border-white/[0.1] bg-[#12161f]/95 px-2 py-1.5 backdrop-blur-xl shadow-[0_10px_32px_rgba(0,0,0,0.75)]">
        {visibleNavItems.map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.path === '/' && location.pathname === '/') {
                  scrollToTop();
                  return;
                }
                navigate(item.path);
              }}
              className={`!min-h-0 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 transition-all duration-200 active:scale-95 touch-manipulation ${
                active
                  ? 'border border-amber-400/25 bg-amber-500/10 text-amber-400'
                  : 'border border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="flex h-5 w-5 items-center justify-center [&>svg]:h-5 [&>svg]:w-5">
                {item.icon}
              </div>
              <span className="truncate text-[10px] font-semibold leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavbar;
