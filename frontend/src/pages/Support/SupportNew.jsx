import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, getAuthHeaders, fetchWithAuth } from '../../config/api';

const SupportNew = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [subject, setSubject] = useState('Support Request');
  const [description, setDescription] = useState('');
  const [screenshots, setScreenshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const userId = user?._id || user?.id;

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

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length !== files.length) {
      setMessage({ type: 'error', text: 'Only image files (e.g. PNG, JPG) are allowed.' });
    }
    if (list.length > 1) {
      setMessage({ type: 'error', text: 'Only 1 screenshot is allowed.' });
      setScreenshots(list.slice(0, 1));
      return;
    }
    setScreenshots(list.length ? list : []);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId) {
      setMessage({ type: 'error', text: 'Please login to submit a support request.' });
      return;
    }
    if (!description.trim()) {
      setMessage({ type: 'error', text: 'Please describe your problem.' });
      return;
    }
    if (screenshots.length < 1) {
      setMessage({ type: 'error', text: 'Please upload at least 1 screenshot.' });
      return;
    }
    setMessage({ type: '', text: '' });
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('subject', subject.trim() || 'Support Request');
      formData.append('description', description.trim());
      screenshots.forEach((file) => formData.append('screenshots', file));

      const response = await fetchWithAuth(`${API_BASE_URL}/help-desk/tickets`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      if (response.status === 401) return;
      const data = await response.json();

      if (data.success) {
        setMessage({ type: 'success', text: 'Your request has been submitted. We will get back to you soon.' });
        setDescription('');
        setScreenshots([]);
        const input = document.getElementById('support-screenshots');
        if (input) input.value = '';
      } else {
        setMessage({ type: 'error', text: data.message || 'Failed to submit. Please try again.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Network error. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1017] text-white px-3 sm:px-6 md:px-8 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
      <div className="w-full max-w-xl mx-auto">
        <div className="flex items-center gap-3 pt-4 pb-3">
          <button
            type="button"
            onClick={() => navigate('/support')}
            className="!min-h-0 p-1.5 min-w-[36px] min-h-[36px] rounded-full bg-[#121722] border border-white/15 flex items-center justify-center text-white hover:border-amber-400/50 active:scale-95 transition touch-manipulation"
            aria-label="Back"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">Raise help ticket</h1>
        </div>
        <p className="text-slate-400 text-sm sm:text-base mb-6">Describe your problem and attach screenshots if needed.</p>

        {!userId && (
          <div className="mb-6 p-4 bg-[#121722] border border-white/10 rounded-2xl text-amber-300 shadow-sm text-center">
            Please login to submit a support request.
          </div>
        )}

        <div className="bg-[#121722] rounded-2xl border border-white/10 p-4 sm:p-6 shadow-xl w-full">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="support-subject" className="block text-sm font-medium text-slate-300 mb-1">Subject</label>
              <input
                id="support-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Payment issue, Game error"
                className="w-full px-4 py-2.5 bg-[#0b0e14] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400 focus:outline-none transition"
                disabled={!userId}
              />
            </div>
            <div>
              <label htmlFor="support-description" className="block text-sm font-medium text-slate-300 mb-1">
                Describe your problem <span className="text-rose-400">*</span>
              </label>
              <textarea
                id="support-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain your issue in detail..."
                rows={5}
                className="w-full px-4 py-2.5 bg-[#0b0e14] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-400/20 focus:border-amber-400 focus:outline-none resize-y transition"
                disabled={!userId}
              />
            </div>
            <div>
              <label htmlFor="support-screenshots" className="block text-sm font-medium text-slate-300 mb-1">
                Screenshot (required, only 1 image)
              </label>
              <input
                id="support-screenshots"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/gif"
                onChange={handleFileChange}
                className="w-full text-sm text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-amber-500 file:text-slate-950 file:font-semibold file:cursor-pointer hover:file:bg-amber-400"
                disabled={!userId}
                required
              />
              {screenshots.length > 0 && (
                <p className="mt-1 text-sm text-emerald-400">{screenshots.length} file(s) selected</p>
              )}
            </div>
            {message.text && (
              <div
                className={`p-3 rounded-xl text-sm ${
                  message.type === 'success'
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/15 border border-rose-500/30 text-rose-300'
                }`}
              >
                {message.text}
              </div>
            )}
            <button
              type="submit"
              disabled={!userId || loading}
              className="w-full px-6 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-semibold rounded-xl transition shadow-md"
            >
              {loading ? 'Submitting...' : 'Submit'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default SupportNew;
