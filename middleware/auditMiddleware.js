/**
 * Audit Middleware
 * Factory function that creates an AuditLog entry for admin actions.
 */
const AuditLog = require('../models/AuditLog');

/**
 * Create an audit logger middleware.
 * @param {string} action - e.g. 'SOFT_DELETE_USER', 'RESTORE_ITEM'
 * @param {string} targetType - 'User' or 'Item'
 * @returns {Function} Express middleware
 */
const logAction = (action, targetType) => async (req, res, next) => {
    try {
        await AuditLog.create({
            action,
            performedBy: req.session.user._id,
            targetType,
            targetId: req.params.id,
            ipAddress: req.ip,
        });
    } catch (err) {
        console.error('Audit log error:', err.message);
        // Non-blocking: continue even if audit fails
    }
    next();
};

module.exports = { logAction };
