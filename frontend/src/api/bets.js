import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../config/api';
import { getCurrentUser, isUserLoggedIn, patchCurrentUser } from '../session/userSession';

/** MongoDB ObjectId is 24 hex characters */
const VALID_OBJECTID = /^[a-fA-F0-9]{24}$/;
function toObjectIdString(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'object' && v?.$oid) return String(v.$oid).trim() || null;
  try {
    const s = String(v).trim();
    return s || null;
  } catch {
    return null;
  }
}
function isValidObjectId(id) {
  const s = toObjectIdString(id);
  return s != null && VALID_OBJECTID.test(s);
}

/**
 * Update shared session user balance and notify app (e.g. header wallet).
 */
export function updateUserBalance(newBalance) {
  try {
    patchCurrentUser({
      balance: newBalance,
      walletBalance: newBalance,
    });
    window.dispatchEvent(new CustomEvent('balanceUpdated', { detail: { balance: newBalance } }));
  } catch (_) {}
}

/**
 * Place bets for the current user.
 * @param {string} marketId - Market _id
 * @param {Array<{ betType: string, betNumber: string, amount: number }>} bets
 * @param {string|null} scheduledDate - Optional scheduled date (ISO string format)
 * @returns {Promise<{ success: boolean, data?: { newBalance: number }, message?: string }>}
 */
export async function placeBet(marketId, bets, scheduledDate = null) {
  const user = getCurrentUser();
  const rawUserId = user?.id || user?._id;
  if (!rawUserId) {
    return { success: false, message: 'Please log in to place a bet' };
  }
  const userId = toObjectIdString(rawUserId);
  if (!isValidObjectId(userId)) {
    return { success: false, message: 'Session invalid. Please log in again.' };
  }

  const normalizedMarketId = toObjectIdString(marketId ?? user?.marketId);
  if (!normalizedMarketId || !isValidObjectId(normalizedMarketId)) {
    return { success: false, message: 'This market is not available for betting. Please go back and select a market from the list.' };
  }

  const normalizeBetOn = (v) => {
    const s = String(v ?? '').trim().toLowerCase();
    if (!s) return undefined;
    if (s === 'open') return 'open';
    if (s === 'close' || s === 'closed') return 'close';
    if (s === 'openbet') return 'open';
    if (s === 'closebet') return 'close';
    // UI strings
    if (s === 'open') return 'open';
    if (s === 'close') return 'close';
    return undefined;
  };

  // Validate bets before sending: each bet must have betType, betNumber and amount > 0
  if (!Array.isArray(bets) || bets.length === 0) {
    return { success: false, message: 'No bets to place' };
  }
  for (const b of bets) {
    const betType = (b.betType ?? '').toString().trim();
    const betNumber = (b.betNumber ?? '').toString().trim();
    const amount = Number(b.amount);
    if (!betType || !betNumber || !Number.isFinite(amount) || amount <= 0) {
      return { success: false, message: 'Each bet must have betType, betNumber and amount > 0' };
    }
    if (amount > 1000000) {
      return { success: false, message: 'Bet amount cannot exceed ₹10,00,000' };
    }
  }
  const totalAmount = bets.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
  if (totalAmount <= 0) {
    return { success: false, message: 'Total bet amount must be greater than 0' };
  }

  const payload = {
    userId,
    marketId: normalizedMarketId,
    bets: bets.map((b) => {
      const betOn =
        normalizeBetOn(b.betOn) ||
        normalizeBetOn(b.session) ||
        normalizeBetOn(b.type);
      const entry = {
        betType: String(b.betType ?? '')
          .trim()
          .toLowerCase(),
        betNumber: String(b.betNumber).trim(),
        amount: Number(b.amount) || 0,
      };
      if (betOn) entry.betOn = betOn;
      return entry;
    }),
  };

  if (scheduledDate) {
    payload.scheduledDate = scheduledDate;
  }

  const response = await fetchWithAuth(`${API_BASE_URL}/bets/place`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  if (response.status === 401) return { success: false, message: 'Session expired. Please log in again.' };
  const data = await response.json();
  if (!response.ok) {
    return { success: false, message: data.message || 'Failed to place bet' };
  }
  return data;
}

/**
 * Fetch current payout rates (single, jodi, singlePatti, etc.) for display.
 * Same rates used when settling wins (admin Update Rate screen).
 * @returns {Promise<{ success: boolean, data?: { single, jodi, singlePatti, ... }, message?: string }>}
 */
export async function getRatesCurrent() {
  const response = await fetch(`${API_BASE_URL}/rates/current`);
  const data = await response.json();
  if (!response.ok) {
    return { success: false, message: data.message || 'Failed to fetch rates' };
  }
  return data;
}

/**
 * Fetch current wallet balance for the logged-in user.
 * @returns {Promise<{ success: boolean, data?: { balance: number }, message?: string }>}
 */
export async function getBalance() {
  if (!isUserLoggedIn()) {
    return { success: false, message: 'Please log in' };
  }
  const response = await fetchWithAuth(`${API_BASE_URL}/wallet/balance`, {
    headers: getAuthHeaders(),
  });
  if (response.status === 401) return { success: false, message: 'Session expired.' };
  const data = await response.json();
  if (!response.ok) {
    return { success: false, message: data.message || 'Failed to fetch balance' };
  }
  return data;
}

/**
 * Fetch wallet transaction history for logged-in user.
 * @param {number} limit
 */
export async function getMyWalletTransactions(limit = 200) {
  if (!isUserLoggedIn()) {
    return { success: false, message: 'Please log in' };
  }
  const url = `${API_BASE_URL}/wallet/my-transactions?limit=${encodeURIComponent(limit)}&includeBet=1`;
  const response = await fetchWithAuth(url, { headers: getAuthHeaders() });
  if (response.status === 401) return { success: false, message: 'Session expired.' };
  const data = await response.json();
  if (!response.ok) {
    return { success: false, message: data.message || 'Failed to fetch transactions' };
  }
  return data;
}

/**
 * Fetch bet history for current authenticated player.
 * Uses backend DB source so history is device-independent.
 */
export async function getBetHistory(params = {}) {
  try {
    if (!isUserLoggedIn()) {
      return { success: false, message: 'Please log in', data: [] };
    }

    const q = new URLSearchParams();
    if (params.startDate) q.append('startDate', params.startDate);
    if (params.endDate) q.append('endDate', params.endDate);
    const url = `${API_BASE_URL}/bets/my-history${q.toString() ? `?${q}` : ''}`;

    const response = await fetchWithAuth(url, { headers: getAuthHeaders() });
    if (response.status === 401) {
      return { success: false, message: 'Session expired. Please log in again.', data: [] };
    }
    const data = await response.json();
    if (!response.ok) {
      return { success: false, message: data?.message || 'Failed to fetch bet history', data: [] };
    }
    return { success: true, data: Array.isArray(data?.data) ? data.data : [] };
  } catch (error) {
    return { success: false, message: error?.message || 'Network error', data: [] };
  }
}

/**
 * Fetch Oreng Casino bet/spin history for current authenticated player.
 */
export async function getOrengBetHistory(limit = 300) {
  try {
    if (!isUserLoggedIn()) {
      return { success: false, message: 'Please log in', data: [] };
    }

    const url = `${API_BASE_URL}/oreng/my-history?limit=${encodeURIComponent(limit)}`;
    const response = await fetchWithAuth(url, { headers: getAuthHeaders() });
    if (response.status === 401) {
      return { success: false, message: 'Session expired. Please log in again.', data: [] };
    }
    const data = await response.json();
    if (!response.ok) {
      return { success: false, message: data?.message || 'Failed to fetch casino history', data: [] };
    }
    return { success: true, data: Array.isArray(data?.data) ? data.data : [] };
  } catch (error) {
    return { success: false, message: error?.message || 'Network error', data: [] };
  }
}
