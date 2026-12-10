import React from 'react';
import { ANDROID_APK_URL } from '../config/api';

const APK_URL = ANDROID_APK_URL;

const Download = () => {
  return (
    <div className="min-h-screen bg-[#0d1017] text-white p-6 sm:p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121722] p-8 text-center shadow-2xl">
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Download App</h1>
        <p className="mt-3 text-sm text-slate-400">Download the mobile app for Android</p>
        <a
          href={APK_URL}
          download="app-release.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-7 inline-flex items-center gap-2 bg-amber-500 text-slate-950 px-6 py-3 rounded-xl font-semibold hover:bg-amber-400 transition-colors shadow-lg"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download APK
        </a>
      </div>
    </div>
  );
};

export default Download;
