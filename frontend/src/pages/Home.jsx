import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import Section1 from '../components/Section1';
import { API_BASE_URL, clearUserSession, getAuthHeaders } from '../config/api';

const GAME_LAUNCH_URL_KEY_PREFIX = 'og2GameEmbedLaunchUrl::';
const GAME_LAUNCH_NAME_KEY_PREFIX = 'og2GameEmbedName::';

const SIDEBAR_PRIMARY = [
  {
    id: 'home',
    label: 'Home',
    path: '/',
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12l4 6-10 12L2 9l4-6z" />
      </svg>
    ),
  },
  {
    id: 'search',
    label: 'Search',
    focusSearch: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="7" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35" />
      </svg>
    ),
  },
];

const SIDEBAR_CATEGORIES = [
  {
    id: 'markets',
    label: 'Markets',
    scrollTo: 'all-markets',
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18M7 16v-4m5 4V8m5 8v-6" />
      </svg>
    ),
  },
  {
    id: 'other',
    label: 'Casino',
    tabId: 'other',
    path: '/games',
    hasChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    id: 'rummy',
    label: 'Rummy',
    tabId: 'rummy',
    hasChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <rect x="6" y="3" width="11" height="15" rx="2" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 8h3M4 7v12a2 2 0 002 2h9" />
      </svg>
    ),
  },
  {
    id: 'poker',
    label: 'Poker',
    tabId: 'poker',
    hasChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <rect x="7" y="4" width="10" height="14" rx="2" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 8v10a2 2 0 002 2h8" />
      </svg>
    ),
  },
  {
    id: 'teenpatti',
    label: 'Teen Patti',
    tabId: 'teenpatti',
    hasChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <rect x="7" y="4" width="11" height="14" rx="2" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 8v10a2 2 0 002 2h9" />
      </svg>
    ),
  },
  {
    id: 'board',
    label: 'Board',
    tabId: 'board',
    hasChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <circle cx="9" cy="9" r="1.2" fill="currentColor" />
        <circle cx="15" cy="15" r="1.2" fill="currentColor" />
        <circle cx="15" cy="9" r="1.2" fill="currentColor" />
        <circle cx="9" cy="15" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'lottery',
    label: 'Lottery',
    path: '/lottery',
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 8a2 2 0 012-2h12a2 2 0 012 2v2a2 2 0 100 4v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2a2 2 0 100-4V8z" />
      </svg>
    ),
  },
];

const SIDEBAR_ACCOUNT = [
  {
    id: 'history',
    label: 'Bet History',
    path: '/bids',
    hasRightChevron: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 103-6.7L3 8M3 3v5h5M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    id: 'wallet',
    label: 'Wallet',
    path: '/funds',
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18" />
        <circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/profile',
    icon: (
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33h.08a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.08a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
      </svg>
    ),
  },
];

const TAB_FILTERS = [
  { id: 'all', label: 'All Games' },
  { id: 'other', label: 'Casino' },
  { id: 'rummy', label: 'Rummy' },
  { id: 'poker', label: 'Poker' },
  { id: 'teenpatti', label: 'Teen Patti' },
  { id: 'board', label: 'Board' },
];

const LIVE_WIN_FEED = [
  { id: 'w1', player: 'Pla***', game: 'OMAHA POKER', amount: '+₹1,240', img: '/images/game-poker.jpg' },
  { id: 'w2', player: 'Raj***', game: 'POINT RUMMY', amount: '+₹2,480', img: '/images/game-rummy.jpg' },
  { id: 'w3', player: 'Vik***', game: 'TEEN PATTI', amount: '+₹950', img: '/images/game-teenpatti.jpg' },
  { id: 'w4', player: 'Arj***', game: 'LUCKY 7', amount: '+₹1,800', img: '/images/game-lucky7.jpg' },
  { id: 'w5', player: 'Dev***', game: 'ROULETTE', amount: '+₹3,200', img: '/images/game-roulette.jpg' },
  { id: 'w6', player: 'Kir***', game: 'LUDO WIN', amount: '+₹760', img: '/images/game-ludo.jpg' },
];

const LOTTERY_CARDS = [
  {
    id: 'lottery-2d',
    title: '2D Lottery',
    path: '/lottery',
    image: '/images/lottery-2d.webp',
    mobileImage: '/images/lottery-2d-mobileview.png',
    fallback: '/images/game-lottery.jpg',
  },
  {
    id: 'lottery-3d',
    title: '3D Lottery',
    path: '/lottery/3d',
    image: '/images/lottery-3d.webp',
    mobileImage: '/images/lottery-3d-mobileview.png',
    fallback: '/images/game-lucky7.jpg',
  },
];

const normalizeGameCategory = (name, rawCategory, provider) => {
  const combined = `${rawCategory || ''} ${provider || ''} ${name || ''}`.toLowerCase();
  if (combined.includes('rummy')) return 'rummy';
  if (combined.includes('poker') || combined.includes('holdem') || combined.includes('omaha') || combined.includes('razz')) return 'poker';
  if (combined.includes('teen patti') || combined.includes('teenpatti') || combined.includes('3 patti')) return 'teenpatti';
  if (combined.includes('ludo') || combined.includes('chess') || combined.includes('carrom') || combined.includes('board')) return 'board';
  const base = String(rawCategory || '').trim().toLowerCase();
  if (['other', 'rummy', 'poker', 'teenpatti', 'board'].includes(base)) return base;
  return 'other';
};

const Home = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [liveGames, setLiveGames] = useState([]);
  const [gamesLoaded, setGamesLoaded] = useState(false);
  const [casinoEnabled, setCasinoEnabled] = useState(() => {
    try {
      const saved = sessionStorage.getItem('og2CasinoEnabled');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore storage read error
    }
    return true;
  });
  const [launchingKey, setLaunchingKey] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [showAllGames, setShowAllGames] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const recRowRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const fetchGames = async () => {
      const [settingsRes, coreRes, orengRes] = await Promise.allSettled([
        axios.get(`${API_BASE_URL}/games/settings`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/games`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/oreng/games`, { withCredentials: true }),
      ]);

      if (!mounted) return;

      const settingEnabled =
        settingsRes.status === 'fulfilled' && settingsRes.value?.data?.data
          ? settingsRes.value.data.data.casinoGamesEnabled !== false
          : (coreRes.status === 'fulfilled' && coreRes.value?.data?.casinoGamesEnabled === false) ||
            (orengRes.status === 'fulfilled' && orengRes.value?.data?.casinoGamesEnabled === false)
            ? false
            : true;

      const core =
        settingEnabled && coreRes.status === 'fulfilled' && Array.isArray(coreRes.value?.data?.data)
          ? coreRes.value.data.data.map((g) => ({
            id: g._id || g.gameCode,
            name: g.name,
            category: normalizeGameCategory(g.name, g.category, g.provider),
            image: g.image || '',
            gameCode: String(g.gameCode || '').trim().toUpperCase(),
            isOreng: false,
          }))
          : [];

      const oreng =
        settingEnabled && orengRes.status === 'fulfilled' && Array.isArray(orengRes.value?.data?.data)
          ? orengRes.value.data.data.map((g) => ({
            id: `oreng-${g.id}`,
            gid: g.id,
            name: g.name,
            category: normalizeGameCategory(g.name, g.category, g.provider),
            image: g.media || '',
            gameCode: `ORENG_${g.id}`,
            isOreng: true,
          }))
          : [];

      const combined = [...core, ...oreng];
      const resolvedEnabled = settingEnabled && combined.length > 0;
      setLiveGames(combined);
      setCasinoEnabled(resolvedEnabled);
      setGamesLoaded(true);

      try {
        sessionStorage.setItem('og2CasinoEnabled', String(resolvedEnabled));
      } catch {
        // ignore storage error
      }
      window.dispatchEvent(new CustomEvent('casinoVisibilityUpdated', { detail: { enabled: resolvedEnabled } }));
    };

    fetchGames();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAction = (item) => {
    setSidebarOpen(false);
    if (item?.signOut) {
      clearUserSession();
      return;
    }
    if (item?.tabId) {
      setActiveTab(item.tabId);
      const recEl = document.getElementById('recommended-games-section');
      if (recEl) {
        recEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    if (item?.focusSearch) {
      const el = document.getElementById('hub-search-input');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      return;
    }
    if (item?.scrollTo) {
      const el = document.getElementById(item.scrollTo);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    if (item?.path) {
      navigate(item.path);
    }
  };

  const handleGameClick = async (game) => {
    if (launchingKey) return;
    if (game?.path) {
      navigate(game.path);
      return;
    }
    if (!game?.gameCode && !game?.gid) {
      navigate('/games');
      return;
    }

    let playerId = '';
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      playerId = String(u?._id || u?.id || u?.userId || '').trim();
    } catch {
      playerId = '';
    }

    if (!playerId) {
      navigate('/login');
      return;
    }

    const key = game.gameCode || String(game.gid);
    try {
      setLaunchError('');
      setLaunchingKey(key);
      const endpoint = game.isOreng
        ? `${API_BASE_URL}/oreng/launch/${encodeURIComponent(game.gid)}`
        : `${API_BASE_URL}/games/launch/${encodeURIComponent(game.gameCode)}`;
      const payload = game.isOreng
        ? { currency: 'INR', lang: 'en' }
        : {
          gameCode: game.gameCode,
          externalPlayerId: playerId,
          currency: 'INR',
          locale: 'en',
          returnUrl: '',
        };

      const res = await axios.post(endpoint, payload, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
      });

      const launchUrl =
        res?.data?.launchUrl ||
        res?.data?.data?.launchUrl ||
        res?.data?.data?.url ||
        '';

      if (launchUrl) {
        const codeForRoute = encodeURIComponent(key);
        const gameName = String(game.name || key);
        try {
          sessionStorage.setItem(`${GAME_LAUNCH_URL_KEY_PREFIX}${key}`, launchUrl);
          sessionStorage.setItem(`${GAME_LAUNCH_NAME_KEY_PREFIX}${key}`, gameName);
        } catch {
          // ignore storage error
        }
        navigate(`/games/play/${codeForRoute}`, { state: { launchUrl, gameName } });
      } else {
        setLaunchError(`Could not launch ${game.name || 'game'}. Please try again.`);
      }
    } catch (err) {
      setLaunchError(err?.response?.data?.message || `Unable to launch ${game.name || 'game'}.`);
    } finally {
      setLaunchingKey('');
    }
  };

  const scrollRecRow = (dir) => {
    if (!recRowRef.current) return;
    recRowRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const showCasinoSections = casinoEnabled && (!gamesLoaded || liveGames.length > 0);

  const recommendedGames = useMemo(() => {
    if (!showCasinoSections) return [];
    const source = liveGames;
    const q = searchQuery.trim().toLowerCase();
    return source
      .filter((g) => {
        if (activeTab !== 'all' && g.category !== activeTab) return false;
        if (q && !String(g.name || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 6);
  }, [showCasinoSections, liveGames, activeTab, searchQuery]);

  const topGames = useMemo(() => {
    if (!showCasinoSections) return [];
    const source = liveGames;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((g) => {
      if (activeTab !== 'all' && g.category !== activeTab) return false;
      if (q && !String(g.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [showCasinoSections, liveGames, activeTab, searchQuery]);

  const visibleSidebarCategories = useMemo(
    () => (showCasinoSections ? SIDEBAR_CATEGORIES : SIDEBAR_CATEGORIES.filter((c) => c.id === 'markets')),
    [showCasinoSections]
  );

  const visibleTopGames = useMemo(() => {
    if (showAllGames || searchQuery.trim()) return topGames;
    return topGames.slice(0, 20);
  }, [topGames, showAllGames, searchQuery]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0d1017] text-white">
      <div className="mx-auto w-full max-w-[1680px]">
        {/* Hover-Expanding Transparent Sidebar Rail (overlays full-bleed hero) */}
        <aside
          onMouseEnter={() => setSidebarOpen(true)}
          onMouseLeave={() => setSidebarOpen(false)}
          className={`hidden lg:flex fixed top-0 left-0 bottom-0 z-40 pt-[var(--app-header-height,56px)] flex-col justify-between transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${sidebarOpen
            ? 'w-64 bg-gradient-to-r from-[#090b10]/85 via-[#090b10]/45 to-transparent'
            : 'w-[72px] bg-transparent'
            }`}
        >
          <div className="flex-1 overflow-y-auto overflow-x-hidden py-3 scrollbar-hidden">
            {/* Primary Items */}
            <nav className="space-y-1 px-2" aria-label="Sidebar Navigation">
              {SIDEBAR_PRIMARY.map((item) => {
                const isActive = item.id === 'home';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAction(item)}
                    className={`relative flex w-full rounded-lg transition ${sidebarOpen
                      ? 'flex-row items-center justify-start gap-3.5 px-3 py-2.5 text-sm font-semibold'
                      : 'flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold'
                      } ${isActive
                        ? 'text-[#f59e0b]'
                        : 'text-slate-100 hover:bg-white/[0.06] hover:text-white'
                      }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#f59e0b]" />
                    )}
                    {item.icon}
                    <span className="truncate leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Categories */}
            <div className="mt-2 pt-2 px-2">
              {sidebarOpen && (
                <div className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Categories
                </div>
              )}
              <div className="space-y-1">
                {visibleSidebarCategories.map((item) => {
                  const isActive = item.tabId && activeTab === item.tabId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAction(item)}
                      className={`flex w-full rounded-lg transition ${sidebarOpen
                        ? 'flex-row items-center justify-between px-3 py-2.5 text-sm font-semibold'
                        : 'flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold'
                        } ${isActive
                          ? 'text-[#f59e0b]'
                          : 'text-slate-100 hover:bg-white/[0.06] hover:text-white'
                        }`}
                    >
                      <span className={`flex min-w-0 ${sidebarOpen ? 'flex-row items-center gap-3.5' : 'flex-col items-center gap-1'}`}>
                        {item.icon}
                        <span className="truncate leading-tight">{item.label}</span>
                      </span>
                      {sidebarOpen && item.hasChevron && (
                        <span className="text-xs text-slate-400">⌄</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Account / History / Settings */}
            <div className="mt-2 border-t border-white/10 pt-2.5 px-2 space-y-1">
              {SIDEBAR_ACCOUNT.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAction(item)}
                  className={`flex w-full rounded-lg text-slate-100 transition hover:bg-white/[0.06] hover:text-white ${sidebarOpen
                    ? 'flex-row items-center justify-between px-3 py-2.5 text-sm font-semibold'
                    : 'flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold'
                    }`}
                >
                  <span className={`flex min-w-0 ${sidebarOpen ? 'flex-row items-center gap-3.5' : 'flex-col items-center gap-1'}`}>
                    {item.icon}
                    <span className="truncate leading-tight">{item.label}</span>
                  </span>
                  {sidebarOpen && item.hasRightChevron && (
                    <span className="text-sm text-slate-400">›</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Sign Out */}
          <div className="border-t border-white/10 p-2">
            <button
              type="button"
              onClick={() => handleAction({ signOut: true })}
              className={`flex w-full rounded-lg text-slate-100 transition hover:bg-rose-500/15 hover:text-rose-300 ${sidebarOpen
                ? 'flex-row items-center justify-start gap-3.5 px-3 py-2.5 text-sm font-semibold'
                : 'flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold'
                }`}
            >
              <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" />
              </svg>
              <span className="leading-tight">Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content (Mobile starts cleanly below transparent Header; Desktop Hero spans full-bleed behind Header & Sidebar) */}
        <main className="min-w-0 w-full pt-[var(--app-header-height,50px)] lg:pt-0 pb-[calc(6.25rem+env(safe-area-inset-bottom,0px))] md:pb-12">
          {/* Hero Banner */}
          <section className="relative w-full overflow-hidden bg-[#0d1017] home-enter">
            <button
              type="button"
              onClick={() => {
                if (showCasinoSections) {
                  navigate('/games');
                } else {
                  const el = document.getElementById('all-markets');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className="group !min-h-0 block w-full cursor-pointer text-left"
              aria-label={showCasinoSections ? 'Open Casino Games' : 'Explore Markets'}
            >
              <picture className="block w-full">
                <source media="(min-width: 640px)" srcSet="/images/hero-banner-4k.png" />
                <img
                  src="/images/mobile-casino-banner.png"
                  alt="Casino & Satta Matka"
                  className="block w-full aspect-square max-h-[460px] sm:max-h-none sm:aspect-auto sm:h-[260px] md:h-[320px] lg:h-[340px] xl:h-[390px] object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.015]"
                />
              </picture>
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 sm:h-20 bg-gradient-to-t from-[#0d1017] via-[#0d1017]/65 to-transparent" />
          </section>

          <div className="relative z-10 -mt-8 sm:-mt-3 lg:-mt-4 space-y-4 sm:space-y-6 px-3 sm:px-6 md:px-8 lg:pl-20 lg:pr-8">
            {/* Recommended Games (shown only when casino games are enabled and available) */}
            {showCasinoSections && liveGames.length > 0 && (
            <section id="recommended-games-section" aria-label="Recommended Games" className="relative home-enter home-enter-delay-1">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-7 w-[3px] rounded-full bg-amber-400" />
                  <div>
                    <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">
                      Curated Picks
                    </div>
                    <h2 className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-white leading-tight">
                      Recommended Games
                    </h2>
                  </div>
                </div>
              </div>

              <div className="mb-3 flex items-center gap-4 sm:gap-5 overflow-x-auto scrollbar-hidden border-b border-white/[0.08]">
                {TAB_FILTERS.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`!min-h-0 shrink-0 whitespace-nowrap -mb-px border-b-2 pb-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider transition ${
                        active
                          ? 'border-amber-400 text-white'
                          : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                {recommendedGames.length === 0 ? (
                  <div className="rounded-xl border border-white/[0.08] bg-[#11151e] py-8 text-center text-xs sm:text-sm text-slate-400">
                    No recommended games match your search.
                  </div>
                ) : (
                <div
                  ref={recRowRef}
                  className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 scrollbar-hidden lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible"
                >
                  {recommendedGames.map((game, idx) => {
                    const key = game.gameCode || game.name;
                    const isLaunching = launchingKey && launchingKey === key;
                    return (
                      <button
                        key={game.id || `rec-${idx}`}
                        type="button"
                        onClick={() => handleGameClick(game)}
                        title={game.name}
                        className="group relative !min-h-0 w-[calc(50%-5px)] sm:w-[calc(33.333%-7px)] lg:w-full shrink-0 snap-start aspect-[16/10] overflow-hidden rounded-xl border border-white/[0.08] bg-[#151a24] text-left transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-white/30 hover:shadow-[0_12px_28px_rgba(0,0,0,0.45)] active:scale-[0.98]"
                      >
                      <div className="absolute inset-0 flex items-center justify-center bg-[#151a24] px-3 text-center text-xs font-semibold text-slate-200">
                        {game.name}
                      </div>
                      {game.image ? (
                        <img
                          src={game.image}
                          alt={game.name}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          className="relative z-10 h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : null}
                      {isLaunching && (
                        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 text-xs font-medium text-white backdrop-blur-sm">
                          Launching...
                        </div>
                      )}
                      </button>
                    );
                  })}
                </div>
                )}

                <button
                  type="button"
                  onClick={() => scrollRecRow(1)}
                  aria-label="Next games"
                  className="hidden xl:flex !min-h-0 absolute -right-3 top-1/2 z-10 h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-[#151a24] text-slate-300 shadow-md hover:text-white"
                >
                  ›
                </button>
              </div>
            </section>
            )}

            {/* Real-Time Live Wins & Search Bar */}
            <section aria-label="Live Wins and Search" className="space-y-3 home-enter home-enter-delay-1">
              {showCasinoSections && liveGames.length > 0 && (
              <div className="flex items-center gap-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[#11151e] px-3 py-2">
                <div className="flex shrink-0 items-center gap-2 border-r border-white/10 pr-3">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  <div className="leading-none">
                    <div className="text-[8px] font-bold uppercase tracking-wider text-emerald-400">
                      Real-Time
                    </div>
                    <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                      Live Wins
                    </div>
                  </div>
                </div>

                <div className="min-w-0 flex-1 overflow-hidden">
                  <div className="animate-live-marquee flex items-center gap-6">
                    {[...LIVE_WIN_FEED, ...LIVE_WIN_FEED].map((win, idx) => (
                      <div key={`${win.id}-${idx}`} className="flex shrink-0 items-center gap-2 text-xs">
                        <img
                          src={win.img}
                          alt={win.game}
                          className="h-6 w-6 rounded-full border border-white/15 object-cover"
                        />
                        <span className="font-semibold text-white">{win.player}</span>
                        <span className="text-[10px] uppercase tracking-wide text-slate-400">
                          {win.game}
                        </span>
                        <span className="font-bold text-emerald-400 tabular-nums">
                          {win.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              )}

              <div className="relative">
                <svg
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  id="hub-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={showCasinoSections ? 'Search games, markets...' : 'Search markets...'}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#11151e] py-2.5 pl-10 pr-9 text-xs sm:text-sm text-white placeholder-slate-500 transition focus:border-amber-400/50 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="!min-h-0 absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                )}
              </div>
            </section>

            {/* Lottery Section */}
            <section aria-label="Lottery" className="home-enter home-enter-delay-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Lottery
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/lottery')}
                  className="!min-h-0 py-1 text-xs font-medium text-slate-400 transition-colors duration-200 hover:text-white"
                >
                  View all
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                {LOTTERY_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => navigate(card.path)}
                    title={card.title}
                    className="group relative !min-h-0 aspect-[2/1] md:aspect-[860/202] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#151a24] text-left transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-amber-400/50 hover:shadow-[0_14px_30px_rgba(0,0,0,0.45)] active:scale-[0.99]"
                  >
                    <picture className="block h-full w-full">
                      <source media="(min-width: 768px)" srcSet={card.image} />
                      <img
                        src={card.mobileImage || card.image}
                        alt={card.title}
                        onError={(e) => {
                          if (card.fallback && e.currentTarget.src !== window.location.origin + card.fallback) {
                            e.currentTarget.src = card.fallback;
                          }
                        }}
                        className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    </picture>
                  </button>
                ))}
              </div>
            </section>

            {/* Popular Markets & All Markets */}
            <Section1 searchQuery={searchQuery} onSearchChange={setSearchQuery} hideSearchInput />

            {/* Casino & Featured Games Grid (shown only when casino games are enabled and available) */}
            {showCasinoSections && liveGames.length > 0 && (
            <section aria-label="Casino Games" className="home-enter home-enter-delay-3">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Casino Games
                </h2>

                <div className="flex items-center gap-3">
                  {topGames.length > 20 && !searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setShowAllGames((v) => !v)}
                      className="!min-h-0 py-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      {showAllGames ? 'Show less' : `Show all (${topGames.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/games')}
                    className="!min-h-0 py-1 text-xs font-medium text-slate-400 transition hover:text-white"
                  >
                    View all
                  </button>
                </div>
              </div>

              {launchError && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  <span>{launchError}</span>
                  <button
                    type="button"
                    onClick={() => setLaunchError('')}
                    className="!min-h-0 px-1.5 text-rose-300 hover:text-white"
                    aria-label="Dismiss"
                  >
                    ✕
                  </button>
                </div>
              )}

              {visibleTopGames.length === 0 ? (
                <div className="rounded-xl border border-white/[0.08] bg-[#11151e] py-10 text-center text-xs sm:text-sm text-slate-400">
                  No casino games match your search.
                </div>
              ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {visibleTopGames.map((game, idx) => {
                  const key = game.gameCode || game.name;
                  const isLaunching = launchingKey && launchingKey === key;
                  return (
                    <button
                      key={game.id || `top-${idx}`}
                      type="button"
                      onClick={() => handleGameClick(game)}
                      title={game.name}
                      className="group relative !min-h-0 aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#151a24] text-left transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-white/30 hover:shadow-[0_12px_28px_rgba(0,0,0,0.45)] active:scale-[0.98]"
                    >
                      <div className="absolute inset-0 flex items-center justify-center bg-[#151a24] px-3 text-center text-xs font-semibold text-slate-200">
                        {game.name}
                      </div>
                      {game.image ? (
                        <img
                          src={game.image}
                          alt={game.name}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          className="relative z-10 h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : null}
                      {isLaunching && (
                        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 text-xs font-medium text-white backdrop-blur-sm">
                          Launching...
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              )}
            </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Home;
