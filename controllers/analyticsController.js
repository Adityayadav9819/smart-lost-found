/**
 * Analytics Controller
 * Aggregates data for the admin analytics dashboard.
 */
const Item = require('../models/Item');
const User = require('../models/User');
const Claim = require('../models/Claim');

/* ── GET /admin/analytics — Analytics dashboard ── */
exports.getAnalytics = async (req, res, next) => {
    try {
        const now = new Date();
        const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

        // 1. Items per day (last 30 days)
        const itemsPerDay = await Item.aggregate([
            { $match: { createdAt: { $gte: thirtyDaysAgo }, isDeleted: false } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                    count: { $sum: 1 },
                },
            },
            { $sort: { _id: 1 } },
        ]);

        // 2. Category distribution
        const categoryDist = await Item.aggregate([
            { $match: { isDeleted: false } },
            { $group: { _id: '$category', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
        ]);

        // 3. Lost vs found counts
        const typeDist = await Item.aggregate([
            { $match: { isDeleted: false } },
            { $group: { _id: '$type', count: { $sum: 1 } } },
        ]);

        // 4. Status distribution
        const statusDist = await Item.aggregate([
            { $match: { isDeleted: false } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]);

        // 5. Totals
        const [totalItems, totalUsers, totalClaims, resolvedItems] = await Promise.all([
            Item.countDocuments({ isDeleted: false }),
            User.countDocuments({ isDeleted: false }),
            Claim.countDocuments(),
            Item.countDocuments({ isDeleted: false, status: 'resolved' }),
        ]);

        const recoveryRate = totalItems > 0
            ? Math.round((resolvedItems / totalItems) * 100)
            : 0;

        // 6. Top users by reputation
        const topUsers = await User.find({ isDeleted: false })
            .select('name reputationPoints badges')
            .sort({ reputationPoints: -1 })
            .limit(10)
            .lean();

        // 7. Recent claims
        const recentClaims = await Claim.find()
            .populate('claimant', 'name')
            .populate('item', 'title type')
            .sort({ createdAt: -1 })
            .limit(5)
            .lean();

        res.render('admin/analytics', {
            title: 'Analytics Dashboard',
            itemsPerDay: JSON.stringify(itemsPerDay),
            categoryDist: JSON.stringify(categoryDist),
            typeDist: JSON.stringify(typeDist),
            statusDist: JSON.stringify(statusDist),
            totalItems,
            totalUsers,
            totalClaims,
            resolvedItems,
            recoveryRate,
            topUsers,
            recentClaims,
        });
    } catch (err) {
        next(err);
    }
};
