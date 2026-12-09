import mongoose from 'mongoose';

const orengTransactionSchema = new mongoose.Schema(
    {
        tranid: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        bet: {
            type: Number,
            default: 0,
        },
        win: {
            type: Number,
            default: 0,
        },
        netDelta: {
            type: Number,
            default: 0,
        },
        gid: {
            type: String,
            trim: true,
        },
        gameType: {
            type: String,
            trim: true,
        },
        roundId: {
            type: String,
            trim: true,
        },
        status: {
            type: String,
            enum: ['pending', 'completed'],
            default: 'pending',
        },
    },
    {
        timestamps: true,
    }
);

orengTransactionSchema.index({ userId: 1, createdAt: -1 });

const OrengTransaction = mongoose.model('OrengTransaction', orengTransactionSchema);

export default OrengTransaction;
