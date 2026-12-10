import React, { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL, fetchWithAuth } from '../../config/api';

const AddFundHistory = () => {
    const [deposits, setDeposits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');

    const user = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || '{}') || {};
        } catch {
            return {};
        }
    })();
    const userId = user.id || user._id || '';

    const fetchDeposits = useCallback(async () => {
        if (!userId) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const res = await fetchWithAuth(`${API_BASE_URL}/payments/my-deposits`);
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setDeposits(data.data || []);
            }
        } catch (err) {
            console.error('Failed to fetch deposits:', err);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        fetchDeposits();
    }, [fetchDeposits]);

    const getStatusBadge = (status) => {
        const styles = {
            pending: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
            approved: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
            rejected: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
            completed: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
        };
        return styles[status] || 'bg-white/10 text-slate-300 border border-white/15';
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const filteredDeposits = filter === 'all'
        ? deposits
        : deposits.filter((d) => d.status === filter);

    const stats = {
        total: deposits.length,
        pending: deposits.filter((d) => d.status === 'pending').length,
        approved: deposits.filter((d) => d.status === 'approved').length,
        rejected: deposits.filter((d) => d.status === 'rejected').length,
    };

    const totalApproved = deposits
        .filter((d) => d.status === 'approved')
        .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

    return (
        <div className="space-y-3">
            {/* Compact Filter + Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#0b0e14] p-0.5">
                    {[
                        { key: 'all', label: 'All', count: stats.total },
                        { key: 'pending', label: 'Pending', count: stats.pending },
                        { key: 'approved', label: 'Approved', count: stats.approved },
                        { key: 'rejected', label: 'Rejected', count: stats.rejected },
                    ].map((f) => {
                        const active = filter === f.key;
                        return (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => setFilter(f.key)}
                                className={`!min-h-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                    active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                {f.label}{f.count > 0 ? ` ${f.count}` : ''}
                            </button>
                        );
                    })}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0b0e14] px-3 py-1.5 text-xs">
                    <span className="text-slate-400">Approved </span>
                    <span className="font-extrabold text-emerald-400 tabular-nums">₹{totalApproved.toLocaleString('en-IN')}</span>
                </div>
            </div>

            {loading ? (
                <div className="rounded-xl border border-white/10 bg-[#0b0e14] py-8 text-center text-xs text-slate-400">
                    Loading deposit history...
                </div>
            ) : filteredDeposits.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#0b0e14] py-8 px-4 text-center">
                    <p className="text-xs sm:text-sm font-semibold text-slate-300">No deposit history found</p>
                    {filter !== 'all' && (
                        <button
                            type="button"
                            onClick={() => setFilter('all')}
                            className="!min-h-0 mt-2 text-amber-400 text-xs font-semibold hover:text-amber-300"
                        >
                            View all deposits
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-white/10 bg-[#0b0e14]">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-white/[0.08] bg-[#121722] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    <th className="py-2.5 pl-3.5 pr-2">Date</th>
                                    <th className="py-2.5 px-2.5">UTR / Ref</th>
                                    <th className="py-2.5 px-2.5">Remarks</th>
                                    <th className="py-2.5 px-2.5 text-right">Amount</th>
                                    <th className="py-2.5 pl-2.5 pr-3.5 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06] text-xs">
                                {filteredDeposits.map((deposit) => (
                                    <tr key={deposit._id} className="hover:bg-white/[0.03] transition-colors">
                                        <td className="py-2.5 pl-3.5 pr-2 whitespace-nowrap text-slate-300 tabular-nums">{formatDate(deposit.createdAt)}</td>
                                        <td className="py-2.5 px-2.5 font-mono text-slate-200">{deposit.upiTransactionId || '—'}</td>
                                        <td className="py-2.5 px-2.5 text-slate-400 max-w-[240px] truncate">{deposit.adminRemarks || '—'}</td>
                                        <td className="py-2.5 px-2.5 text-right font-bold text-white tabular-nums">₹{Number(deposit.amount || 0).toLocaleString('en-IN')}</td>
                                        <td className="py-2.5 pl-2.5 pr-3.5 text-right whitespace-nowrap">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${getStatusBadge(deposit.status)}`}>
                                                {deposit.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Compact Cards */}
                    <div className="md:hidden divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-[#0b0e14] overflow-hidden">
                        {filteredDeposits.map((deposit) => (
                            <div key={deposit._id} className="p-3 text-xs space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-white tabular-nums">₹{Number(deposit.amount || 0).toLocaleString('en-IN')}</span>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${getStatusBadge(deposit.status)}`}>
                                        {deposit.status}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                                    <span className="font-mono truncate">{deposit.upiTransactionId ? `UTR: ${deposit.upiTransactionId}` : 'Deposit'}</span>
                                    <span className="shrink-0 tabular-nums">{formatDate(deposit.createdAt)}</span>
                                </div>
                                {deposit.adminRemarks && (
                                    <p className="text-[11px] text-slate-300 truncate">{deposit.adminRemarks}</p>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

export default AddFundHistory;
