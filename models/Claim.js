/**
 * Claim Model
 * Represents a claim made by a user on an item (claim & verify workflow).
 */
const mongoose = require('mongoose');

const claimSchema = new mongoose.Schema(
    {
        claimant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        item: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Item',
            required: true,
        },
        verificationAnswer: {
            type: String,
            required: [true, 'Verification answer is required'],
            trim: true,
            maxlength: [1000, 'Answer cannot exceed 1000 characters'],
        },
        message: {
            type: String,
            trim: true,
            maxlength: [500, 'Message cannot exceed 500 characters'],
            default: '',
        },
        status: {
            type: String,
            enum: ['pending', 'accepted', 'rejected'],
            default: 'pending',
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        reviewedAt: {
            type: Date,
            default: null,
        },
        reviewNote: {
            type: String,
            trim: true,
            default: '',
        },
    },
    {
        timestamps: { createdAt: 'createdAt', updatedAt: false },
    }
);

/* ── Indexes ── */
claimSchema.index({ item: 1, status: 1 });
claimSchema.index({ claimant: 1 });
claimSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Claim', claimSchema);
