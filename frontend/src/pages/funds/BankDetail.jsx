import React, { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../../config/api';

const BankDetail = () => {
    const [bankAccounts, setBankAccounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successMessage, setSuccessMessage] = useState({ title: '', subtitle: '' });
    
    // Form state
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [formData, setFormData] = useState({
        accountHolderName: '',
        accountNumber: '',
        ifscCode: '',
        bankName: '',
    });
    const [submitting, setSubmitting] = useState(false);

    const user = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || '{}') || {};
        } catch {
            return {};
        }
    })();
    const userId = user?.id || user?._id || '';

    const fetchBankAccounts = useCallback(async () => {
        if (!userId) {
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            const res = await fetchWithAuth(`${API_BASE_URL}/bank-details`, { headers: getAuthHeaders() });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setBankAccounts(data.data || []);
            }
        } catch {
            setError('Failed to fetch bank accounts');
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        fetchBankAccounts();
    }, [fetchBankAccounts]);

    const resetForm = () => {
        setFormData({
            accountHolderName: '',
            accountNumber: '',
            ifscCode: '',
            bankName: '',
        });
        setEditingId(null);
        setShowForm(false);
    };

    const handleEdit = (acc) => {
        setFormData({
            accountHolderName: acc.accountHolderName || '',
            accountNumber: acc.accountNumber || '',
            ifscCode: acc.ifscCode || '',
            bankName: acc.bankName || '',
        });
        setEditingId(acc._id);
        setShowForm(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        if (!editingId && bankAccounts.length >= 1) {
            setError('Only 1 bank account is allowed. Please edit the existing account.');
            return;
        }

        if (!formData.accountHolderName) {
            setError('Account holder name is required');
            return;
        }

        if (!formData.accountNumber || !formData.ifscCode) {
            setError('Account number and IFSC code are required');
            return;
        }

        setSubmitting(true);

        try {
            const url = editingId 
                ? `${API_BASE_URL}/bank-details/${editingId}`
                : `${API_BASE_URL}/bank-details`;
            
            const method = editingId ? 'PUT' : 'POST';

            const res = await fetchWithAuth(url, {
                method,
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify(formData),
            });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setSuccessMessage({
                    title: editingId ? 'Bank Detail Updated!' : 'Bank Detail Added!',
                    subtitle: editingId 
                        ? 'Your bank account details have been updated successfully.'
                        : 'Your bank account has been added successfully. You can now use it for withdrawals.'
                });
                setShowSuccessModal(true);
                resetForm();
                fetchBankAccounts();
            } else {
                setError(data.message || 'Failed to save');
            }
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('Are you sure you want to delete this bank account?')) return;

        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/bank-details/${id}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({}),
            });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setSuccess('Bank account deleted');
                fetchBankAccounts();
            } else {
                setError(data.message || 'Failed to delete');
            }
        } catch {
            setError('Network error');
        }
    };

    const handleSetDefault = async (id) => {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/bank-details/${id}/set-default`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({}),
            });
            if (res.status === 401) return;
            const data = await res.json();
            if (data.success) {
                setSuccess('Default account updated');
                fetchBankAccounts();
            }
        } catch {
            setError('Failed to set default');
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-lg font-bold text-white">Bank Accounts</h3>
                    <p className="text-slate-400 text-sm">{bankAccounts.length}/1 account added</p>
                </div>
                {bankAccounts.length < 1 && !showForm && (
                    <button
                        onClick={() => setShowForm(true)}
                        className="!min-h-0 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-sm font-semibold shadow-md"
                    >
                        + Add Account
                    </button>
                )}
            </div>

            {/* Messages */}
            {error && (
                <div className="p-4 bg-rose-500/15 border border-rose-500/30 rounded-xl text-rose-300 text-sm">
                    {error}
                </div>
            )}
            {success && (
                <div className="p-4 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-300 text-sm">
                    {success}
                </div>
            )}

            {/* Add/Edit Form */}
            {showForm && (
                <div className="bg-[#0b0e14] rounded-xl p-5 border border-white/10 shadow-md">
                    <h4 className="text-white font-semibold mb-4">
                        {editingId ? 'Edit Bank Account' : 'Add New Bank Account'}
                    </h4>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="block text-slate-300 text-sm mb-1">
                                Account Holder Name <span className="text-rose-400">*</span>
                            </label>
                            <input
                                type="text"
                                value={formData.accountHolderName}
                                onChange={(e) => setFormData({ ...formData, accountHolderName: e.target.value })}
                                className="w-full bg-[#121722] border border-white/15 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                placeholder="Name as per bank"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-slate-300 text-sm mb-1">Bank Name</label>
                                <input
                                    type="text"
                                    value={formData.bankName}
                                    onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                                    className="w-full bg-[#121722] border border-white/15 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                    placeholder="e.g., HDFC Bank"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-slate-300 text-sm mb-1">Account Number</label>
                                <input
                                    type="text"
                                    value={formData.accountNumber}
                                    onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                                    className="w-full bg-[#121722] border border-white/15 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                    placeholder="Enter account number"
                                />
                            </div>
                            <div>
                                <label className="block text-slate-300 text-sm mb-1">IFSC Code</label>
                                <input
                                    type="text"
                                    value={formData.ifscCode}
                                    onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })}
                                    className="w-full bg-[#121722] border border-white/15 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400"
                                    placeholder="e.g., HDFC0001234"
                                />
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={resetForm}
                                className="flex-1 py-3 bg-[#121722] border border-white/15 hover:border-white/30 text-slate-200 rounded-lg font-medium transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="flex-1 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg font-semibold disabled:opacity-50 shadow-md"
                            >
                                {submitting ? 'Saving...' : (editingId ? 'Update' : 'Add Account')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Bank Accounts List */}
            {loading ? (
                <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-amber-400 mx-auto"></div>
                    <p className="text-slate-400 mt-3">Loading...</p>
                </div>
            ) : bankAccounts.length === 0 ? (
                <div className="text-center py-8 bg-[#0b0e14] rounded-xl border border-white/10">
                    <svg className="w-16 h-16 text-slate-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M4 10l8-4 8 4" />
                    </svg>
                    <p className="text-slate-300">No bank accounts added yet</p>
                    <p className="text-slate-500 text-sm mt-1">Add a bank account to withdraw funds</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {bankAccounts.map((acc) => (
                        <div
                            key={acc._id}
                            className={`bg-[#0b0e14] rounded-xl p-4 border shadow-sm transition ${
                                acc.isDefault ? 'border-amber-400/60' : 'border-white/10 hover:border-amber-400/40'
                            }`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 bg-[#121722] border border-white/10 rounded-full flex items-center justify-center">
                                        <svg className="w-6 h-6 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M4 10l8-4 8 4" />
                                        </svg>
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <p className="text-white font-semibold">{acc.accountHolderName}</p>
                                            {acc.isDefault && (
                                                <span className="px-2 py-0.5 bg-amber-500/15 text-amber-300 text-xs rounded-full border border-amber-400/40">
                                                    Default
                                                </span>
                                            )}
                                        </div>
                                        {acc.bankName && (
                                            <p className="text-slate-300 text-sm">{acc.bankName}</p>
                                        )}
                                        {acc.accountNumber && (
                                            <p className="text-slate-400 text-sm">
                                                A/C: ****{acc.accountNumber.slice(-4)} | IFSC: {acc.ifscCode}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex gap-2 mt-4 pt-3 border-t border-white/[0.08]">
                                {!acc.isDefault && (
                                    <button
                                        onClick={() => handleSetDefault(acc._id)}
                                        className="!min-h-0 px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 rounded-lg text-xs border border-amber-400/30 transition-colors"
                                    >
                                        Set Default
                                    </button>
                                )}
                                <button
                                    onClick={() => handleEdit(acc)}
                                    className="!min-h-0 px-3 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 rounded-lg text-xs border border-sky-400/30 transition-colors"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={() => handleDelete(acc._id)}
                                    className="!min-h-0 px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 rounded-lg text-xs border border-rose-400/30 transition-colors"
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Success Modal */}
            {showSuccessModal && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-[#121722] rounded-2xl max-w-sm w-full p-6 border border-white/15 shadow-2xl text-center">
                        {/* Success Icon */}
                        <div className="w-20 h-20 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-10 h-10 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                        </div>

                        <h3 className="text-xl font-bold text-white mb-2">{successMessage.title}</h3>
                        
                        <div className="bg-[#0b0e14] rounded-xl p-4 mb-4 border border-white/10">
                            <svg className="w-12 h-12 text-amber-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M4 10l8-4 8 4" />
                            </svg>
                        </div>

                        <p className="text-slate-300 text-sm mb-6">
                            {successMessage.subtitle}
                        </p>

                        <div className="space-y-3">
                            <button
                                onClick={() => setShowSuccessModal(false)}
                                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-xl transition-colors shadow-md"
                            >
                                Done
                            </button>
                            <button
                                onClick={() => {
                                    setShowSuccessModal(false);
                                    window.location.href = '/funds?tab=withdraw-fund';
                                }}
                                className="w-full py-3 bg-[#0b0e14] border border-white/15 hover:border-amber-400/50 text-amber-400 font-medium rounded-xl transition-colors"
                            >
                                Go to Withdraw
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BankDetail;
