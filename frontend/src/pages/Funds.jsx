import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AddFund, WithdrawFund, BankDetail, AddFundHistory, WithdrawFundHistory } from './funds/index';

const Funds = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const items = useMemo(() => ([
    {
      key: 'add-fund',
      title: 'Add Fund',
      subtitle: 'You can add fund to your wallet',
      color: '#f59e0b',
      icon: <span className="text-3xl font-extrabold text-slate-950 leading-none">₹</span>,
      component: AddFund,
    },
    {
      key: 'withdraw-fund',
      title: 'Withdraw Fund',
      subtitle: 'You can withdraw winnings',
      color: '#ef4444',
      icon: (
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m-4-4l4 4 4-4M16 6a6 6 0 00-8 0" />
        </svg>
      ),
      component: WithdrawFund,
    },
    {
      key: 'bank-detail',
      title: 'Bank Detail',
      subtitle: 'Add your bank detail for withdrawals',
      color: '#3b82f6',
      icon: (
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M4 10l8-4 8 4" />
        </svg>
      ),
      component: BankDetail,
    },
    {
      key: 'add-fund-history',
      title: 'Add Fund History',
      subtitle: 'You can check your add point history',
      color: '#1e3a8a',
      icon: (
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v5l3 2" />
          <circle cx="12" cy="12" r="8" />
        </svg>
      ),
      component: AddFundHistory,
    },
    {
      key: 'withdraw-fund-history',
      title: 'Withdraw Fund History',
      subtitle: 'You can check your Withdraw point history',
      color: '#f59e0b',
      icon: (
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v5l3 2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 12a8 8 0 11-2.343-5.657" />
        </svg>
      ),
      component: WithdrawFundHistory,
    },
  ]), []);

  // Get active tab from URL or default to first
  const tabParam = searchParams.get('tab');
  const [activeKey, setActiveKey] = useState(tabParam || items[0]?.key || 'add-fund');
  const [mobileView, setMobileView] = useState(null); // null = list, string = key of active item

  useEffect(() => {
    // Sync URL with active key on desktop
    if (tabParam !== activeKey) {
      setSearchParams({ tab: activeKey }, { replace: true });
    }
  }, [activeKey, tabParam, setSearchParams]);

  const activeItem = items.find((i) => i.key === activeKey) || items[0];
  const ActiveComponent = activeItem?.component;

  const handleItemClick = (key) => {
    setActiveKey(key);
    setMobileView(key); // On mobile, show the component
  };

  const handleMobileBack = () => {
    setMobileView(null);
  };

  const isAddFundMobileView = mobileView === 'add-fund';
  const isWithdrawFundMobileView = mobileView === 'withdraw-fund';
  const isAddFundHistoryMobileView = mobileView === 'add-fund-history';
  const isWithdrawFundHistoryMobileView = mobileView === 'withdraw-fund-history';
  const isBankDetailMobileView = mobileView === 'bank-detail';
  const isPlainMobileView =
    isAddFundMobileView ||
    isWithdrawFundMobileView ||
    isAddFundHistoryMobileView ||
    isWithdrawFundHistoryMobileView ||
    isBankDetailMobileView;

  return (
    <div className="min-h-screen bg-[#0d1017] text-white pl-4 pr-4 sm:pl-5 sm:pr-5 pt-0 md:pt-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-6xl mx-auto">
        <div className="mb-3 md:grid md:grid-cols-[280px_1fr] md:gap-5 md:items-center">
          <div className="flex items-center gap-2.5 pt-2.5 md:pt-0">
            <button
              type="button"
              onClick={() => mobileView ? handleMobileBack() : navigate(-1)}
              className="!min-h-0 w-9 h-9 rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition"
              aria-label="Back"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold text-white">
              {mobileView ? items.find(i => i.key === mobileView)?.title : 'Funds'}
            </h1>
          </div>

          <div className="hidden md:flex items-center justify-between gap-4 px-1">
            <div>
              <div className="text-lg font-extrabold text-white">{activeItem?.title}</div>
              <div className="text-xs text-slate-400">{activeItem?.subtitle}</div>
            </div>
          </div>
        </div>

        {/* Mobile: List view or Component view */}
        <div className="md:hidden">
          {mobileView === null ? (
            // List view
            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.key}
                  onClick={() => handleItemClick(item.key)}
                  className="bg-[#121722] border border-white/10 rounded-2xl p-3 flex items-center justify-between shadow-sm hover:border-amber-400/50 transition-colors cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleItemClick(item.key);
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-md"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.icon}
                    </div>
                    <div>
                      <p className="text-sm sm:text-base font-semibold text-white">{item.title}</p>
                      <p className="text-[11px] sm:text-xs text-slate-400 leading-snug">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-[#0b0e14] border border-white/15 flex items-center justify-center text-amber-400">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            // Component view
            <div
              className={
                isPlainMobileView
                  ? 'px-1 sm:px-3'
                  : 'bg-[#121722] border border-white/10 rounded-2xl shadow-sm p-4 max-h-[calc(100vh-140px)] overflow-y-auto scrollbar-hidden'
              }
            >
              {items.find(i => i.key === mobileView)?.component && (
                React.createElement(items.find(i => i.key === mobileView).component)
              )}
            </div>
          )}
        </div>

        {/* Desktop: sidebar-style list + right panel */}
        <div className="hidden md:grid md:grid-cols-[280px_1fr] md:gap-5 md:items-start">
          <aside className="md:sticky md:top-[84px] space-y-2">
            {items.map((item) => {
              const active = item.key === activeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveKey(item.key)}
                  className={`w-full text-left bg-[#121722] border rounded-xl p-3 flex items-center justify-between shadow-sm transition-colors ${
                    active ? 'border-amber-400/70 bg-[#171e2d]' : 'border-white/10 hover:border-amber-400/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${
                      active ? 'bg-amber-500 border-amber-500 text-slate-950' : 'bg-[#0b0e14] border-white/15 text-slate-400'
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              );
            })}
          </aside>

          <main className="rounded-xl bg-[#121722] border border-white/10 shadow-xl p-4 sm:p-5">
            <div className="max-h-[calc(100vh-190px)] overflow-y-auto scrollbar-hidden">
              {ActiveComponent && <ActiveComponent />}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default Funds;
