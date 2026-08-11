/**
 * User Model
 * Handles user data with soft delete, password hashing, and role-based access.
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
            minlength: [2, 'Name must be at least 2 characters'],
            maxlength: [100, 'Name cannot exceed 100 characters'],
        },
        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
        },
        password: {
            type: String,
            required: [true, 'Password is required'],
            minlength: [6, 'Password must be at least 6 characters'],
        },
        role: {
            type: String,
            enum: ['user', 'admin'],
            default: 'user',
        },
        userType: {
            type: String,
            enum: ['individual', 'institutional'],
            default: 'individual',
        },
        institutionName: {
            type: String,
            default: '',
            trim: true,
        },
        reputationPoints: {
            type: Number,
            default: 0,
            min: 0,
        },
        badges: [{
            type: String,
            enum: ['newcomer', 'helper', 'star_finder', 'campus_hero'],
        }],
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

/* ── Indexes ── */
userSchema.index({ isDeleted: 1 });

/* ── Pre-save: hash password ── */
userSchema.pre('save', async function (next) {
    if (!this.isModified('password')) return next();
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

/* ── Instance method: compare password ── */
userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

/* ── Static: find active users (exclude soft-deleted) ── */
userSchema.statics.findActive = function (filter = {}) {
    return this.find({ ...filter, isDeleted: false });
};

module.exports = mongoose.model('User', userSchema);
