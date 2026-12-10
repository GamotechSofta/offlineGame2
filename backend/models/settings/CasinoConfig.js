import mongoose from 'mongoose';

/**
 * Singleton-style global visibility settings for Casino / Partner games.
 */
const casinoConfigSchema = new mongoose.Schema(
    {
        key: { type: String, default: 'global', unique: true, trim: true },
        casinoGamesEnabled: { type: Boolean, default: true },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    },
    { timestamps: true }
);

const CasinoConfig = mongoose.model('CasinoConfig', casinoConfigSchema);

export default CasinoConfig;
