import { useEffect, useRef } from 'react';
import { API_BASE_URL, getAuthHeaders, clearUserSession } from '../config/api';
import { getBalance, updateUserBalance } from '../api/bets';
import { isUserLoggedIn } from '../session/userSession';

const HEARTBEAT_INTERVAL_MS = 25 * 1000;
const INTERACTION_COOLDOWN_MS = 20 * 1000;

export const useHeartbeat = () => {
  const intervalRef = useRef(null);
  const inFlightRef = useRef(false);
  const lastSentAtRef = useRef(0);

  useEffect(() => {
    const sendHeartbeat = async ({ force = false } = {}) => {
      try {
        if (!isUserLoggedIn() || inFlightRef.current) return;
        if (!force && typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (!force && now - lastSentAtRef.current < INTERACTION_COOLDOWN_MS) return;

        inFlightRef.current = true;
        lastSentAtRef.current = now;

        const res = await fetch(`${API_BASE_URL}/users/heartbeat`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({}),
        });
        if (res.status === 401) {
          clearUserSession();
          return;
        }
        const data = await res.json();
        if (!data.success && data.code === 'ACCOUNT_SUSPENDED') {
          clearUserSession();
        } else if (!res.ok && res.status === 403) {
          clearUserSession();
        }
      } catch {
        // Silently ignore network errors
      } finally {
        inFlightRef.current = false;
      }
    };

    const refreshBalance = async () => {
      try {
        const res = await getBalance();
        if (res.success && res.data?.balance != null) updateUserBalance(res.data.balance);
      } catch {
        // Ignore transient balance fetch failures
      }
    };

    const startPolling = () => {
      if (!isUserLoggedIn() || intervalRef.current) return;
      void sendHeartbeat({ force: true });
      intervalRef.current = setInterval(() => {
        void sendHeartbeat();
      }, HEARTBEAT_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    startPolling();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isUserLoggedIn()) {
        void sendHeartbeat({ force: true });
        void refreshBalance();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Throttled interaction check (cooldown prevents firing on every tap/click at 100k scale)
    const handleUserInteraction = () => {
      void sendHeartbeat();
    };
    document.addEventListener('click', handleUserInteraction, { capture: true, passive: true });
    document.addEventListener('touchstart', handleUserInteraction, { capture: true, passive: true });

    window.addEventListener('userLogin', startPolling);
    window.addEventListener('userLogout', stopPolling);
    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('click', handleUserInteraction, true);
      document.removeEventListener('touchstart', handleUserInteraction, true);
      window.removeEventListener('userLogin', startPolling);
      window.removeEventListener('userLogout', stopPolling);
    };
  }, []);
};
