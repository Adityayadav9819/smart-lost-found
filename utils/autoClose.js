/**
 * Auto-Close Expired Items Utility
 * Automatically sets item status from 'open' to 'closed'
 * if an item has not been claimed or resolved within 30 days of creation.
 */
const Item = require('../models/Item');

async function autoCloseExpiredItems() {
    try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const result = await Item.updateMany(
            {
                status: 'open',
                isDeleted: false,
                createdAt: { $lte: thirtyDaysAgo },
            },
            { $set: { status: 'closed' } }
        );
        if (result.modifiedCount > 0) {
            console.log(`🧹 Auto-closed ${result.modifiedCount} expired item(s) older than 30 days.`);
        }
    } catch (err) {
        console.error('Error auto-closing expired items:', err.message);
    }
}

module.exports = autoCloseExpiredItems;
