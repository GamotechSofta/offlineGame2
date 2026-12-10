import CasinoConfig from '../models/settings/CasinoConfig.js';

const CACHE_TTL_MS = 5000;
let cachedSnapshot = null;
let cachedAt = 0;

export function invalidateCasinoSettingsCache() {
    cachedSnapshot = null;
    cachedAt = 0;
}

export async function getCasinoSettingsSnapshot() {
    const rawEnv = String(process.env.CASINO_GAMES_ENABLED || '').trim().toLowerCase();
    const envForcedOff = rawEnv === 'false' || rawEnv === '0' || rawEnv === 'off';

    if (cachedSnapshot && (Date.now() - cachedAt) < CACHE_TTL_MS && !envForcedOff) {
        return cachedSnapshot;
    }

    const doc = await CasinoConfig.findOne({ key: 'global' }).lean();
    const dbEnabled = doc ? doc.casinoGamesEnabled !== false : true;
    const snapshot = {
        casinoGamesEnabled: envForcedOff ? false : dbEnabled,
        dbCasinoGamesEnabled: dbEnabled,
        envLocked: envForcedOff,
        updatedAt: doc?.updatedAt || null,
    };

    cachedSnapshot = snapshot;
    cachedAt = Date.now();
    return snapshot;
}

export async function setCasinoGamesEnabled(enabled, adminId = null) {
    const nextEnabled = Boolean(enabled);
    const updated = await CasinoConfig.findOneAndUpdate(
        { key: 'global' },
        {
            $set: {
                casinoGamesEnabled: nextEnabled,
                updatedBy: adminId || null,
            },
        },
        { upsert: true, new: true }
    ).lean();

    invalidateCasinoSettingsCache();
    return {
        casinoGamesEnabled: updated?.casinoGamesEnabled !== false,
        updatedAt: updated?.updatedAt || null,
    };
}
