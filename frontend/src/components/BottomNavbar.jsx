import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const BottomNavbar = () => {
  const navigate = useNavigate();
  const location = useLocation();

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
    } catch (_) {}
  };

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

  const isActive = (path) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  const isRoyalHome = location.pathname === '/';

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden [transform:translate3d(0,0,0)]"
      style={{
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        WebkitTransform: 'translate3d(0,0,0)',
      }}
    >
      {/* Backplate */}
      <div className={`absolute inset-0 pointer-events-none ${isRoyalHome ? 'bg-[#0d1017]' : 'bg-white'}`} />
      <div
        className={`relative rounded-2xl shadow-lg flex items-end justify-around px-1 pt-1.5 min-h-[62px] ${
          isRoyalHome
            ? 'bg-[#151a24] border border-white/[0.08]'
            : 'bg-white border-2 border-gray-300'
        }`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}
      >
        {navItems.map((item) => {
          const active = isActive(item.path);
          const isCenter = item.isCenter;

          if (isCenter) {
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.path === '/' && location.pathname === '/') {
                    scrollToTop();
                    return;
                  }
                  navigate(item.path);
                }}
                className="flex flex-col items-center justify-center -mt-6 relative z-10 active:scale-90 transition-transform duration-150 touch-manipulation"
              >
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
                    isRoyalHome
                      ? active
                        ? 'bg-amber-500 text-slate-950 ring-2 ring-[#151a24] scale-105'
                        : 'bg-[#1c2230] border border-white/10 text-slate-300'
                      : active
                        ? 'bg-[#1B3150] ring-2 ring-[#1B3150]/40 ring-offset-2 ring-offset-white scale-105'
                        : 'bg-gray-50 border-2 border-gray-300'
                  }`}
                >
                  <div
                    className={`transition-all duration-200 ${
                      isRoyalHome
                        ? ''
                        : active
                          ? 'brightness-0 invert'
                          : 'brightness-0 opacity-40'
                    }`}
                  >
                    {item.icon}
                  </div>
                </div>
                <span
                  className={`text-[10px] sm:text-xs leading-tight text-center whitespace-normal max-w-[64px] font-bold mt-1 transition-colors duration-200 ${
                    isRoyalHome
                      ? active
                        ? 'text-amber-300'
                        : 'text-slate-400'
                      : active
                        ? 'text-[#1B3150]'
                        : 'text-gray-600'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.path === '/' && location.pathname === '/') {
                  scrollToTop();
                  return;
                }
                navigate(item.path);
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 px-2 py-2 rounded-xl min-w-[56px] active:scale-95 transition-all duration-150 touch-manipulation"
            >
              <div
                className={`transition-all duration-200 ${
                  isRoyalHome
                    ? active
                      ? 'scale-110 text-amber-300'
                      : 'scale-100 text-slate-400'
                    : active
                      ? 'scale-110 brightness-0 opacity-60'
                      : 'scale-100 brightness-0 opacity-40'
                }`}
              >
                {item.icon}
              </div>
              <div className="h-1.5 w-full flex items-center justify-center">
                {active && (
                  <div
                    className={`w-1.5 h-1.5 rounded-full shadow-md mx-auto ${
                      isRoyalHome ? 'bg-amber-400' : 'bg-[#1B3150]'
                    }`}
                  />
                )}
              </div>
              <span
                className={`text-[10px] sm:text-xs leading-tight text-center whitespace-normal max-w-[64px] font-bold transition-colors duration-200 ${
                  isRoyalHome
                    ? active
                      ? 'text-amber-300'
                      : 'text-slate-400'
                    : active
                      ? 'text-[#1B3150]'
                      : 'text-gray-600'
                }`}
              >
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
