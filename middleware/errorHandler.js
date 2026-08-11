/**
 * Global Error Handler Middleware
 * Catches all errors and renders a friendly error page.
 */

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
    // Log for debugging
    console.error('🔥 Error:', err.stack || err.message || err);

    // CSRF token error
    if (err.code === 'EBADCSRFTOKEN') {
        req.flash('error', 'Form has expired. Please try again.');
        return res.redirect('back');
    }

    const statusCode = err.statusCode || 500;
    const message =
        process.env.NODE_ENV === 'production' && statusCode === 500
            ? 'Something went wrong. Please try again later.'
            : err.message || 'Internal Server Error';

    res.status(statusCode).render('error', {
        title: `Error ${statusCode}`,
        statusCode,
        message,
    });
};

module.exports = errorHandler;
