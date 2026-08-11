/**
 * Notification Helper Utility
 * Creates and retrieves notifications for users.
 */
const Notification = require('../models/Notification');

/**
 * Creates a new notification for a user
 */
async function createNotification(userId, type, title, message, link = '/items') {
    try {
        if (!userId) return null;
        return await Notification.create({
            user: userId,
            type,
            title,
            message,
            link,
        });
    } catch (err) {
        console.error('Notification creation error:', err.message);
        return null;
    }
}

module.exports = { createNotification };
