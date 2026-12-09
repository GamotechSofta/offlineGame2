import { useEffect, useRef } from 'react';
import { API_BASE_URL, getAuthHeaders, clearUserSession } from '../config/api';
import { getBalance, updateUserBalance } from '../api/bets';
import { isUserLoggedIn } from '../session/userSession';

const HEARTBEAT_INTERVAL_MS = 10 * 1000; // Faster session invalidation detection across devices

export const useHeartbeat = () => {
  const intervalRef = useRef(null);
  const interactionHeartbeatInFlightRef = useRef(false);

  useEffect(() => {
    const sendHeartbeat = async () => {
      try {
        if (!isUserLoggedIn()) return;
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
      }
    };

    const refreshBalance = async () => {
      try {
        const res = await getBalance();
        if (res.success && res.data?.balance != null) updateUserBalance(res.data.balance);
      } catch (_) {}
    };

    const startPolling = () => {
      if (!isUserLoggedIn() || intervalRef.current) return;
      sendHeartbeat();
      intervalRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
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
        sendHeartbeat();
        refreshBalance();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleUserInteraction = () => {
      if (!isUserLoggedIn() || interactionHeartbeatInFlightRef.current) return;
      interactionHeartbeatInFlightRef.current = true;
      Promise.resolve(sendHeartbeat()).finally(() => {
        interactionHeartbeatInFlightRef.current = false;
      });
    };
    document.addEventListener('click', handleUserInteraction, true);
    document.addEventListener('touchstart', handleUserInteraction, true);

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
