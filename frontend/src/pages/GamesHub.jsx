import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders } from '../config/api';

const GAME_LAUNCH_URL_KEY_PREFIX = 'og2GameEmbedLaunchUrl::';
const GAME_LAUNCH_NAME_KEY_PREFIX = 'og2GameEmbedName::';

const CARD_THEMES = [
  { accent: 'from-sky-600 to-indigo-700' },
  { accent: 'from-violet-600 to-purple-700' },
  { accent: 'from-rose-600 to-red-700' },
  { accent: 'from-emerald-600 to-teal-700' },
  { accent: 'from-amber-500 to-orange-600' },
];

const prettifyText = (value) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const getInitials = (value) => {
  const parts = prettifyText(value).split(' ').filter(Boolean);
  if (parts.length === 0) return 'GM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const GamesHub = () => {
  const navigate = useNavigate();
  const [coreGames, setCoreGames] = useState([]);
  const [casinoGames, setCasinoGames] = useState([]);
  const [casinoEnabled, setCasinoEnabled] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [launchingCode, setLaunchingCode] = useState('');

  const loadGames = async () => {
    try {
      setLoading(true);
      setError('');

      const [settingsResult, coreResult, orengResult] = await Promise.allSettled([
        axios.get(`${API_BASE_URL}/games/settings`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/games`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/oreng/games`, { withCredentials: true }),
      ]);

      const enabled =
        settingsResult.status === 'fulfilled' && settingsResult.value?.data?.data
          ? settingsResult.value.data.data.casinoGamesEnabled !== false
          : (coreResult.status === 'fulfilled' && coreResult.value?.data?.casinoGamesEnabled === false) ||
            (orengResult.status === 'fulfilled' && orengResult.value?.data?.casinoGamesEnabled === false)
            ? false
            : true;

      const nextCoreGames =
        enabled && coreResult.status === 'fulfilled' && Array.isArray(coreResult.value?.data?.data)
          ? coreResult.value.data.data
          : [];

      const nextCasinoGames =
        enabled && orengResult.status === 'fulfilled' && Array.isArray(orengResult.value?.data?.data)
          ? orengResult.value.data.data.map((g) => ({
              _id: `oreng-${g.id}`,
              name: g.name,
              gameCode: `ORENG_${g.id}`,
              gid: g.id,
              image: g.media || '',
              provider: g.provider || 'casino',
              isOreng: true,
            }))
          : [];

      if (coreResult.status === 'rejected' && orengResult.status === 'rejected') {
        const err = coreResult.reason;
        throw new Error(
          err?.response?.data?.message || err?.message || 'Failed to load games'
        );
      }

      const finalEnabled = enabled && (nextCoreGames.length > 0 || nextCasinoGames.length > 0);
      setCasinoEnabled(finalEnabled);
      setCoreGames(nextCoreGames);
      setCasinoGames(nextCasinoGames);
      try {
        sessionStorage.setItem('og2CasinoEnabled', String(finalEnabled));
      } catch {
        // ignore storage error
      }
      window.dispatchEvent(new CustomEvent('casinoVisibilityUpdated', { detail: { enabled: finalEnabled } }));
    } catch (err) {
      setCoreGames([]);
      setCasinoGames([]);
      setError(err?.message || 'Failed to load games');
    } finally {
      setLoading(false);
    }
  };

  const getPlayerId = () => {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      return String(user?._id || user?.id || '').trim();
    } catch {
      return '';
    }
  };

  const launchGame = async (game) => {
    const gameCode = String(game?.gameCode || '').trim().toUpperCase();
    const externalPlayerId = getPlayerId();

    if (!gameCode) {
      setLaunchError('Missing gameCode');
      return;
    }
    if (!externalPlayerId) {
      setLaunchError('Player not found. Please login again.');
      return;
    }

    try {
      setLaunchError('');
      setLaunchingCode(gameCode);

      const endpoint = game?.isOreng
        ? `${API_BASE_URL}/oreng/launch/${encodeURIComponent(game.gid)}`
        : `${API_BASE_URL}/games/launch/${encodeURIComponent(gameCode)}`;

      const payload = game?.isOreng
        ? {
            currency: 'INR',
            lang: 'en',
          }
        : {
            gameCode,
            externalPlayerId,
            currency: 'INR',
            locale: 'en',
            returnUrl: '',
          };

      const response = await axios.post(
        endpoint,
        payload,
        {
          withCredentials: true,
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
        }
      );

      const launchUrl =
        response?.data?.launchUrl ||
        response?.data?.data?.launchUrl ||
        response?.data?.data?.data?.launchUrl ||
        response?.data?.data?.url ||
        response?.data?.data?.gameUrl ||
        response?.data?.data?.sessionUrl ||
        response?.data?.data?.redirectUrl ||
        '';

      if (launchUrl) {
        // Keep the partner URL OUT of the address bar — render it inside the embed page on
        // /games/play/:gameCode. We pass the URL via router state and also persist it in
        // sessionStorage (keyed per game) so a hard refresh on the embed route still works.
        const codeForRoute = encodeURIComponent(gameCode);
        const gameName = String(game?.name || gameCode);
        try {
          sessionStorage.setItem(`${GAME_LAUNCH_URL_KEY_PREFIX}${gameCode}`, launchUrl);
          sessionStorage.setItem(`${GAME_LAUNCH_NAME_KEY_PREFIX}${gameCode}`, gameName);
        } catch {
          // ignore storage error
        }
        navigate(`/games/play/${codeForRoute}`, {
          state: { launchUrl, gameName },
        });
      } else {
        setLaunchError('No launch URL returned by server.');
      }
    } catch (err) {
      setLaunchError(err?.response?.data?.message || err?.message || 'Failed to launch game');
    } finally {
      setLaunchingCode('');
    }
  };

  useEffect(() => {
    loadGames();
  }, []);

  const casinoProviders = Array.from(
    new Set(casinoGames.map((g) => String(g.provider || '').trim()).filter(Boolean))
  );

  const filteredCasinoGames =
    selectedProvider === 'all'
      ? casinoGames
      : casinoGames.filter(
          (g) => String(g.provider || '').trim().toLowerCase() === selectedProvider.toLowerCase()
        );

  const visibleCasinoGames = filteredCasinoGames.slice(0, visibleLimit);

  const renderGameCard = (game, index) => {
    const theme = CARD_THEMES[index % CARD_THEMES.length];
    const title = game?.name || 'Unnamed Game';
    const code = String(game?.gameCode || '').trim().toUpperCase();
    const isLaunching = launchingCode === code;

    return (
      <div
        key={game?._id || code || `game-${index}`}
        className="group w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900 transition duration-300 hover:border-white/20"
      >
        <button
          type="button"
          onClick={() => launchGame(game)}
          disabled={isLaunching}
          title={title}
          className={`relative block aspect-[16/10] w-full overflow-hidden rounded-2xl text-left ${
            isLaunching ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
          }`}
        >
          {game?.image ? (
            <img
              src={game.image}
              alt={title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${theme.accent} px-2 text-center text-white/95`}>
              <span className="text-2xl font-bold">{getInitials(title)}</span>
              <span className="mt-1 truncate text-xs font-semibold">{title}</span>
            </div>
          )}
          {isLaunching && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-bold uppercase tracking-wider text-amber-300 backdrop-blur-sm">
              Launching...
            </div>
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#0d1017] px-3 sm:px-6 md:px-8 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] text-white">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div>
          <div className="mb-3">
            <h1 className="text-xl font-bold tracking-tight text-white">Games</h1>
            <p className="mt-0.5 text-xs text-slate-400">Choose a game and start playing.</p>
          </div>
          {launchError && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300">
              <span>{launchError}</span>
              <button
                type="button"
                onClick={() => setLaunchError('')}
                className="!min-h-0 shrink-0 rounded px-1.5 py-0.5 text-rose-300 hover:bg-rose-500/20"
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          )}
          {loading && (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
              {[...Array(6)].map((_, idx) => (
                <div
                  key={`skeleton-${idx}`}
                  className="animate-pulse overflow-hidden rounded-2xl border border-white/10 bg-[#121722]"
                >
                  <div className="h-24 bg-[#1a2234]" />
                  <div className="px-2 py-2">
                    <div className="h-3 w-2/5 rounded bg-[#232d42]" />
                    <div className="mt-1.5 h-2.5 w-1/4 rounded bg-[#1a2234]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-6 text-center text-sm font-medium text-rose-300">
              {error}
            </div>
          )}

          {!loading && !error && (!casinoEnabled || (coreGames.length === 0 && casinoGames.length === 0)) && (
            <div className="rounded-2xl border border-white/10 bg-[#121722] px-4 py-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-300">
                Casino games are currently turned off.
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="!min-h-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Back to Home
              </button>
            </div>
          )}

          {!loading && !error && casinoEnabled && coreGames.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
              {coreGames.map((game, index) => renderGameCard(game, index))}
            </div>
          )}
        </div>

        {!loading && !error && casinoEnabled && casinoGames.length > 0 && (
          <section aria-label="Casino">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-white">Casino</h2>
                  {casinoGames.length > 0 && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950">
                      {filteredCasinoGames.length}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">Live casino &amp; provider games.</p>
              </div>

              {casinoProviders.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedProvider('all')}
                    className={`!min-h-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      selectedProvider === 'all'
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-white/10 bg-[#121722] text-slate-300 hover:border-amber-400/40 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  {casinoProviders.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setSelectedProvider(prov)}
                      className={`!min-h-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                        selectedProvider.toLowerCase() === prov.toLowerCase()
                          ? 'bg-amber-500 text-slate-950'
                          : 'border border-white/10 bg-[#121722] text-slate-300 hover:border-amber-400/40 hover:text-white'
                      }`}
                    >
                      {prettifyText(prov)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredCasinoGames.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {visibleCasinoGames.map((game, index) => renderGameCard(game, index))}
                </div>
                {filteredCasinoGames.length > visibleLimit && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + 24)}
                      className="!min-h-0 rounded-xl border border-amber-400/40 bg-[#121722] px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/15 transition-colors"
                    >
                      Show More ({filteredCasinoGames.length - visibleLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#121722] px-4 py-6 text-center text-sm font-medium text-slate-400">
                Casino games will appear here once Oreng provider credentials are configured.
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default GamesHub;
