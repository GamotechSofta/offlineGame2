import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import { isPastClosingTime, isMarketOpenOnISTDay } from '../utils/marketTiming';
import { useRefreshOnMarketReset } from '../hooks/useRefreshOnMarketReset';

const getStatusBadge = (status, weeklyOff) => {
  if (status === 'closed' && weeklyOff) {
    return {
      text: 'WEEKLY OFF',
      cls: 'bg-red-500/15 text-red-400 border-t border-red-500/20',
      dot: 'bg-red-400',
    };
  }
  if (status === 'closed') {
    return {
      text: 'RUNNING FOR TOMORROW',
      cls: 'bg-red-500/15 text-red-400 border-t border-red-500/20',
      dot: 'bg-red-400',
    };
  }
  if (status === 'running') {
    return {
      text: 'RUNNING FOR CLOSE',
      cls: 'bg-amber-500/15 text-amber-300 border-t border-amber-500/20',
      dot: 'bg-amber-400',
    };
  }
  return {
    text: 'MARKET IS OPEN',
    cls: 'bg-emerald-500/15 text-emerald-400 border-t border-emerald-500/20',
    dot: 'bg-emerald-400',
  };
};

const getTimePeriod = (startingTime) => {
  if (!startingTime) return 'day';
  const [hStr] = String(startingTime).split(':');
  const hour = parseInt(hStr, 10);
  if (!Number.isFinite(hour)) return 'day';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'day';
  return 'night';
};

const MarketCard = ({ market, onOpen }) => {
  const isClickable = market.status === 'open' || market.status === 'running';
  const badge = getStatusBadge(market.status, market.weeklyOff);

  return (
    <article
      onClick={() => isClickable && onOpen(market)}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-xl transition-colors duration-150 ${
        isClickable
          ? 'cursor-pointer bg-[#151a24] border border-white/[0.08] hover:border-white/20'
          : 'cursor-not-allowed bg-[#11151e] border border-white/[0.05] opacity-80'
      }`}
    >
      <div className="px-3.5 pt-3.5 pb-3 text-center">
        <h3 className="truncate text-xs sm:text-[13px] font-bold uppercase tracking-wide text-white">
          {market.gameName}
        </h3>

        <div className="mt-2 tabular-nums text-base sm:text-lg font-bold tracking-[0.14em] text-amber-400">
          {market.result}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[10px] text-slate-300">
          <div className="text-left leading-tight">
            <div className="tabular-nums font-semibold text-white">{market.startingTimeFormatted || '-'}</div>
            <div className="text-[9px] uppercase tracking-wider text-slate-500">Open</div>
          </div>

          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-amber-400">
            <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
            </svg>
          </div>

          <div className="text-right leading-tight">
            <div className="tabular-nums font-semibold text-white">{market.closingTimeFormatted || '-'}</div>
            <div className="text-[9px] uppercase tracking-wider text-slate-500">Close</div>
          </div>
        </div>
      </div>

      <div className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[10px] font-bold tracking-wider uppercase ${badge.cls}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
        <span>{badge.text}</span>
      </div>
    </article>
  );
};

const Section1 = ({ searchQuery = '', onSearchChange, hideSearchInput = false }) => {
  const navigate = useNavigate();
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [showAllPopular, setShowAllPopular] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const formatTime = (time24) => {
    if (!time24) return '';
    const [hours, minutes] = time24.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  const getMarketStatus = (market) => {
    if (!isMarketOpenOnISTDay(market)) {
      return { status: 'closed', timer: null, weeklyOff: true };
    }
    if (isPastClosingTime(market)) {
      return { status: 'closed', timer: null };
    }
    const hasOpening = market.openingNumber && /^\d{3}$/.test(String(market.openingNumber));
    const hasClosing = market.closingNumber && /^\d{3}$/.test(String(market.closingNumber));

    if (hasOpening && hasClosing) {
      return { status: 'closed', timer: null };
    }
    if (hasOpening && !hasClosing) {
      return { status: 'running', timer: null };
    }
    return { status: 'open', timer: null, weeklyOff: false };
  };

  const fetchMarkets = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}/markets/get-markets`);
      const data = await response.json();

      if (data.success) {
        const mainOnly = (data.data || []).filter((m) => m.marketType !== 'startline');
        const transformedMarkets = mainOnly.map((market) => {
          const st = getMarketStatus(market);
          const openingTimeFormatted = formatTime(market.startingTime);
          const closingTimeFormatted = formatTime(market.closingTime);
          return {
            id: market._id,
            gameName: market.marketName,
            timeRange: `${openingTimeFormatted} - ${closingTimeFormatted}`,
            result: market.displayResult || '***-**-***',
            status: st.status,
            timer: st.timer,
            weeklyOff: !!st.weeklyOff,
            winNumber: market.winNumber,
            startingTime: market.startingTime,
            closingTime: market.closingTime,
            betClosureTime: market.betClosureTime ?? 0,
            openingNumber: market.openingNumber,
            closingNumber: market.closingNumber,
            openDays: market.openDays,
            startingTimeFormatted: openingTimeFormatted,
            closingTimeFormatted: closingTimeFormatted,
            period: getTimePeriod(market.startingTime),
          };
        });
        setMarkets(transformedMarkets);
      }
    } catch (error) {
      console.error('Error fetching markets:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMarkets();
    const dataInterval = setInterval(fetchMarkets, 30000);
    return () => clearInterval(dataInterval);
  }, []);

  useRefreshOnMarketReset(fetchMarkets);

  const openMarket = (market) => {
    navigate('/bidoptions', { state: { market } });
  };

  const filteredMarkets = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    return markets.filter((m) => {
      if (q && !String(m.gameName || '').toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'open') return m.status === 'open' || m.status === 'running';
      if (filter === 'close') return m.status === 'closed';
      if (filter === 'morning' || filter === 'day' || filter === 'night') {
        return m.period === filter;
      }
      return true;
    });
  }, [markets, searchQuery, filter]);

  const popularMarkets = useMemo(() => {
    const openFirst = [...filteredMarkets].sort((a, b) => {
      const score = (s) => (s === 'open' ? 0 : s === 'running' ? 1 : 2);
      return score(a.status) - score(b.status);
    });
    return showAllPopular ? openFirst : openFirst.slice(0, 5);
  }, [filteredMarkets, showAllPopular]);

  const filterButtons = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open' },
    { id: 'close', label: 'Closed' },
    { id: 'morning', label: 'Morning' },
    { id: 'day', label: 'Day' },
    { id: 'night', label: 'Night' },
  ];

  return (
    <section id="all-markets" className="w-full space-y-6">
      {/* Search + Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {!hideSearchInput && (
          <div className="relative flex-1 max-w-sm">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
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
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Search markets or games..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#151a24] py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder-slate-500 transition focus:border-white/25 focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-[#151a24] text-slate-400 border border-white/[0.07] hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Popular Markets */}
      {!loading && popularMarkets.length > 0 && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight text-white">
              Popular Markets
            </h2>
            <button
              type="button"
              onClick={() => setShowAllPopular((v) => !v)}
              className="text-xs font-medium text-slate-400 transition hover:text-white"
            >
              {showAllPopular ? 'Show less' : 'View all'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {popularMarkets.map((market) => (
              <MarketCard key={`pop-${market.id}`} market={market} onOpen={openMarket} />
            ))}
          </div>
        </div>
      )}

      {/* All Markets */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight text-white">
            All Markets
          </h2>
          <span className="text-xs tabular-nums text-slate-500">
            {filteredMarkets.length} total
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {[...Array(5)].map((_, idx) => (
              <div
                key={`mkt-skeleton-${idx}`}
                className="h-28 animate-pulse rounded-xl border border-white/[0.06] bg-[#151a24]"
              />
            ))}
          </div>
        ) : filteredMarkets.length === 0 ? (
          <div className="rounded-xl border border-white/[0.06] bg-[#151a24] py-10 text-center text-sm text-slate-400">
            No markets match your filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredMarkets.map((market) => (
              <MarketCard key={market.id} market={market} onOpen={openMarket} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Section1;
