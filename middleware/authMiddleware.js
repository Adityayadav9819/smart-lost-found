/**
 * Authentication Middleware
 * Guards routes to allow only authenticated or guest users.
 */

/** Require authenticated session */
const isAuthenticated = (req, res, next) => {
    if (req.session && req.session.user) {
        return next();
    }
    req.flash('error', 'Please log in to access this page.');
    return res.redirect('/auth/login');
};

/** Allow only unauthenticated users (login / register pages) */
const isGuest = (req, res, next) => {
    if (req.session && req.session.user) {
        return res.redirect('/items');
    }
    return next();
};

module.exports = { isAuthenticated, isGuest };
