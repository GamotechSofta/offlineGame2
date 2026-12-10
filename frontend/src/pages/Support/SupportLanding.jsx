import React from 'react';
import { useNavigate } from 'react-router-dom';

const SupportLanding = () => {
  const navigate = useNavigate();
  const handleBack = () => {
    try {
      const prev = sessionStorage.getItem('prevPathname');
      if (prev && !['/support', '/support/new', '/support/status'].includes(prev)) {
        navigate(prev);
        return;
      }
    } catch {
      // ignore and fallback to home
    }
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-5 pt-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-2xl mx-auto space-y-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
            aria-label="Back"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <h1 className="text-base sm:text-xl font-extrabold text-white">Help Desk</h1>
            <p className="text-xs text-slate-400">Raise a ticket or track existing support requests</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/support/new')}
            className="w-full bg-[#121722] rounded-xl border border-white/10 p-3.5 text-left flex items-center gap-3 hover:border-amber-400/50 hover:bg-[#161d2b] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8v4a2 2 0 01-2 2H6a2 2 0 01-2-2v-4m8-8V8a2 2 0 012-2h4a2 2 0 012 2v0" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-white text-sm">Raise Help Ticket</h2>
              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">Submit a new issue with screenshots.</p>
            </div>
            <svg className="w-4 h-4 text-amber-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => navigate('/support/status')}
            className="w-full bg-[#121722] rounded-xl border border-white/10 p-3.5 text-left flex items-center gap-3 hover:border-amber-400/50 hover:bg-[#161d2b] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-white text-sm">Ticket Status</h2>
              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">Track status &amp; admin replies.</p>
            </div>
            <svg className="w-4 h-4 text-amber-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SupportLanding;
