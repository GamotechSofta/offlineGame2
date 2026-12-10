import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, fetchWithAuth } from '../../config/api';

const statusLabel = (status) => {
  const map = { open: 'Open', 'in-progress': 'In Progress', resolved: 'Resolved', closed: 'Closed' };
  return map[status] || status;
};

const statusClass = (status) => {
  const map = {
    open: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
    'in-progress': 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
    resolved: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
    closed: 'bg-white/10 text-slate-300 border border-white/15',
  };
  return map[status] || 'bg-white/10 text-slate-300 border border-white/15';
};

const SupportStatus = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [myTickets, setMyTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  const userId = user?._id || user?.id;

  const fetchMyTickets = useCallback(async () => {
    if (!userId) return;
    setTicketsLoading(true);
    try {
      const res = await fetchWithAuth(`${API_BASE_URL}/help-desk/my-tickets`);
      if (res.status === 401) return;
      const data = await res.json();
      if (data.success) setMyTickets(data.data || []);
    } catch {
      setMyTickets([]);
    } finally {
      setTicketsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    const raw = localStorage.getItem('user');
    if (raw) {
      try {
        setUser(JSON.parse(raw));
      } catch {
        setUser(null);
      }
    } else {
      setUser(null);
    }
    const onUserChange = () => {
      try {
        const r = localStorage.getItem('user');
        setUser(r ? JSON.parse(r) : null);
      } catch {
        setUser(null);
      }
    };
    window.addEventListener('userLogin', onUserChange);
    window.addEventListener('userLogout', onUserChange);
    return () => {
      window.removeEventListener('userLogin', onUserChange);
      window.removeEventListener('userLogout', onUserChange);
    };
  }, []);

  useEffect(() => {
    if (userId) fetchMyTickets();
    else setMyTickets([]);
  }, [userId, fetchMyTickets]);

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-4xl mx-auto space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/support')}
              className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div>
              <h1 className="text-base sm:text-xl font-extrabold text-white">Support Tickets</h1>
              <p className="text-xs text-slate-400">Status and replies for your submitted tickets</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/support/new')}
            className="!min-h-0 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            + New Ticket
          </button>
        </div>

        {!userId ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Please login to see your ticket status.
          </div>
        ) : ticketsLoading ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            Loading tickets...
          </div>
        ) : myTickets.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#121722] py-8 text-center text-xs text-slate-400">
            No tickets yet. Raise a help ticket from Help Desk.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {myTickets.map((t) => (
              <div
                key={t._id}
                className="bg-[#121722] rounded-xl border border-white/10 p-3.5 hover:border-amber-400/40 transition"
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-white truncate">{t.subject}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {t.createdAt ? new Date(t.createdAt).toLocaleString() : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${statusClass(t.status)}`}>
                    {statusLabel(t.status)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2 line-clamp-3">{t.description}</p>
                {t.adminResponse && (
                  <div className="mt-2.5 pt-2.5 border-t border-white/[0.08]">
                    <p className="text-[11px] text-amber-400 font-bold mb-0.5">Support Reply</p>
                    <p className="text-xs text-slate-200 whitespace-pre-wrap">{t.adminResponse}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportStatus;
