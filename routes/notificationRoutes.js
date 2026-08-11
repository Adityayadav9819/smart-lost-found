/**
 * Notification Routes
 * Handles marking in-app notifications as read.
 */
const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const { isAuthenticated } = require('../middleware/authMiddleware');

router.use(isAuthenticated);

/* ── POST /notifications/read-all  — Mark all user notifications as read ── */
router.post('/read-all', async (req, res, next) => {
    try {
        await Notification.updateMany({ user: req.session.user._id, isRead: false }, { isRead: true });
        res.json({ success: true });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
