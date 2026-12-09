import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import Section1 from '../components/Section1';
import { API_BASE_URL, getAuthHeaders } from '../config/api';

const GAME_LAUNCH_URL_KEY_PREFIX = 'og2GameEmbedLaunchUrl::';
const GAME_LAUNCH_NAME_KEY_PREFIX = 'og2GameEmbedName::';

const RECOMMENDED_GAMES_FALLBACK = [
  { name: 'Point Rummy', category: 'rummy', image: '/images/game-rummy.jpg' },
  { name: 'Omaha Poker', category: 'poker', image: '/images/game-poker.jpg' },
  { name: 'Ludo', category: 'board', image: '/images/game-ludo.jpg' },
  { name: '5 Card Draw Poker', category: 'poker', image: '/images/game-5card.jpg' },
  { name: 'Pineapple Poker', category: 'poker', image: '/images/game-pineapple.jpg' },
  { name: 'Teen Patti AK47', category: 'teenpatti', image: '/images/game-teenpatti.jpg' },
];

const TOP_GAMES_FALLBACK = [
  { name: 'Lucky 7', category: 'other', image: '/images/game-lucky7.jpg' },
  { name: 'Instant Lottery', category: 'lottery', path: '/lottery', image: '/images/game-lottery.jpg' },
  { name: 'American Roulette', category: 'other', image: '/images/game-roulette.jpg' },
  { name: 'Pool Rummy', category: 'rummy', image: '/images/game-poolrummy.jpg' },
  { name: 'Point Rummy', category: 'rummy', image: '/images/game-rummy.jpg' },
  { name: '5 Card Draw Poker', category: 'poker', image: '/images/game-5card.jpg' },
  { name: 'Pineapple Poker', category: 'poker', image: '/images/game-pineapple.jpg' },
  { name: 'Omaha Poker', category: 'poker', image: '/images/game-poker.jpg' },
  { name: 'Teen Patti Classic', category: 'teenpatti', image: '/images/game-teenpatti.jpg' },
  { name: 'Ludo Multiplayer', category: 'board', image: '/images/game-ludo.jpg' },
];

const RAIL_ITEMS = [
  {
    id: 'home',
    label: 'Home',
    path: '/',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
      </svg>
    ),
  },
  {
    id: 'search',
    label: 'Search',
    focusSearch: true,
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="7" />
        <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
      </svg>
    ),
  },
  {
    id: 'markets',
    label: 'Markets',
    scrollTo: 'all-markets',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 19h16M7 16V9m5 7V5m5 11v-4" />
      </svg>
    ),
  },
  {
    id: 'casino',
    label: 'Casino',
    path: '/games',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <circle cx="9" cy="9" r="1.2" fill="currentColor" />
        <circle cx="15" cy="15" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'lottery',
    label: 'Lottery',
    path: '/lottery',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 8a2 2 0 012-2h12a2 2 0 012 2v2a2 2 0 100 4v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2a2 2 0 100-4V8z" />
      </svg>
    ),
  },
  {
    id: 'history',
    label: 'My Bets',
    path: '/bids',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" d="M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    id: 'funds',
    label: 'Wallet',
    path: '/funds',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <circle cx="16" cy="12" r="1.3" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'settings',
    label: 'Profile',
    path: '/profile',
    icon: (
      <svg className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="3.5" />
        <path strokeLinecap="round" d="M5 19.5c0-3 3.1-5 7-5s7 2 7 5" />
      </svg>
    ),
  },
];

const HERO_SLIDES = [
  {
    title: 'Casino & Matka',
    subtitle: 'Live markets, hourly lottery draws, and instant casino tables.',
    cta: 'Play Now',
    path: '/games',
    bgImage: '/images/royal-hero.jpg',
  },
  {
    title: 'Daily Matka Markets',
    subtitle: 'Check live results and place open or close bids in seconds.',
    cta: 'View Markets',
    scrollTo: 'all-markets',
    bgImage: '/images/royal-hero.jpg',
  },
  {
    title: '2D & 3D Lottery',
    subtitle: 'Scheduled slot draws with fast wallet settlement.',
    cta: 'Open Lottery',
    path: '/lottery',
    bgImage: '/images/game-lottery.jpg',
  },
];

const TAB_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'other', label: 'Casino' },
  { id: 'rummy', label: 'Rummy' },
  { id: 'poker', label: 'Poker' },
  { id: 'teenpatti', label: 'Teen Patti' },
  { id: 'board', label: 'Board' },
];

const Home = () => {
  const navigate = useNavigate();
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [liveGames, setLiveGames] = useState([]);
  const [launchingKey, setLaunchingKey] = useState('');
  const recRowRef = useRef(null);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    let mounted = true;
    const fetchGames = async () => {
      const [coreRes, orengRes] = await Promise.allSettled([
        axios.get(`${API_BASE_URL}/games`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/oreng/games`, { withCredentials: true }),
      ]);

      if (!mounted) return;

      const core =
        coreRes.status === 'fulfilled' && Array.isArray(coreRes.value?.data?.data)
          ? coreRes.value.data.data.map((g) => ({
              id: g._id || g.gameCode,
              name: g.name,
              category: String(g.category || 'other').toLowerCase(),
              image: g.image || '',
              gameCode: String(g.gameCode || '').trim().toUpperCase(),
              isOreng: false,
            }))
          : [];

      const oreng =
        orengRes.status === 'fulfilled' && Array.isArray(orengRes.value?.data?.data)
          ? orengRes.value.data.data.map((g) => ({
              id: `oreng-${g.id}`,
              gid: g.id,
              name: g.name,
              category: String(g.provider || 'other').toLowerCase(),
              image: g.media || '',
              gameCode: `ORENG_${g.id}`,
              isOreng: true,
            }))
          : [];

      setLiveGames([...core, ...oreng]);
    };

    fetchGames();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAction = (item) => {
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
      playerId = String(u?._id || u?.id || '').trim();
    } catch {
      playerId = '';
    }

    if (!playerId) {
      navigate('/games');
      return;
    }

    const key = game.gameCode || String(game.gid);
    try {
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
        } catch (_) {}
        navigate(`/games/play/${codeForRoute}`, { state: { launchUrl, gameName } });
      } else {
        navigate('/games');
      }
    } catch {
      navigate('/games');
    } finally {
      setLaunchingKey('');
    }
  };

  const scrollRecRow = (dir) => {
    if (!recRowRef.current) return;
    recRowRef.current.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const filterGameList = (list) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((g) => {
      if (activeTab !== 'all' && g.category !== activeTab) return false;
      if (q && !String(g.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  };

  const recommendedGames = useMemo(() => {
    const source = liveGames.length > 0 ? liveGames : RECOMMENDED_GAMES_FALLBACK;
    return filterGameList(source).slice(0, 6);
  }, [liveGames, activeTab, searchQuery]);

  const topGames = useMemo(() => {
    const source = liveGames.length > 0 ? liveGames : TOP_GAMES_FALLBACK;
    return filterGameList(source);
  }, [liveGames, activeTab, searchQuery]);

  const currentHero = HERO_SLIDES[activeSlide];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0d1017] text-white">
      <div className="mx-auto flex w-full max-w-[1680px]">
        {/* Clean Minimal Sidebar Rail */}
        <aside className="hidden lg:flex w-16 shrink-0 flex-col items-center border-r border-white/[0.06] bg-[#0b0e14] py-4">
          <nav className="flex w-full flex-col items-center gap-2" aria-label="Sidebar Navigation">
            {RAIL_ITEMS.map((item) => {
              const isActive = item.id === 'home';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAction(item)}
                  className={`flex w-12 flex-col items-center gap-1 rounded-lg py-2 transition-colors ${
                    isActive
                      ? 'bg-white/[0.08] text-amber-400'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="text-[10px] font-medium leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-12">
          {/* Editorial Hero Banner */}
          <section className="relative flex min-h-[240px] sm:min-h-[320px] md:min-h-[380px] lg:min-h-[420px] w-full items-end md:items-center justify-end overflow-hidden bg-[#121622]">
            <img
              src={currentHero.bgImage}
              alt={currentHero.title}
              className="absolute inset-0 h-full w-full object-cover object-[center_20%] brightness-105 transition-opacity duration-500"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1017] via-[#0d1017]/20 to-transparent" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#0d1017]/20 to-[#0d1017]/75 hidden md:block" />

            <div className="relative z-10 flex w-full flex-col items-start md:items-end md:pr-14 lg:pr-20 px-5 py-7 md:text-right">
              <div className="max-w-md">
                <h1 className="text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
                  {currentHero.title}
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-100 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                  {currentHero.subtitle}
                </p>
                <div className="mt-4 flex items-center md:justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => handleAction(currentHero)}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 text-xs sm:text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-amber-400 active:scale-[0.98]"
                  >
                    <span>{currentHero.cta}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction({ scrollTo: 'all-markets' })}
                    className="rounded-lg border border-white/25 bg-black/35 px-4 py-2 text-xs sm:text-sm font-medium text-white backdrop-blur-sm transition hover:bg-black/55"
                  >
                    Markets
                  </button>
                </div>
              </div>
            </div>

            {/* Carousel Controls */}
            <div className="absolute bottom-4 right-5 z-20 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                className="flex h-7 w-7 items-center justify-center rounded-md bg-black/50 text-xs text-white/85 backdrop-blur-sm hover:bg-black/75"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label={paused ? 'Play carousel' : 'Pause carousel'}
                onClick={() => setPaused((p) => !p)}
                className="flex h-7 w-7 items-center justify-center rounded-md bg-black/50 text-[10px] text-white/85 backdrop-blur-sm hover:bg-black/75"
              >
                {paused ? '▶' : '❚❚'}
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
                className="flex h-7 w-7 items-center justify-center rounded-md bg-black/50 text-xs text-white/85 backdrop-blur-sm hover:bg-black/75"
              >
                ›
              </button>
            </div>
          </section>

          <div className="space-y-8 px-4 sm:px-6 md:px-8 pt-2">
            {/* Recommended Games */}
            <section aria-label="Recommended Games" className="relative">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Recommended
                </h2>

                <div className="flex flex-wrap items-center gap-1">
                  {TAB_FILTERS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <div
                  ref={recRowRef}
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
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
                        className="group relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#151a24] text-left transition duration-200 hover:border-white/25"
                      >
                        {game.image ? (
                          <img
                            src={game.image}
                            alt={game.name}
                            className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#151a24] px-3 text-center text-xs font-semibold text-slate-200">
                            {game.name}
                          </div>
                        )}
                        {isLaunching && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-medium text-white backdrop-blur-sm">
                            Launching...
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => scrollRecRow(1)}
                  aria-label="Next games"
                  className="hidden xl:flex absolute -right-3 top-1/2 z-10 h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-[#151a24] text-slate-300 shadow-md hover:text-white"
                >
                  ›
                </button>
              </div>
            </section>

            {/* Popular Markets & All Markets */}
            <Section1 searchQuery={searchQuery} onSearchChange={setSearchQuery} />

            {/* Casino & Featured Games Grid */}
            <section aria-label="Casino Games">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Casino Games
                </h2>

                <button
                  type="button"
                  onClick={() => navigate('/games')}
                  className="text-xs font-medium text-slate-400 transition hover:text-white"
                >
                  View all
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {topGames.map((game, idx) => {
                  const key = game.gameCode || game.name;
                  const isLaunching = launchingKey && launchingKey === key;
                  return (
                    <button
                      key={game.id || `top-${idx}`}
                      type="button"
                      onClick={() => handleGameClick(game)}
                      title={game.name}
                      className="group relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#151a24] text-left transition duration-200 hover:border-white/25"
                    >
                      {game.image ? (
                        <img
                          src={game.image}
                          alt={game.name}
                          className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.03]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#151a24] px-3 text-center text-xs font-semibold text-slate-200">
                          {game.name}
                        </div>
                      )}
                      {isLaunching && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-medium text-white backdrop-blur-sm">
                          Launching...
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Home;
