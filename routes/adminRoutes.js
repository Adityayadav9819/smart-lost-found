/**
 * Admin Routes
 * Dashboard, user & item management, audit logs.
 * Protected by both auth + admin middleware.
 */
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { isAuthenticated } = require('../middleware/authMiddleware');
const { isAdmin } = require('../middleware/adminMiddleware');
const { validateObjectId } = require('../middleware/validateMiddleware');
const { logAction } = require('../middleware/auditMiddleware');

/* ── All admin routes require auth + admin role ── */
router.use(isAuthenticated, isAdmin);

/* ── Dashboard ── */
router.get('/dashboard', adminController.getDashboard);
router.get('/export-pdf', adminController.exportPdfReport);

/* ── User management ── */
router.get('/users', adminController.getUsers);
router.get('/users/:id', validateObjectId('id'), adminController.getUserDetail);

router.post(
    '/users/:id/delete',
    validateObjectId('id'),
    logAction('SOFT_DELETE_USER', 'User'),
    adminController.deleteUser
);

router.post(
    '/users/:id/restore',
    validateObjectId('id'),
    logAction('RESTORE_USER', 'User'),
    adminController.restoreUser
);

/* ── Item management ── */
router.get('/items', adminController.getItems);

router.post(
    '/items/:id/delete',
    validateObjectId('id'),
    logAction('SOFT_DELETE_ITEM', 'Item'),
    adminController.deleteItem
);

router.post(
    '/items/:id/restore',
    validateObjectId('id'),
    logAction('RESTORE_ITEM', 'Item'),
    adminController.restoreItem
);

/* ── Audit logs ── */
router.get('/audit-logs', adminController.getAuditLogs);

module.exports = router;
