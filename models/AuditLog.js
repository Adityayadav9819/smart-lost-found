/**
 * AuditLog Model
 * Records all admin / sensitive actions for traceability.
 */
const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
    action: {
        type: String,
        required: true,
        trim: true,
    },
    performedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    targetType: {
        type: String,
        required: true,
        enum: ['User', 'Item'],
    },
    targetId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
    },
    ipAddress: {
        type: String,
        default: null,
    },
    timestamp: {
        type: Date,
        default: Date.now,
    },
});

/* ── Indexes ── */
auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ performedBy: 1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
