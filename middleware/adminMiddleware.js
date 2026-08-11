/**
 * Admin Middleware
 * Restricts routes to users with the 'admin' role.
 */

const isAdmin = (req, res, next) => {
    if (req.session && req.session.user && req.session.user.role === 'admin') {
        return next();
    }
    req.flash('error', 'Access denied. Admin privileges required.');
    return res.redirect('/items');
};

module.exports = { isAdmin };
