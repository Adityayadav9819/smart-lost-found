/**
 * Leaderboard Controller
 * Renders top Good Samaritans on campus.
 */
const User = require('../models/User');
const Item = require('../models/Item');
const { getBadgeForPoints } = require('../utils/reputation');

exports.getLeaderboard = async (req, res, next) => {
    try {
        const topUsers = await User.find({ isDeleted: { $ne: true } })
            .select('name email reputationPoints badges createdAt')
            .sort({ reputationPoints: -1, createdAt: 1 })
            .limit(20)
            .lean();

        // Attach rank, badge, and returned count for each top user
        const leaders = await Promise.all(
            topUsers.map(async (u, index) => {
                const returnedCount = await Item.countDocuments({
                    createdBy: u._id,
                    status: 'resolved',
                    isDeleted: false,
                });
                return {
                    ...u,
                    rank: index + 1,
                    badge: getBadgeForPoints(u.reputationPoints || 0),
                    returnedCount,
                };
            })
        );

        res.render('leaderboard', {
            title: 'Campus Leaderboard',
            leaders,
        });
    } catch (err) {
        next(err);
    }
};
