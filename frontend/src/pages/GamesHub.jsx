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
  const [selectedProvider, setSelectedProvider] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [launchingCode, setLaunchingCode] = useState('');

  const loadGames = async () => {
    try {
      setLoading(true);
      setError('');

      const [coreResult, orengResult] = await Promise.allSettled([
        axios.get(`${API_BASE_URL}/games`, { withCredentials: true }),
        axios.get(`${API_BASE_URL}/oreng/games`, { withCredentials: true }),
      ]);

      const nextCoreGames =
        coreResult.status === 'fulfilled' && Array.isArray(coreResult.value?.data?.data)
          ? coreResult.value.data.data
          : [];

      const nextCasinoGames =
        orengResult.status === 'fulfilled' && Array.isArray(orengResult.value?.data?.data)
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

      setCoreGames(nextCoreGames);
      setCasinoGames(nextCasinoGames);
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
        } catch (_) {}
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const casinoProviders = Array.from(
    new Set(casinoGames.map((g) => String(g.provider || '').trim()).filter(Boolean))
  );

  const filteredCasinoGames =
    selectedProvider === 'all'
      ? casinoGames
      : casinoGames.filter(
          (g) => String(g.provider || '').trim().toLowerCase() === selectedProvider.toLowerCase()
        );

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
    <div className="min-h-screen bg-white px-2 sm:px-4 pt-2 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] text-slate-900">
      <div className="w-full space-y-6">
        <div>
          <div className="mb-3">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Games</h1>
            <p className="mt-0.5 text-[11px] text-slate-500">Choose a game and start playing.</p>
          </div>
          {launchError && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <span>{launchError}</span>
              <button
                type="button"
                onClick={() => setLaunchError('')}
                className="shrink-0 rounded px-1.5 py-0.5 text-red-600 hover:bg-red-100"
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          )}
          {loading && (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {[...Array(6)].map((_, idx) => (
                <div
                  key={`skeleton-${idx}`}
                  className="animate-pulse overflow-hidden rounded-2xl border border-white/10 bg-slate-900"
                >
                  <div className="h-24 bg-slate-800" />
                  <div className="px-2 py-2">
                    <div className="h-3 w-2/5 rounded bg-slate-700" />
                    <div className="mt-1.5 h-2.5 w-1/4 rounded bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-6 text-center text-sm font-medium text-red-600">
              {error}
            </div>
          )}

          {!loading && !error && coreGames.length === 0 && casinoGames.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-slate-900 px-4 py-6 text-center text-sm font-medium text-slate-300">
              No games found. Add games and refresh.
            </div>
          )}

          {!loading && !error && coreGames.length > 0 && (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
              {coreGames.map((game, index) => renderGameCard(game, index))}
            </div>
          )}
        </div>

        {!loading && !error && (
          <section aria-label="Casino">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">Casino</h2>
                  {casinoGames.length > 0 && (
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {filteredCasinoGames.length}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">Live casino &amp; provider games.</p>
              </div>

              {casinoProviders.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedProvider('all')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      selectedProvider === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All
                  </button>
                  {casinoProviders.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setSelectedProvider(prov)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        selectedProvider.toLowerCase() === prov.toLowerCase()
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {prettifyText(prov)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredCasinoGames.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
                {filteredCasinoGames.map((game, index) => renderGameCard(game, index))}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm font-medium text-slate-500">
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
