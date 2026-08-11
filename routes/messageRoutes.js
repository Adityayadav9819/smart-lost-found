/**
 * Message Routes
 * Inbox, conversation threads, and sending messages.
 * All routes require authentication.
 */
const express = require('express');
const router = express.Router();
const messageController = require('../controllers/messageController');
const { isAuthenticated } = require('../middleware/authMiddleware');
const { validateObjectId } = require('../middleware/validateMiddleware');

/* ── All message routes require authentication ── */
router.use(isAuthenticated);

/* ── Inbox ── */
router.get('/', messageController.getInbox);

/* ── Conversation thread ── */
router.get(
    '/:itemId/:userId',
    validateObjectId('itemId'),
    validateObjectId('userId'),
    messageController.getConversation
);

/* ── Send message ── */
router.post(
    '/:itemId/:userId',
    validateObjectId('itemId'),
    validateObjectId('userId'),
    messageController.sendMessage
);

module.exports = router;
