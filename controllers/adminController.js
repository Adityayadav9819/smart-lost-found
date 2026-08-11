/**
 * Admin Controller
 * Handles admin dashboard, user management, item management, and audit logs.
 */
const User = require('../models/User');
const Item = require('../models/Item');
const AuditLog = require('../models/AuditLog');
const PDFDocument = require('pdfkit');

/* ── GET /admin/dashboard  — Statistics overview ── */
exports.getDashboard = async (req, res, next) => {
    try {
        const [
            totalUsers,
            activeUsers,
            totalItems,
            lostItems,
            foundItems,
            openItems,
            closedItems,
            recentItems,
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ isDeleted: false }),
            Item.countDocuments({ isDeleted: false }),
            Item.countDocuments({ type: 'lost', isDeleted: false }),
            Item.countDocuments({ type: 'found', isDeleted: false }),
            Item.countDocuments({ status: 'open', isDeleted: false }),
            Item.countDocuments({ status: 'closed', isDeleted: false }),
            Item.find({ isDeleted: false })
                .sort({ createdAt: -1 })
                .limit(5)
                .populate('createdBy', 'name')
                .lean(),
        ]);

        // Count items with matches
        const matchedItems = await Item.countDocuments({
            isDeleted: false,
            'matches.0': { $exists: true },
        });

        res.render('admin/dashboard', {
            title: 'Admin Dashboard',
            stats: {
                totalUsers,
                activeUsers,
                deletedUsers: totalUsers - activeUsers,
                totalItems,
                lostItems,
                foundItems,
                openItems,
                closedItems,
                matchedItems,
            },
            recentItems,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /admin/users  — All users with report counts ── */
exports.getUsers = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 15;
        const skip = (page - 1) * limit;

        const [users, totalCount] = await Promise.all([
            User.find()
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            User.countDocuments(),
        ]);

        // Attach report count to each user
        const userIds = users.map((u) => u._id);
        const reportCounts = await Item.aggregate([
            { $match: { createdBy: { $in: userIds }, isDeleted: false } },
            { $group: { _id: '$createdBy', count: { $sum: 1 } } },
        ]);

        const countMap = new Map();
        reportCounts.forEach((r) => countMap.set(r._id.toString(), r.count));

        const usersWithCounts = users.map((u) => ({
            ...u,
            reportCount: countMap.get(u._id.toString()) || 0,
        }));

        const totalPages = Math.ceil(totalCount / limit);

        res.render('admin/users', {
            title: 'Manage Users',
            users: usersWithCounts,
            currentPage: page,
            totalPages,
            totalCount,
            limit,
            query: req.query,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /admin/users/:id  — User detail with full info ── */
exports.getUserDetail = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id).lean();
        if (!user) {
            req.flash('error', 'User not found.');
            return res.redirect('/admin/users');
        }

        const reportCount = await Item.countDocuments({
            createdBy: user._id,
            isDeleted: false,
        });

        const recentReports = await Item.find({
            createdBy: user._id,
            isDeleted: false,
        })
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        res.render('admin/user-detail', {
            title: `User: ${user.name}`,
            user,
            reportCount,
            recentReports,
        });
    } catch (err) {
        next(err);
    }
};

/* ── POST /admin/users/:id/delete  — Soft delete user ── */
exports.deleteUser = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            req.flash('error', 'User not found.');
            return res.redirect('/admin/users');
        }

        // Don't allow deleting yourself
        if (user._id.toString() === req.session.user._id.toString()) {
            req.flash('error', 'You cannot delete your own account.');
            return res.redirect('/admin/users');
        }

        user.isDeleted = true;
        user.deletedAt = new Date();
        await user.save();

        req.flash('success', `User "${user.name}" has been soft deleted.`);
        res.redirect('/admin/users');
    } catch (err) {
        next(err);
    }
};

/* ── POST /admin/users/:id/restore  — Restore soft-deleted user ── */
exports.restoreUser = async (req, res, next) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            req.flash('error', 'User not found.');
            return res.redirect('/admin/users');
        }

        user.isDeleted = false;
        user.deletedAt = null;
        await user.save();

        req.flash('success', `User "${user.name}" has been restored.`);
        res.redirect('/admin/users');
    } catch (err) {
        next(err);
    }
};

/* ── GET /admin/items  — All items (including soft-deleted) ── */
exports.getItems = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 15;
        const skip = (page - 1) * limit;

        const filter = {};

        // Filter by type if specified
        if (req.query.type && ['lost', 'found'].includes(req.query.type)) {
            filter.type = req.query.type;
        }

        // Filter by status if specified
        if (req.query.status && ['open', 'closed', 'claimed', 'resolved'].includes(req.query.status)) {
            filter.status = req.query.status;
        }

        // Filter by AI matches if specified
        if (req.query.matched === 'true') {
            filter['matches.0'] = { $exists: true };
        }

        // Optional filter by deletion status
        if (req.query.showDeleted === 'true') {
            // show all
        } else {
            filter.isDeleted = false;
        }

        const [items, totalCount] = await Promise.all([
            Item.find(filter)
                .populate('createdBy', 'name email')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Item.countDocuments(filter),
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        res.render('admin/items', {
            title: 'Manage Items',
            items,
            currentPage: page,
            totalPages,
            totalCount,
            limit,
            query: req.query,
        });
    } catch (err) {
        next(err);
    }
};

/* ── POST /admin/items/:id/delete  — Soft delete item (admin) ── */
exports.deleteItem = async (req, res, next) => {
    try {
        const item = await Item.findById(req.params.id);
        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/admin/items');
        }

        item.isDeleted = true;
        item.deletedAt = new Date();
        await item.save();

        req.flash('success', `Item "${item.title}" has been soft deleted.`);
        res.redirect('/admin/items');
    } catch (err) {
        next(err);
    }
};

/* ── POST /admin/items/:id/restore  — Restore soft-deleted item ── */
exports.restoreItem = async (req, res, next) => {
    try {
        const item = await Item.findById(req.params.id);
        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/admin/items');
        }

        item.isDeleted = false;
        item.deletedAt = null;
        await item.save();

        req.flash('success', `Item "${item.title}" has been restored.`);
        res.redirect('/admin/items');
    } catch (err) {
        next(err);
    }
};

/* ── GET /admin/audit-logs  — Audit log viewer with pagination ── */
exports.getAuditLogs = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 20;
        const skip = (page - 1) * limit;

        const [logs, totalCount] = await Promise.all([
            AuditLog.find()
                .populate('performedBy', 'name email')
                .sort({ timestamp: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            AuditLog.countDocuments(),
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        res.render('admin/audit-logs', {
            title: 'Audit Logs',
            logs,
            currentPage: page,
            totalPages,
            totalCount,
            limit,
            query: req.query,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /admin/export-pdf  — Export system report as PDF ── */
exports.exportPdfReport = async (req, res, next) => {
    try {
        const [totalUsers, totalItems, resolvedItems, recentItems] = await Promise.all([
            User.countDocuments({ isDeleted: false }),
            Item.countDocuments({ isDeleted: false }),
            Item.countDocuments({ status: 'resolved', isDeleted: false }),
            Item.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(20).populate('createdBy', 'name').lean()
        ]);

        const doc = new PDFDocument({ margin: 50 });

        res.setHeader('Content-disposition', 'attachment; filename="smart-lost-found-report.pdf"');
        res.setHeader('Content-type', 'application/pdf');

        doc.pipe(res);

        // Header
        doc.fontSize(20).text('Smart Lost & Found - System Report', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
        doc.moveDown(2);

        // Stats
        doc.fontSize(16).text('System Statistics', { underline: true });
        doc.moveDown(0.5);
        doc.fontSize(12).text(`Total Active Users: ${totalUsers}`);
        doc.text(`Total Active Items: ${totalItems}`);
        doc.text(`Resolved Cases: ${resolvedItems}`);
        doc.moveDown(2);

        // Recent Items
        doc.fontSize(16).text('Recent Items (Last 20)', { underline: true });
        doc.moveDown();

        recentItems.forEach((item, i) => {
            const userName = item.createdBy ? item.createdBy.name : 'Unknown User';
            doc.fontSize(11).text(`${i + 1}. ${item.title} (${item.type.toUpperCase()}) - ${item.status}`);
            doc.fontSize(10).fillColor('gray').text(`   Reported by ${userName} in ${item.category} on ${new Date(item.createdAt).toLocaleDateString()}`);
            doc.fillColor('black').moveDown(0.5);
        });

        doc.end();
    } catch (err) {
        next(err);
    }
};
