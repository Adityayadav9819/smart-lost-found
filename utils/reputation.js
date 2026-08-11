/**
 * Reputation Utility
 * Manages user reputation points and badge calculation.
 */
const User = require('../models/User');

/* ── Point values for actions ── */
const POINT_VALUES = {
    REPORT_ITEM: 10,
    SUCCESSFUL_RETURN: 25,
    FIRST_MESSAGE: 5,
    CLAIM_REJECTED: -10,
    CLAIM_ACCEPTED: 15,
    DAILY_LOGIN: 2,
};

/* ── Badge thresholds ── */
const BADGES = [
    { name: 'newcomer', label: 'Newcomer', emoji: '🌱', minPoints: 0 },
    { name: 'helper', label: 'Helper', emoji: '🤝', minPoints: 50 },
    { name: 'star_finder', label: 'Star Finder', emoji: '⭐', minPoints: 100 },
    { name: 'campus_hero', label: 'Campus Hero', emoji: '🦸', minPoints: 250 },
];

/**
 * Calculate the badge a user should have based on points.
 * @param {number} points
 * @returns {Object} badge info
 */
function calculateBadge(points) {
    let badge = BADGES[0];
    for (let i = BADGES.length - 1; i >= 0; i--) {
        if (points >= BADGES[i].minPoints) {
            badge = BADGES[i];
            break;
        }
    }
    return badge;
}

/**
 * Award points to a user and update their badge.
 * @param {string} userId
 * @param {string} action - key from POINT_VALUES
 * @returns {Object} { points, badge }
 */
async function awardPoints(userId, action) {
    const pointValue = POINT_VALUES[action];
    if (pointValue === undefined) {
        console.warn(`Unknown reputation action: ${action}`);
        return null;
    }

    const user = await User.findById(userId);
    if (!user) return null;

    // Update points (never go below 0)
    user.reputationPoints = Math.max(0, (user.reputationPoints || 0) + pointValue);

    // Update badge
    const badge = calculateBadge(user.reputationPoints);
    if (!user.badges.includes(badge.name)) {
        user.badges.push(badge.name);
    }

    await user.save();

    return {
        points: user.reputationPoints,
        badge,
        change: pointValue,
    };
}

/**
 * Get badge info for display.
 * @param {number} points
 * @returns {Object} { name, label, emoji, minPoints }
 */
function getBadgeForPoints(points) {
    return calculateBadge(points || 0);
}

module.exports = {
    POINT_VALUES,
    BADGES,
    awardPoints,
    calculateBadge,
    getBadgeForPoints,
};
