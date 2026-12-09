import mongoose from 'mongoose';

const orengSessionSchema = new mongoose.Schema(
    {
        token: {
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
        username: {
            type: String,
            required: true,
            trim: true,
        },
        gid: {
            type: String,
            trim: true,
        },
        currency: {
            type: String,
            default: 'INR',
            trim: true,
        },
        extsess: {
            type: String,
            trim: true,
        },
    },
    {
        timestamps: true,
    }
);

orengSessionSchema.index({ userId: 1, createdAt: -1 });

const OrengSession = mongoose.model('OrengSession', orengSessionSchema);

export default OrengSession;
