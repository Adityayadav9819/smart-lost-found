/**
 * Item Model
 * Represents lost or found items with AI-match results and soft delete.
 */
const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, 'Title is required'],
            trim: true,
            minlength: [3, 'Title must be at least 3 characters'],
            maxlength: [150, 'Title cannot exceed 150 characters'],
        },
        description: {
            type: String,
            required: [true, 'Description is required'],
            trim: true,
            minlength: [10, 'Description must be at least 10 characters'],
            maxlength: [2000, 'Description cannot exceed 2000 characters'],
        },
        category: {
            type: String,
            required: [true, 'Category is required'],
            enum: [
                'electronics',
                'clothing',
                'documents',
                'keys',
                'bags',
                'accessories',
                'books',
                'sports',
                'pets',
                'other',
            ],
        },
        type: {
            type: String,
            required: [true, 'Type is required'],
            enum: ['lost', 'found'],
        },
        image: {
            type: String,
            default: null,
        },
        status: {
            type: String,
            enum: ['open', 'claimed', 'resolved', 'closed'],
            default: 'open',
        },
        verificationQuestion: {
            type: String,
            trim: true,
            maxlength: [500, 'Verification question cannot exceed 500 chars'],
            default: '',
        },
        secretVerification: {
            type: String,
            trim: true,
            maxlength: [500, 'Secret verification note cannot exceed 500 chars'],
            default: '',
        },
        location: {
            type: { type: String, enum: ['Point'] },
            coordinates: { type: [Number] },
            name: { type: String, trim: true },
        },
        matches: [
            {
                itemId: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: 'Item',
                },
                score: {
                    type: Number,
                    min: 0,
                    max: 1,
                },
            },
        ],
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        institutionName: {
            type: String,
            default: '',
            trim: true,
        },
        isDeleted: {
            type: Boolean,
            default: false,
        },
        deletedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: { createdAt: 'createdAt', updatedAt: false },
    }
);

/* ── Pre-save: clean up invalid location data to avoid 2dsphere errors ── */
itemSchema.pre('save', function (next) {
    if (this.location) {
        const coords = this.location.coordinates;
        const hasValidCoords = Array.isArray(coords) && coords.length === 2 && (coords[0] !== 0 || coords[1] !== 0) && !isNaN(coords[0]) && !isNaN(coords[1]);

        if (hasValidCoords) {
            this.location.type = 'Point';
        } else {
            this.location.type = undefined;
            this.location.coordinates = undefined;
        }

        if (!hasValidCoords && (!this.location.name || !this.location.name.trim())) {
            this.location = undefined;
        }
    }
    next();
});

/* ── Indexes for search and filtering ── */
itemSchema.index({ title: 'text', description: 'text', category: 'text' });
itemSchema.index({ type: 1, status: 1, isDeleted: 1 });
itemSchema.index({ createdBy: 1 });
itemSchema.index({ institutionName: 1 });
itemSchema.index({ category: 1 });
itemSchema.index({ createdAt: -1 });
itemSchema.index({ 'location.coordinates': '2dsphere' }, { sparse: true });

/* ── Static: find active items (exclude soft-deleted) ── */
itemSchema.statics.findActive = function (filter = {}) {
    return this.find({ ...filter, isDeleted: false });
};

module.exports = mongoose.model('Item', itemSchema);
