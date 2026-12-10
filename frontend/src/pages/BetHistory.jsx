import React, { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { API_BASE_URL, fetchWithAuth, getAuthHeaders } from '../config/api';
import { getMyWalletTransactions, getOrengBetHistory, getRatesCurrent } from '../api/bets';
import { getMyQuizTicketSummary } from '../api/quizApi';
import { useRefreshOnMarketReset } from '../hooks/useRefreshOnMarketReset';
import { useSectionAutoRefresh } from '../hooks/useSectionAutoRefresh';
import BetHistoryCard from '../components/BetHistoryCard';
import AviatorBetHistoryCard from '../components/AviatorBetHistoryCard';
import FunTimerBetHistoryCard from '../components/FunTimerBetHistoryCard';
import RouletteBetHistoryCard from '../components/RouletteBetHistoryCard';
import CasinoBetHistoryCard from '../components/CasinoBetHistoryCard';
import LotteryTicketHistoryCard from '../components/LotteryTicketHistoryCard';

const safeParse = (raw, fallback) => {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const formatTxnTime = (iso) => {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const time = d
      .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
      .replace(/\s+/g, ' ')
      .toUpperCase();
    return `${date}, ${time}`;
  } catch {
    return '—';
  }
};

const formatCurrency = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '₹0';
  return `₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const shortId = (id) => {
  const s = (id ?? '').toString().trim();
  if (!s) return '—';
  return s.length <= 8 ? s : s.slice(-8);
};

const shortGameLabel = (label) => {
  const s = String(label || '').trim();
  if (!s) return 'Bet';
  if (s === 'Single Digit') return 'Digit';
  return s;
};

const renderBetNumber = (val) => {
  const s = (val ?? '').toString().trim();
  if (/^\d{2}$/.test(s)) return `${s[0]}·${s[1]}`;
  return s || '-';
};

const sumDigits = (str) => [...String(str)].reduce((acc, c) => acc + (Number(c) || 0), 0);
const lastDigit = (str) => sumDigits(str) % 10;
const normalizeMarketName = (s) => (s || '').toString().trim().toLowerCase();

const detectGameName = (text) => {
  const s = normalizeMarketName(text);
  if (s.includes('aviator')) return 'Aviator';
  if (s.includes('funtimer') || s.includes('fun timer')) return 'FunTimer';
  if (s.includes('roulette')) return 'Roulette';
  return '';
};

const parseRoundId = (text) => {
  const s = String(text || '');
  const m = s.match(/roundId=([^|]+)/i);
  return m && m[1] ? String(m[1]).trim() : '';
};

const parseGameBetNumber = (txn) => {
  const directCandidates = [
    txn?.betNumber,
    txn?.selectedNumber,
    txn?.betNo,
    txn?.bet_no,
    txn?.number,
    txn?.selection,
    txn?.selectedNo,
    txn?.bet?.betNumber,
    txn?.bet?.selectedNumber,
    txn?.bet?.betNo,
    txn?.bet?.bet_no,
    txn?.bet?.number,
    txn?.bet?.selection,
    txn?.bet?.selectedNo,
  ];
  for (const candidate of directCandidates) {
    const value = String(candidate ?? '').trim();
    if (value) return value;
  }
  const source = [txn?.description, txn?.bet?.description, txn?.bet?.marketName].filter(Boolean).join(' | ');
  const patterns = [
    /(?:bet(?:\s*no|\s*number)?|number|selectedNumber|selection|selected\s*no|bet_on|bet no)\s*[:=-]\s*([a-z0-9_-]+)/i,
    /\b(?:on|num(?:ber)?|bet)\s+([a-z0-9_-]+)/i,
    /([a-z0-9_-]+)\s*(?:number|no)\b/i,
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (match?.[1]) return String(match[1]).trim();
  }
  return '';
};

const detectTransactionGameName = (txn) =>
  detectGameName(txn?.description || '') ||
  detectGameName(txn?.bet?.marketName || '') ||
  detectGameName(txn?.marketName || '') ||
  detectGameName(txn?.gameName || '');

const buildGameRoundRows = (transactions, gameName) => {
  const debitRows = [];
  const knownRoundIds = new Set();
  const byRef = new Map();
  const byRound = new Map();

  for (const t of transactions || []) {
    const desc = String(t?.description || '');
    const g = detectGameName(desc) || detectGameName(t?.bet?.marketName || '');
    const type = String(t?.type || '').toLowerCase();
    if (type !== 'debit' || g !== gameName) continue;

    const roundId = parseRoundId(desc);
    const refId = String(t?.referenceId || '').trim();
    const key = refId || String(t?._id || '').trim();
    if (!key) continue;
    if (roundId) knownRoundIds.add(roundId);

    const row = {
      key,
      betId: key,
      roundId: roundId || '',
      refId: refId || '',
      betAmount: Number(t?.amount || 0) || 0,
      cashOutAmount: null,
      createdAt: t?.createdAt || null,
      gameName,
      betNumber: parseGameBetNumber(t),
    };
    const idx = debitRows.push(row) - 1;
    if (refId) byRef.set(refId, idx);
    if (roundId) {
      const arr = byRound.get(roundId) || [];
      arr.push(idx);
      byRound.set(roundId, arr);
    }
  }

  for (const t of transactions || []) {
    const type = String(t?.type || '').toLowerCase();
    if (type !== 'credit') continue;
    const desc = String(t?.description || '');
    const creditRoundId = parseRoundId(desc);
    const creditRef = String(t?.referenceId || '').trim();
    const directGame = detectTransactionGameName(t);

    if (directGame && directGame !== gameName) continue;
    if (!directGame && !creditRef && !(creditRoundId && knownRoundIds.has(creditRoundId))) continue;

    let matchIndex = -1;
    if (creditRef && byRef.has(creditRef)) {
      matchIndex = byRef.get(creditRef);
    } else if (creditRoundId && knownRoundIds.has(creditRoundId) && byRound.has(creditRoundId)) {
      const candidates = byRound.get(creditRoundId) || [];
      matchIndex = candidates.find((i) => debitRows[i] && debitRows[i].cashOutAmount == null) ?? candidates[0] ?? -1;
    }
    if (matchIndex < 0 || !debitRows[matchIndex]) continue;

    const amount = Number(t?.amount || 0) || 0;
    if (amount > 0) debitRows[matchIndex].cashOutAmount = amount;
    if (!debitRows[matchIndex].createdAt || new Date(t?.createdAt || 0).getTime() > new Date(debitRows[matchIndex].createdAt || 0).getTime()) {
      debitRows[matchIndex].createdAt = t?.createdAt || debitRows[matchIndex].createdAt;
    }
  }

  return debitRows
    .filter((x) => Number.isFinite(Number(x.betAmount)))
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .map((x, i) => ({
      ...x,
      index: i + 1,
      timeFormatted: formatTxnTime(x.createdAt),
    }));
};

const buildAggregatedGameRoundRows = (transactions, gameName) => {
  const grouped = new Map();
  const knownRoundIds = new Set();

  const ensureRow = (groupKey, txn, fallbackGameName = gameName) => {
    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        key: groupKey,
        betId: groupKey,
        roundId: groupKey,
        refId: String(txn?.referenceId || '').trim(),
        betAmount: 0,
        cashOutAmount: 0,
        createdAt: txn?.createdAt || null,
        gameName: fallbackGameName,
        betNumber: parseGameBetNumber(txn),
      });
    }
    return grouped.get(groupKey);
  };

  const allTransactions = Array.isArray(transactions) ? transactions : [];

  for (const txn of allTransactions) {
    if (String(txn?.type || '').toLowerCase() !== 'debit') continue;
    const desc = String(txn?.description || '');
    if (detectTransactionGameName(txn) !== gameName) continue;
    const roundId = parseRoundId(desc);
    const groupKey = String(roundId || txn?.referenceId || txn?._id || '').trim();
    if (!groupKey) continue;

    knownRoundIds.add(groupKey);
    const row = ensureRow(groupKey, txn, gameName);
    row.betAmount += Number(txn?.amount || 0) || 0;
    if (!row.betNumber) row.betNumber = parseGameBetNumber(txn);
    if (!row.createdAt || new Date(txn?.createdAt || 0).getTime() > new Date(row.createdAt || 0).getTime()) {
      row.createdAt = txn?.createdAt || row.createdAt;
    }
  }

  for (const txn of allTransactions) {
    if (String(txn?.type || '').toLowerCase() !== 'credit') continue;
    const desc = String(txn?.description || '');
    const detectedGame = detectTransactionGameName(txn);
    const roundId = parseRoundId(desc);
    const groupKey = String(roundId || txn?.referenceId || txn?._id || '').trim();
    if (!groupKey) continue;

    const belongsToGame = detectedGame === gameName || (!detectedGame && knownRoundIds.has(groupKey));
    if (!belongsToGame || !knownRoundIds.has(groupKey)) continue;

    const row = ensureRow(groupKey, txn, gameName);
    row.cashOutAmount += Number(txn?.amount || 0) || 0;
    if (!row.createdAt || new Date(txn?.createdAt || 0).getTime() > new Date(row.createdAt || 0).getTime()) {
      row.createdAt = txn?.createdAt || row.createdAt;
    }
  }

  return Array.from(grouped.values())
    .filter((row) => Number(row.betAmount || 0) > 0)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .map((row, index) => ({
      ...row,
      index: index + 1,
      timeFormatted: formatTxnTime(row.createdAt),
    }));
};

const inferBetKind = (betNumberRaw) => {
  const s = (betNumberRaw ?? '').toString().trim();
  if (!s) return 'unknown';
  if (s.includes('-')) {
    const [a, b] = s.split('-').map((x) => (x || '').trim());
    if (/^\d{3}$/.test(a) && /^\d{3}$/.test(b)) return 'full-sangam';
    if (/^\d{3}$/.test(a) && /^\d$/.test(b)) return 'half-sangam-open';
    if (/^\d$/.test(a) && /^\d{3}$/.test(b)) return 'half-sangam-close';
    return 'unknown';
  }
  if (/^\d$/.test(s)) return 'digit';
  if (/^\d{2}$/.test(s)) return 'jodi';
  if (/^\d{3}$/.test(s)) return 'panna';
  return 'unknown';
};

const BET_TYPE_LABELS = {
  single: 'Single Digit',
  jodi: 'Jodi',
  panna: 'Panna',
  'sp-motor': 'SP Motor',
  'dp-motor': 'DP Motor',
  't-motor': 'T Motor',
  'half-sangam': 'Half Sangam',
  'full-sangam': 'Full Sangam',
  'odd-even': 'Odd Even',
  'sp-common': 'SP Common',
  'cp-common': 'CP (Common Pana)',
  'dp-common': 'DP Common',
  chart: 'Chart Game',
};

const DEFAULT_RATES = { single: 10, jodi: 100, singlePatti: 150, doublePatti: 300, triplePatti: 1000, halfSangam: 5000, fullSangam: 10000 };
const rateNum = (val, def) => (Number.isFinite(Number(val)) && Number(val) >= 0 ? Number(val) : def);

const getPayoutMultiplier = (kind, betNumberRaw, ratesMap) => {
  const r = ratesMap && typeof ratesMap === 'object' ? ratesMap : DEFAULT_RATES;
  if (kind === 'digit') return rateNum(r.single, DEFAULT_RATES.single);
  if (kind === 'jodi') return rateNum(r.jodi, DEFAULT_RATES.jodi);
  if (kind === 'half-sangam-open' || kind === 'half-sangam-close') return rateNum(r.halfSangam, DEFAULT_RATES.halfSangam);
  if (kind === 'full-sangam') return rateNum(r.fullSangam, DEFAULT_RATES.fullSangam);
  if (kind === 'panna') {
    const s = (betNumberRaw ?? '').toString().trim();
    if (/^\d{3}$/.test(s)) {
      const a = s[0], b = s[1], c = s[2];
      if (a === b && b === c) return rateNum(r.triplePatti, DEFAULT_RATES.triplePatti);
      if (a === b || b === c || a === c) return rateNum(r.doublePatti, DEFAULT_RATES.doublePatti);
      return rateNum(r.singlePatti, DEFAULT_RATES.singlePatti);
    }
  }
  return 0;
};

const evaluateBet = ({ market, betNumberRaw, amount, session, ratesMap }) => {
  const opening = market?.openingNumber && /^\d{3}$/.test(String(market.openingNumber)) ? String(market.openingNumber) : null;
  const closing = market?.closingNumber && /^\d{3}$/.test(String(market.closingNumber)) ? String(market.closingNumber) : null;
  const openDigit = opening ? String(lastDigit(opening)) : null;
  const closeDigit = closing ? String(lastDigit(closing)) : null;
  const jodi = openDigit != null && closeDigit != null ? `${openDigit}${closeDigit}` : null;

  const betNumber = (betNumberRaw ?? '').toString().trim();
  const kind = inferBetKind(betNumber);
  const sess = (session || '').toString().trim().toUpperCase();

  const declared =
    kind === 'digit'
      ? (sess === 'OPEN' ? !!openDigit : sess === 'CLOSE' ? !!closeDigit : !!(openDigit && closeDigit))
      : kind === 'panna'
        ? (sess === 'OPEN' ? !!opening : sess === 'CLOSE' ? !!closing : !!(opening && closing))
        : kind === 'jodi'
          ? !!jodi
          : kind === 'half-sangam-open'
            ? !!(opening && openDigit)
            : kind === 'half-sangam-close' || kind === 'full-sangam'
              ? !!(opening && closing)
              : false;

  if (!declared) return { state: 'pending', kind, payout: 0 };

  let won = false;
  if (kind === 'digit') {
    if (sess === 'OPEN') won = betNumber === openDigit;
    else if (sess === 'CLOSE') won = betNumber === closeDigit;
    else won = betNumber === openDigit || betNumber === closeDigit;
  } else if (kind === 'jodi') {
    won = betNumber === jodi;
  } else if (kind === 'panna') {
    if (sess === 'OPEN') won = betNumber === opening;
    else if (sess === 'CLOSE') won = betNumber === closing;
    else won = betNumber === opening || betNumber === closing;
  } else if (kind === 'full-sangam') {
    won = betNumber === `${opening}-${closing}`;
  } else if (kind === 'half-sangam-open') {
    won = betNumber === `${opening}-${openDigit}`;
  } else if (kind === 'half-sangam-close') {
    won = betNumber === `${openDigit}-${closing}`;
  }

  if (!won) return { state: 'lost', kind, payout: 0 };

  const mul = getPayoutMultiplier(kind, betNumber, ratesMap);
  const payout = mul > 0 ? (Number(amount) || 0) * mul : 0;
  return { state: 'won', kind, payout };
};

const normalizeCategoryTab = (rawGame, scope) => {
  const q = normalizeMarketName(rawGame);
  if (q === 'matka' || q === 'markets') return 'markets';
  if (q === 'lottery' || q === 'lottery2d' || q === 'lottery3d' || q === '2d' || q === '3d') return 'lottery';
  if (
    q === 'casino' ||
    q === 'oreng' ||
    q === 'casino-games' ||
    q === 'aviator' ||
    q === 'funtimer' ||
    q === 'fun-timer' ||
    q === 'fun timer' ||
    q === 'roulette'
  ) {
    return 'casino';
  }
  if (scope === 'games' || scope === 'game') return 'casino';
  return 'all';
};

const normalizeInitialGameFilter = (rawGame) => {
  const q = normalizeMarketName(rawGame);
  if (q === 'aviator') return 'Aviator';
  if (q === 'funtimer' || q === 'fun-timer' || q === 'fun timer') return 'FunTimer';
  if (q === 'roulette') return 'Roulette';
  if (q === 'lottery2d' || q === '2d' || q === 'lottery-2d') return '2D Lottery';
  if (q === 'lottery3d' || q === '3d' || q === 'lottery-3d') return '3D Lottery';
  return 'all';
};

const CATEGORY_TABS = [
  { id: 'all', label: 'All Bets' },
  { id: 'markets', label: 'Markets' },
  { id: 'casino', label: 'Casino & Games' },
  { id: 'lottery', label: 'Lottery' },
];

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest First' },
  { id: 'oldest', label: 'Oldest First' },
  { id: 'won-first', label: 'Won First' },
  { id: 'highest-stake', label: 'Highest Stake' },
  { id: 'highest-win', label: 'Highest Win' },
];

const CATEGORY_BADGE_TONE = {
  markets: 'border-amber-400/35 bg-amber-500/10 text-amber-300',
  casino: 'border-sky-400/35 bg-sky-500/10 text-sky-300',
  lottery: 'border-purple-400/35 bg-purple-500/10 text-purple-300',
};

const STATUS_BADGE_TONE = {
  won: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  lost: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  pending: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
};

const BetHistory = ({ pageTitle = 'Bet History', marketScope = null } = {}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const qp = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const queryScope = (qp.get('scope') || '').toString().trim().toLowerCase();
  const queryTitle = (qp.get('title') || '').toString().trim();
  const queryGame = (qp.get('game') || qp.get('tab') || '').toString().trim();
  const effectiveScope = (marketScope || queryScope || '').toString().trim().toLowerCase();

  const [activeCategory, setActiveCategory] = useState(() => normalizeCategoryTab(queryGame, effectiveScope));
  const [statusFilter, setStatusFilter] = useState('all'); // all | won | lost | pending
  const [sortBy, setSortBy] = useState('newest');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGameFilter, setSelectedGameFilter] = useState(() => normalizeInitialGameFilter(queryGame));

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedSessions, setSelectedSessions] = useState([]);
  const [selectedMarkets, setSelectedMarkets] = useState([]);
  const [draftSessions, setDraftSessions] = useState([]);
  const [draftMarkets, setDraftMarkets] = useState([]);
  const [copiedId, setCopiedId] = useState('');

  const [markets, setMarkets] = useState([]);
  const [ratesMap, setRatesMap] = useState(null);
  const [myBets, setMyBets] = useState([]);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [casinoTransactions, setCasinoTransactions] = useState([]);
  const [lottery2dTickets, setLottery2dTickets] = useState([]);
  const [lottery3dTickets, setLottery3dTickets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setActiveCategory(normalizeCategoryTab(queryGame, effectiveScope));
    setSelectedGameFilter(normalizeInitialGameFilter(queryGame));
  }, [queryGame, effectiveScope]);

  const userId = useMemo(() => {
    const u = safeParse(localStorage.getItem('user') || 'null', null);
    return u?._id || u?.id || u?.userId || u?.userid || u?.user_id || u?.uid || null;
  }, []);

  const refreshBetHistoryData = useCallback(async (background = false) => {
    if (!background) setIsLoading(true);
    try {
      const [marketsRes, betsRes, walletRes, casinoRes, lot2dRes, lot3dRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/markets/get-markets`).then((r) => r.json()),
        fetchWithAuth(`${API_BASE_URL}/bets/my-history`, { headers: getAuthHeaders() }).then((r) =>
          r.status === 401 ? { success: false, data: [] } : r.json()
        ),
        getMyWalletTransactions(1000),
        getOrengBetHistory(300),
        getMyQuizTicketSummary(300, '2d'),
        getMyQuizTicketSummary(300, '3d'),
      ]);

      const apply = () => {
        if (marketsRes.status === 'fulfilled' && marketsRes.value?.success && Array.isArray(marketsRes.value?.data)) {
          setMarkets(marketsRes.value.data);
        }
        if (betsRes.status === 'fulfilled' && betsRes.value?.success && Array.isArray(betsRes.value?.data)) {
          setMyBets(betsRes.value.data);
        } else if (!background) {
          setMyBets([]);
        }
        if (walletRes.status === 'fulfilled' && walletRes.value?.success && Array.isArray(walletRes.value?.data)) {
          setWalletTransactions(walletRes.value.data);
        }
        if (casinoRes.status === 'fulfilled' && casinoRes.value?.success && Array.isArray(casinoRes.value?.data)) {
          setCasinoTransactions(casinoRes.value.data);
        }
        if (lot2dRes.status === 'fulfilled' && lot2dRes.value?.success && Array.isArray(lot2dRes.value?.data)) {
          setLottery2dTickets(lot2dRes.value.data);
        }
        if (lot3dRes.status === 'fulfilled' && lot3dRes.value?.success && Array.isArray(lot3dRes.value?.data)) {
          setLottery3dTickets(lot3dRes.value.data);
        }
      };

      if (background) startTransition(apply);
      else apply();
    } finally {
      if (!background) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBetHistoryData(false);
  }, [refreshBetHistoryData]);

  useSectionAutoRefresh({
    enabled: !!userId,
    intervalMs: 30000,
    immediate: false,
    onRefresh: () => void refreshBetHistoryData(true),
  });

  useRefreshOnMarketReset(() => void refreshBetHistoryData(true));

  useEffect(() => {
    let alive = true;
    getRatesCurrent().then((result) => {
      if (!alive) return;
      if (result?.success && result?.data) setRatesMap(result.data);
    });
    return () => { alive = false; };
  }, []);

  const marketByName = useMemo(() => {
    const map = new Map();
    for (const m of markets || []) {
      map.set(normalizeMarketName(m?.marketName), m);
    }
    return map;
  }, [markets]);

  const isStarlineMarketName = (marketTitle) => {
    const k = normalizeMarketName(marketTitle);
    return k.includes('starline') || k.includes('startline') || k.includes('star line') || k.includes('start line');
  };

  // Build unified normalized entries per category
  const matkaItems = useMemo(() => {
    const isStarScope = effectiveScope === 'starline' || effectiveScope === 'startline';
    return (myBets || [])
      .filter((b) => {
        const marketTitle = (b?.marketId?.marketName || '').toString().trim() || 'MARKET';
        const isStar = isStarlineMarketName(marketTitle);
        return isStarScope ? isStar : !isStar;
      })
      .map((b, idx) => {
        const session = String(b?.betOn || '').trim().toUpperCase();
        const marketTitle = (b?.marketId?.marketName || '').toString().trim() || 'MARKET';
        const marketKey = normalizeMarketName(marketTitle);
        const typeKey = String(b?.betType || '').toLowerCase();
        const labelKey = BET_TYPE_LABELS[typeKey] || String(b?.betType || 'Bet');
        const stake = Number(b?.amount) || 0;
        const fromList = marketByName.get(marketKey);
        const pop = b?.marketId && typeof b.marketId === 'object' ? b.marketId : null;
        const mergedMarket = {
          openingNumber: fromList?.openingNumber ?? pop?.openingNumber,
          closingNumber: fromList?.closingNumber ?? pop?.closingNumber,
        };
        const computed = evaluateBet({
          market: mergedMarket,
          betNumberRaw: b?.betNumber,
          amount: stake,
          session,
          ratesMap,
        });
        const storedState = b?.status === 'won' ? 'won' : b?.status === 'lost' ? 'lost' : '';
        const storedPayout = Number(b?.payout) || 0;
        const verdict =
          storedState === 'won' || storedState === 'lost'
            ? { ...computed, state: storedState, payout: storedPayout }
            : computed;

        const status = verdict.state === 'won' ? 'won' : verdict.state === 'lost' ? 'lost' : 'pending';
        const payout = status === 'won' ? Number(verdict.payout) || 0 : 0;
        const net = status === 'won' ? payout - stake : status === 'lost' ? -stake : null;
        const betId = b?._id || `${marketTitle}-${b?.createdAt || ''}-${idx}`;
        const timestamp = new Date(b?.createdAt || 0).getTime() || 0;
        const pick = b?.betNumber != null ? renderBetNumber(b.betNumber) : '—';

        return {
          uid: `matka-${betId}`,
          category: 'markets',
          categoryBadge: 'MATKA',
          status,
          statusLabel: status === 'won' ? 'Won' : status === 'lost' ? 'Lost' : 'Pending',
          stake,
          payout,
          net,
          timestamp,
          timeFormatted: formatTxnTime(b?.createdAt),
          session,
          marketKey,
          marketTitle,
          gameName: marketTitle,
          title: marketTitle,
          subtitle: `${shortGameLabel(labelKey)}${session ? ` · ${session}` : ''}`,
          pick,
          refId: betId,
          searchText: `${marketTitle} ${labelKey} ${b?.betNumber || ''} ${betId} ${session}`.toLowerCase(),
          renderCard: (displayIndex) => (
            <BetHistoryCard
              key={`matka-${betId}`}
              index={displayIndex}
              betId={betId}
              session={session}
              marketTitle={marketTitle.toUpperCase()}
              gameLabel={shortGameLabel(labelKey)}
              betValue={pick}
              betAmount={stake}
              winPayout={payout}
              statusLabel={status === 'won' ? 'Win' : status === 'lost' ? 'Lost' : 'Pending'}
              timeFormatted={formatTxnTime(b?.createdAt)}
            />
          ),
        };
      });
  }, [myBets, marketByName, ratesMap, effectiveScope]);

  const casinoItems = useMemo(() => {
    return (casinoTransactions || []).map((tx, idx) => {
      const stake = Number(tx?.bet || 0) || 0;
      const win = Number(tx?.win || 0) || 0;
      const netDelta = Number.isFinite(Number(tx?.netDelta)) ? Number(tx.netDelta) : win - stake;
      const isRefund = String(tx?.gameType || '').toLowerCase() === 'refund';
      const isWon = !isRefund && (win > stake || (stake === 0 && win > 0));
      const isPush = !isRefund && stake > 0 && win === stake;
      const status = isRefund || isPush ? 'pending' : isWon ? 'won' : 'lost';
      const timestamp = new Date(tx?.createdAt || 0).getTime() || 0;
      const idKey = tx?._id || tx?.tranid || `casino-${idx}`;
      const gameName = String(tx?.gameName || 'Casino Game').trim();
      const refId = tx?.roundId || tx?.tranid;

      return {
        uid: `casino-${idKey}`,
        category: 'casino',
        categoryBadge: String(tx?.provider || 'CASINO').toUpperCase(),
        status,
        statusLabel: isRefund ? 'Refund' : isPush ? 'Push' : isWon ? 'Won' : 'Lost',
        stake,
        payout: win,
        net: netDelta,
        timestamp,
        timeFormatted: formatTxnTime(tx?.createdAt),
        gameName,
        title: gameName,
        subtitle: String(tx?.gameType || 'play'),
        pick: tx?.roundId ? `Rnd ${shortId(tx.roundId)}` : '—',
        refId,
        searchText: `${gameName} ${tx?.provider || ''} ${tx?.gameType || ''} ${tx?.roundId || ''} ${tx?.tranid || ''}`.toLowerCase(),
        renderCard: (displayIndex) => (
          <CasinoBetHistoryCard
            key={`casino-${idKey}`}
            index={displayIndex}
            tranid={tx?.tranid}
            roundId={tx?.roundId}
            gameName={gameName}
            provider={tx?.provider}
            gameType={tx?.gameType}
            bet={stake}
            win={win}
            netDelta={netDelta}
            timeFormatted={formatTxnTime(tx?.createdAt)}
          />
        ),
      };
    });
  }, [casinoTransactions]);

  const buildLotteryItems = useCallback((tickets, category, modeLabel) => {
    return (tickets || []).map((t, idx) => {
      const stake = Number(t?.totalStake) || 0;
      const payout = Number(t?.totalWinPayout) || 0;
      const out = String(t?.outcome || 'pending').toLowerCase();
      const status = out === 'win' ? 'won' : out === 'loss' || out === 'lost' ? 'lost' : 'pending';
      const net = status === 'won' ? payout - stake : status === 'lost' ? -stake : null;
      const timestamp = new Date(t?.createdAt || 0).getTime() || 0;
      const idKey = `${category}-${t?.ticketId || idx}-${t?.slotStartIso || ''}`;
      const quizSuffix = Array.isArray(t?.quizzes) && t.quizzes.length > 0 ? ` · Q${t.quizzes.slice(0, 3).join(',')}` : '';

      return {
        uid: idKey,
        category,
        categoryBadge: modeLabel.toUpperCase(),
        status,
        statusLabel: status === 'won' ? 'Won' : status === 'lost' ? 'Lost' : 'Pending',
        stake,
        payout,
        net,
        timestamp,
        timeFormatted: formatTxnTime(t?.createdAt),
        gameName: modeLabel,
        title: `${modeLabel} · ${t?.drawLabelEnd || 'Draw'}`,
        subtitle: `${t?.totalBets || 0} ${Number(t?.totalBets) === 1 ? 'Line' : 'Lines'}${quizSuffix}`,
        pick: `${t?.totalBets || 0} Picks`,
        refId: t?.ticketId,
        searchText: `${modeLabel} ${t?.ticketId || ''} ${t?.drawLabelEnd || ''} ${(t?.quizzes || []).join(' ')}`.toLowerCase(),
        renderCard: (displayIndex) => (
          <LotteryTicketHistoryCard
            key={idKey}
            index={displayIndex}
            ticketId={t?.ticketId}
            modeLabel={modeLabel}
            drawLabel={t?.drawLabelEnd}
            totalBets={t?.totalBets}
            totalStake={stake}
            totalWinPayout={payout}
            outcome={t?.outcome}
            quizzes={t?.quizzes}
            timeFormatted={formatTxnTime(t?.createdAt)}
          />
        ),
      };
    });
  }, []);

  const lottery2dItems = useMemo(() => buildLotteryItems(lottery2dTickets, 'lottery', '2D Lottery'), [lottery2dTickets, buildLotteryItems]);
  const lottery3dItems = useMemo(() => buildLotteryItems(lottery3dTickets, 'lottery', '3D Lottery'), [lottery3dTickets, buildLotteryItems]);

  const aviatorItems = useMemo(() => {
    return buildGameRoundRows(walletTransactions, 'Aviator').map((row, idx) => {
      const stake = Number(row.betAmount || 0) || 0;
      const payout = Number(row.cashOutAmount || 0) || 0;
      const status = payout > stake || (stake === 0 && payout > 0) ? 'won' : stake > payout ? 'lost' : 'pending';
      const timestamp = new Date(row.createdAt || 0).getTime() || 0;
      return {
        uid: `aviator-${row.key}-${idx}`,
        category: 'casino',
        categoryBadge: 'AVIATOR',
        status,
        statusLabel: status === 'won' ? 'Won' : status === 'lost' ? 'Lost' : 'Pending',
        stake,
        payout,
        net: payout - stake,
        timestamp,
        timeFormatted: row.timeFormatted,
        gameName: 'Aviator',
        title: 'Aviator Crash',
        subtitle: 'Instant Cashout',
        pick: 'Cashout',
        refId: row.betId,
        searchText: `aviator ${row.betId || ''} ${row.roundId || ''}`.toLowerCase(),
        renderCard: (displayIndex) => (
          <AviatorBetHistoryCard
            key={`aviator-${row.key}-${idx}`}
            index={displayIndex}
            betId={row.betId}
            betAmount={stake}
            cashOutAmount={row.cashOutAmount}
            timeFormatted={row.timeFormatted}
          />
        ),
      };
    });
  }, [walletTransactions]);

  const funTimerItems = useMemo(() => {
    return buildAggregatedGameRoundRows(walletTransactions, 'FunTimer').map((row, idx) => {
      const stake = Number(row.betAmount || 0) || 0;
      const payout = Number(row.cashOutAmount || 0) || 0;
      const status = payout > stake ? 'won' : 'lost';
      const timestamp = new Date(row.createdAt || 0).getTime() || 0;
      return {
        uid: `funtimer-${row.key}-${idx}`,
        category: 'casino',
        categoryBadge: 'FUNTIMER',
        status,
        statusLabel: status === 'won' ? 'Won' : 'Lost',
        stake,
        payout,
        net: payout - stake,
        timestamp,
        timeFormatted: row.timeFormatted,
        gameName: 'FunTimer',
        title: 'FunTimer',
        subtitle: 'Timer Round',
        pick: row.betNumber || 'Round',
        refId: row.betId,
        searchText: `funtimer ${row.betNumber || ''} ${row.betId || ''}`.toLowerCase(),
        renderCard: (displayIndex) => (
          <FunTimerBetHistoryCard
            key={`funtimer-${row.key}-${idx}`}
            index={displayIndex}
            betId={row.betId}
            betNumber={row.betNumber}
            betAmount={stake}
            winAmount={payout}
            statusLabel={status === 'won' ? 'Won' : 'Lost'}
            timeFormatted={row.timeFormatted}
          />
        ),
      };
    });
  }, [walletTransactions]);

  const rouletteItems = useMemo(() => {
    return buildGameRoundRows(walletTransactions, 'Roulette').map((row, idx) => {
      const stake = Number(row.betAmount || 0) || 0;
      const payout = Number(row.cashOutAmount || 0) || 0;
      const isWon = payout > stake || (stake === 0 && payout > 0);
      const isPush = stake > 0 && payout === stake;
      const status = isWon ? 'won' : isPush ? 'pending' : 'lost';
      const timestamp = new Date(row.createdAt || 0).getTime() || 0;
      return {
        uid: `roulette-${row.key}-${idx}`,
        category: 'casino',
        categoryBadge: 'ROULETTE',
        status,
        statusLabel: isWon ? 'Won' : isPush ? 'Push' : 'Lost',
        stake,
        payout,
        net: payout - stake,
        timestamp,
        timeFormatted: row.timeFormatted,
        gameName: 'Roulette',
        title: 'Roulette',
        subtitle: 'Wheel Spin',
        pick: row.betNumber || '—',
        refId: row.betId,
        searchText: `roulette ${row.betNumber || ''} ${row.betId || ''}`.toLowerCase(),
        renderCard: (displayIndex) => (
          <RouletteBetHistoryCard
            key={`roulette-${row.key}-${idx}`}
            index={displayIndex}
            betId={row.betId}
            betNumber={row.betNumber}
            betAmount={stake}
            winAmount={payout}
            timeFormatted={row.timeFormatted}
          />
        ),
      };
    });
  }, [walletTransactions]);

  const allItems = useMemo(
    () => [
      ...matkaItems,
      ...casinoItems,
      ...lottery2dItems,
      ...lottery3dItems,
      ...aviatorItems,
      ...funTimerItems,
      ...rouletteItems,
    ],
    [matkaItems, casinoItems, lottery2dItems, lottery3dItems, aviatorItems, funTimerItems, rouletteItems]
  );

  const categoryCounts = useMemo(
    () => ({
      all: allItems.length,
      markets: matkaItems.length,
      casino: casinoItems.length + aviatorItems.length + funTimerItems.length + rouletteItems.length,
      lottery: lottery2dItems.length + lottery3dItems.length,
    }),
    [allItems.length, matkaItems.length, casinoItems.length, aviatorItems.length, funTimerItems.length, rouletteItems.length, lottery2dItems.length, lottery3dItems.length]
  );

  const gameFilterOptions = useMemo(() => {
    const source = activeCategory === 'all' ? allItems : allItems.filter((item) => item.category === activeCategory);
    const names = Array.from(new Set(source.map((item) => item.gameName).filter(Boolean)));
    names.sort((a, b) => a.localeCompare(b));
    return names;
  }, [allItems, activeCategory]);

  const marketOptions = useMemo(() => {
    const isStarScope = effectiveScope === 'starline' || effectiveScope === 'startline';
    const fromApi = (markets || []).map((m) => (m?.marketName || '').toString().trim()).filter(Boolean);
    const fromHistory = matkaItems.map((x) => x.marketTitle).filter(Boolean);
    const uniq = Array.from(new Set([...fromApi, ...fromHistory])).filter((name) =>
      isStarScope ? isStarlineMarketName(name) : !isStarlineMarketName(name)
    );
    uniq.sort((a, b) => a.localeCompare(b));
    return uniq.map((label) => ({ label, key: normalizeMarketName(label) }));
  }, [markets, matkaItems, effectiveScope]);

  const categoryItems = useMemo(() => {
    let base = allItems;
    if (activeCategory !== 'all') {
      base = allItems.filter((item) => item.category === activeCategory);
    }
    if (selectedGameFilter !== 'all') {
      base = base.filter((item) => item.gameName === selectedGameFilter);
    }
    if ((activeCategory === 'markets' || activeCategory === 'all') && (selectedSessions.length > 0 || selectedMarkets.length > 0)) {
      base = base.filter((item) => {
        if (item.category !== 'markets') return selectedSessions.length === 0 && selectedMarkets.length === 0;
        if (selectedSessions.length > 0 && !selectedSessions.includes(item.session)) return false;
        if (selectedMarkets.length > 0 && !selectedMarkets.includes(item.marketKey)) return false;
        return true;
      });
    }
    const q = searchTerm.trim().toLowerCase();
    if (q) {
      base = base.filter((item) => item.searchText.includes(q));
    }
    return base;
  }, [allItems, activeCategory, selectedGameFilter, selectedSessions, selectedMarkets, searchTerm]);

  const statusCounts = useMemo(() => {
    let won = 0;
    let lost = 0;
    let pending = 0;
    for (const item of categoryItems) {
      if (item.status === 'won') won++;
      else if (item.status === 'lost') lost++;
      else pending++;
    }
    return { all: categoryItems.length, won, lost, pending };
  }, [categoryItems]);

  const sortedVisibleItems = useMemo(() => {
    const filtered =
      statusFilter === 'all' ? categoryItems : categoryItems.filter((item) => item.status === statusFilter);

    const list = [...filtered];
    const winRank = (s) => (s === 'won' ? 0 : s === 'pending' ? 1 : 2);

    list.sort((a, b) => {
      if (sortBy === 'oldest') return a.timestamp - b.timestamp;
      if (sortBy === 'highest-stake') return b.stake - a.stake || b.timestamp - a.timestamp;
      if (sortBy === 'highest-win') return b.payout - a.payout || b.timestamp - a.timestamp;
      if (sortBy === 'won-first') {
        const r = winRank(a.status) - winRank(b.status);
        return r !== 0 ? r : b.timestamp - a.timestamp;
      }
      return b.timestamp - a.timestamp;
    });
    return list;
  }, [categoryItems, statusFilter, sortBy]);

  const PAGE_SIZE = 25;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategory, statusFilter, sortBy, searchTerm, selectedGameFilter, selectedSessions, selectedMarkets]);

  const totalPages = Math.max(1, Math.ceil(sortedVisibleItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sortedVisibleItems.slice(start, start + PAGE_SIZE);
  }, [sortedVisibleItems, safePage]);

  const summary = useMemo(() => {
    let totalStake = 0;
    let totalWin = 0;
    let wonCount = 0;
    let settledCount = 0;
    for (const item of sortedVisibleItems) {
      totalStake += Number(item.stake || 0);
      totalWin += Number(item.payout || 0);
      if (item.status === 'won') {
        wonCount++;
        settledCount++;
      } else if (item.status === 'lost') {
        settledCount++;
      }
    }
    return {
      count: sortedVisibleItems.length,
      totalStake,
      totalWin,
      net: totalWin - totalStake,
      winRate: settledCount > 0 ? Math.round((wonCount / settledCount) * 100) : 0,
    };
  }, [sortedVisibleItems]);

  useEffect(() => {
    if (!isFilterOpen) return;
    setDraftSessions(selectedSessions);
    setDraftMarkets(selectedMarkets);
  }, [isFilterOpen, selectedMarkets, selectedSessions]);

  const toggleDraft = (value, setArr) => {
    setArr((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  const handleCopyRef = async (ref) => {
    const val = String(ref || '').trim();
    if (!val) return;
    try {
      await navigator.clipboard?.writeText(val);
      setCopiedId(val);
      setTimeout(() => setCopiedId((prev) => (prev === val ? '' : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const activeCategoryLabel = CATEGORY_TABS.find((t) => t.id === activeCategory)?.label || 'All Bets';
  const resolvedPageTitle = queryTitle && queryTitle !== 'Game Bet History' ? queryTitle : pageTitle;
  const activeMatkaFilterCount = selectedSessions.length + selectedMarkets.length;

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-6xl mx-auto space-y-3">
        {/* Compact Header + Inline Summary Metrics */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="!min-h-0 w-9 h-9 shrink-0 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold truncate text-white">{resolvedPageTitle}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white/10 bg-[#121722] px-3 py-1.5 text-[11px] sm:text-xs">
            <div>
              <span className="text-slate-400">Bets </span>
              <span className="font-bold tabular-nums text-white">{summary.count}</span>
            </div>
            <div>
              <span className="text-slate-400">Staked </span>
              <span className="font-bold tabular-nums text-white">{formatCurrency(summary.totalStake)}</span>
            </div>
            <div>
              <span className="text-slate-400">Won </span>
              <span className="font-bold tabular-nums text-emerald-400">{formatCurrency(summary.totalWin)}</span>
            </div>
            <div>
              <span className="text-slate-400">Net </span>
              <span className={`font-bold tabular-nums ${summary.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {summary.net >= 0 ? `+${formatCurrency(summary.net)}` : `-${formatCurrency(summary.net)}`}
              </span>
            </div>
            <div className="hidden sm:block">
              <span className="text-slate-400">Win Rate </span>
              <span className="font-bold tabular-nums text-amber-300">{summary.winRate}%</span>
            </div>
          </div>
        </div>

        {/* Clean Underline Tabs + Action Button */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-5 overflow-x-auto scrollbar-hidden">
            {CATEGORY_TABS.map((tab) => {
              const count = categoryCounts[tab.id] || 0;
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveCategory(tab.id);
                    setSelectedGameFilter('all');
                    setStatusFilter('all');
                  }}
                  className={`!min-h-0 shrink-0 -mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 text-xs sm:text-[13px] font-bold tracking-wide transition-colors ${
                    isActive
                      ? 'border-amber-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-amber-500/20 text-amber-300' : 'bg-white/[0.07] text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pb-1.5 shrink-0 flex items-center gap-2">
            {activeCategory === 'lottery' && (
              <button
                type="button"
                onClick={() => navigate('/lottery')}
                className="!min-h-0 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
              >
                Play Lottery →
              </button>
            )}
            {(activeCategory === 'markets' || activeCategory === 'all') && (
              <button
                type="button"
                onClick={() => setIsFilterOpen(true)}
                className={`!min-h-0 flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  activeMatkaFilterCount > 0
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                    : 'border-white/15 bg-[#121722] text-slate-300 hover:border-amber-400/50 hover:text-amber-300'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
                </svg>
                <span>Markets{activeMatkaFilterCount > 0 ? ` (${activeMatkaFilterCount})` : ''}</span>
              </button>
            )}
          </div>
        </div>

        {/* Single Compact Filter & Sort Toolbar (No giant wrapper box) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search game, market, number, ID..."
              className="w-full h-9 rounded-xl border border-white/10 bg-[#121722] pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="!min-h-0 absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Status Filter */}
            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#121722] p-0.5">
              {[
                { id: 'all', label: 'All', count: statusCounts.all },
                { id: 'won', label: 'Won', count: statusCounts.won },
                { id: 'lost', label: 'Lost', count: statusCounts.lost },
                { id: 'pending', label: 'Pending', count: statusCounts.pending },
              ].map((pill) => {
                const active = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {pill.label}{pill.count > 0 ? ` ${pill.count}` : ''}
                  </button>
                );
              })}
            </div>

            {gameFilterOptions.length > 1 && (
              <select
                value={selectedGameFilter}
                onChange={(e) => setSelectedGameFilter(e.target.value)}
                aria-label="Filter by game"
                className="h-9 rounded-xl border border-white/10 bg-[#121722] px-2.5 text-xs font-semibold text-white focus:border-amber-400 focus:outline-none"
              >
                <option value="all">
                  {activeCategory === 'casino'
                    ? 'All Casino'
                    : activeCategory === 'markets'
                      ? 'All Markets'
                      : activeCategory === 'lottery'
                        ? 'All Lottery'
                        : 'All Games'}
                </option>
                {gameFilterOptions.map((gName) => (
                  <option key={gName} value={gName}>
                    {gName}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort bet history"
              className="h-9 rounded-xl border border-white/10 bg-[#121722] px-2.5 text-xs font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {activeMatkaFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSessions([]);
                  setSelectedMarkets([]);
                }}
                className="!min-h-0 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Content: Compact Ledger Table on Desktop + Compact Cards on Mobile */}
        {isLoading ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Loading bet history...
          </div>
        ) : sortedVisibleItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#121722]/70 py-10 px-4 text-center">
            <div className="text-sm font-bold text-white">
              {userId ? `No ${activeCategoryLabel.toLowerCase()} records found` : 'Login required to view bet history'}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {userId
                ? 'Your placed bets across Markets, Casino and Lottery will appear here.'
                : 'Sign in to track your bets, wins and payouts.'}
            </p>
            {userId && activeCategory !== 'all' && categoryCounts.all > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setStatusFilter('all');
                  setSelectedGameFilter('all');
                }}
                className="!min-h-0 mt-3 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                View All Bets ({categoryCounts.all})
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Data Table (Crisp, High-Info, Scannable) */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-white/10 bg-[#121722]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0b0e14] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pl-3.5 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2.5">Time</th>
                    <th className="py-2.5 px-2.5">Type</th>
                    <th className="py-2.5 px-2.5">Game / Market</th>
                    <th className="py-2.5 px-2.5">Pick / Round</th>
                    <th className="py-2.5 px-2.5 text-right">Stake</th>
                    <th className="py-2.5 px-2.5 text-right">Payout</th>
                    <th className="py-2.5 px-2.5 text-right">Net P&amp;L</th>
                    <th className="py-2.5 px-2.5 text-center">Status</th>
                    <th className="py-2.5 pl-2 pr-3.5 text-right">Ref ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {paginatedItems.map((item, idx) => {
                    const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
                    const isCopied = copiedId && copiedId === String(item.refId || '').trim();
                    return (
                      <tr key={item.uid} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-2.5 pl-3.5 pr-2 font-mono text-[11px] text-slate-500 tabular-nums">{rowNumber}</td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-300 tabular-nums">{item.timeFormatted}</td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${CATEGORY_BADGE_TONE[item.category] || 'border-white/15 bg-white/5 text-slate-300'}`}>
                            {item.categoryBadge}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 max-w-[220px]">
                          <div className="font-bold text-white truncate uppercase" title={item.title}>{item.title}</div>
                          <div className="text-[11px] text-slate-400 truncate capitalize">{item.subtitle}</div>
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap font-semibold text-amber-300 tabular-nums">{item.pick}</td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-right font-semibold text-white tabular-nums">{formatCurrency(item.stake)}</td>
                        <td className={`py-2.5 px-2.5 whitespace-nowrap text-right font-semibold tabular-nums ${item.payout > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                          {item.payout > 0 ? formatCurrency(item.payout) : '—'}
                        </td>
                        <td className={`py-2.5 px-2.5 whitespace-nowrap text-right font-bold tabular-nums ${item.net == null ? 'text-amber-300' : item.net > 0 ? 'text-emerald-400' : item.net < 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                          {item.net == null
                            ? 'Pending'
                            : item.net > 0
                              ? `+${formatCurrency(item.net)}`
                              : item.net < 0
                                ? `-${formatCurrency(item.net)}`
                                : formatCurrency(0)}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap text-center">
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${STATUS_BADGE_TONE[item.status] || STATUS_BADGE_TONE.pending}`}>
                            {item.statusLabel}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-3.5 whitespace-nowrap text-right">
                          <button
                            type="button"
                            onClick={() => handleCopyRef(item.refId)}
                            className="!min-h-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-slate-400 hover:bg-white/[0.07] hover:text-amber-300"
                            title={item.refId}
                          >
                            {isCopied ? 'Copied' : `#${shortId(item.refId)}`}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:hidden">
              {paginatedItems.map((item, idx) => item.renderCard((safePage - 1) * PAGE_SIZE + idx + 1))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="!min-h-0 px-3 py-1.5 rounded-lg border border-white/15 bg-[#121722] text-xs font-semibold text-amber-400 disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="text-xs text-slate-300 tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="!min-h-0 px-3 py-1.5 rounded-lg border border-white/15 bg-[#121722] text-xs font-semibold text-amber-400 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Market & Session Filter Modal */}
      {isFilterOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center px-3 sm:px-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            aria-label="Close filter"
            onClick={() => setIsFilterOpen(false)}
          />
          <div className="relative w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-[#121722]">
            <div className="bg-[#0b0e14] text-amber-400 text-center py-3 text-base font-extrabold border-b border-white/10">
              Filter Matka Markets
            </div>

            <div className="bg-[#121722] text-white">
              <div className="px-4 py-3 max-h-[60vh] overflow-y-auto">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Session</div>
                <div className="flex items-center gap-6 pb-3">
                  {['OPEN', 'CLOSE'].map((sess) => (
                    <label key={sess} className="flex items-center gap-2 text-sm font-semibold text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-amber-500"
                        checked={draftSessions.includes(sess)}
                        onChange={() => toggleDraft(sess, setDraftSessions)}
                      />
                      {sess}
                    </label>
                  ))}
                </div>

                <div className="h-px bg-white/10 my-2.5" />

                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Markets</div>
                <div className="space-y-1.5 pb-1">
                  {marketOptions.map((m) => (
                    <label
                      key={m.key}
                      className="flex items-center gap-3 bg-[#0b0e14] rounded-xl border border-white/10 px-3 py-2.5 hover:border-amber-400/50 transition-colors cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-amber-500"
                        checked={draftMarkets.includes(m.key)}
                        onChange={() => toggleDraft(m.key, setDraftMarkets)}
                      />
                      <span className="text-xs sm:text-sm font-semibold tracking-wide text-white">
                        {m.label.toUpperCase()}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="px-4 pb-4 pt-2.5 border-t border-white/10 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftSessions([]);
                    setDraftMarkets([]);
                  }}
                  className="!min-h-0 rounded-xl bg-[#0b0e14] border border-white/15 text-slate-300 font-bold py-2.5 text-xs hover:border-white/30"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setIsFilterOpen(false)}
                  className="!min-h-0 rounded-xl bg-[#0b0e14] border border-white/15 text-slate-300 font-bold py-2.5 text-xs hover:border-white/30"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSessions(draftSessions);
                    setSelectedMarkets(draftMarkets);
                    setIsFilterOpen(false);
                  }}
                  className="!min-h-0 rounded-xl bg-amber-500 text-slate-950 font-extrabold py-2.5 text-xs hover:bg-amber-400"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BetHistory;
