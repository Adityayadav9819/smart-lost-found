/**
 * Item Controller
 * Handles CRUD operations for lost/found items with pagination, search,
 * filtering, and AI matching on creation.
 */
const Item = require('../models/Item');
const { findMatches } = require('../utils/aiMatcher');
const QRCode = require('qrcode');

const { canUserViewItem } = require('../utils/institutionHelper');

/* ── GET /items  — List items with pagination, search, and filters ── */
exports.listItems = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const skip = (page - 1) * limit;

        const user = req.session ? req.session.user : null;
        const isAdmin = user && user.role === 'admin';
        const userEmail = user && user.email ? user.email.toLowerCase() : '';
        const isVesEmail = userEmail.endsWith('@ves.ac.in');

        const isInstitutionalUser = (user && user.userType === 'institutional') || isVesEmail;
        const userInstitution = (user && user.institutionName)
            ? user.institutionName
            : (isVesEmail ? 'VES College of Arts, Science & Commerce (Autonomous)' : '');

        let activeScope = isInstitutionalUser ? 'institution' : 'all';
        const filter = { isDeleted: false };

        // Exclude resolved items for non-admin users
        if (!isAdmin) {
            filter.status = { $ne: 'resolved' };
        }

        // Keyword search (sanitized — no raw regex from user)
        if (req.query.keyword && req.query.keyword.trim()) {
            const keyword = req.query.keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.$or = [
                { title: { $regex: keyword, $options: 'i' } },
                { description: { $regex: keyword, $options: 'i' } },
            ];
        }

        // Type filter
        if (req.query.type && ['lost', 'found'].includes(req.query.type)) {
            filter.type = req.query.type;
        }

        // Category filter
        if (req.query.category) {
            filter.category = req.query.category;
        }

        // Status filter
        if (req.query.status && ['open', 'closed', 'claimed', 'resolved'].includes(req.query.status)) {
            if (req.query.status === 'resolved' && !isAdmin) {
                filter.status = { $ne: 'resolved' };
            } else {
                filter.status = req.query.status;
            }
        }

        // Date range filter
        if (req.query.dateFrom || req.query.dateTo) {
            filter.createdAt = {};
            if (req.query.dateFrom) {
                filter.createdAt.$gte = new Date(req.query.dateFrom);
            }
            if (req.query.dateTo) {
                const toDate = new Date(req.query.dateTo);
                toDate.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = toDate;
            }
        }

        const allItems = await Item.find(filter)
            .populate('createdBy', 'name email userType institutionName')
            .sort({ createdAt: -1 })
            .lean();

        // 100% Guaranteed Domain & Institution Isolation Filtering:
        const items = allItems.filter(item => canUserViewItem(user, item));

        const totalCount = items.length;
        const totalPages = Math.ceil(totalCount / limit);
        const paginatedItems = items.slice(skip, skip + limit);

        if (req.query.json === 'true' || (req.headers.accept && req.headers.accept.includes('application/json'))) {
            return res.json({
                items: paginatedItems,
                totalCount,
                totalPages,
                currentPage: page,
                isAdmin,
                activeScope,
                userInstitution,
            });
        }

        res.render('items/list', {
            title: activeScope === 'institution' ? `${userInstitution || 'Institutional'} Items` : 'All Items',
            items: paginatedItems,
            currentPage: page,
            totalPages,
            totalCount,
            limit,
            query: req.query,
            activeScope,
            userInstitution,
            isInstitutionalUser,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /items/create  — Show create form ── */
exports.getCreateItem = (req, res) => {
    res.render('items/create', { title: 'Report Item' });
};

/* ── POST /items  — Create new item + trigger AI matching ── */
exports.postCreateItem = async (req, res, next) => {
    try {
        const { title, description, category, type, verificationQuestion, secretVerification, locationName, locationLat, locationLng } = req.body;

        const User = require('../models/User');
        const userDoc = req.session.user ? await User.findById(req.session.user._id).select('institutionName userType email').lean() : null;
        let userInstitution = (userDoc && userDoc.institutionName) ? userDoc.institutionName : '';
        if (!userInstitution && userDoc && userDoc.email && userDoc.email.toLowerCase().endsWith('@ves.ac.in')) {
            userInstitution = 'VES College of Arts, Science & Commerce (Autonomous)';
        }

        const itemData = {
            title,
            description,
            category,
            type,
            verificationQuestion: verificationQuestion || '',
            secretVerification: secretVerification || '',
            createdBy: req.session.user._id,
            institutionName: userInstitution,
        };

        // Handle location
        const lat = parseFloat(locationLat) || 0;
        const lng = parseFloat(locationLng) || 0;
        if (lat !== 0 || lng !== 0) {
            itemData.location = {
                type: 'Point',
                coordinates: [lng, lat], // GeoJSON: [longitude, latitude]
                name: locationName ? locationName.trim() : '',
            };
        } else if (locationName && locationName.trim()) {
            itemData.location = {
                name: locationName.trim(),
            };
        }

        // Handle image upload with AI Face Recognition Protection
        if (req.file) {
            const { detectHumanFace } = require('../utils/faceDetector');
            const fs = require('fs');
            const path = require('path');
            const filePath = path.join(__dirname, '../public/uploads', req.file.filename);

            const hasFace = await detectHumanFace(filePath);
            if (hasFace) {
                // Delete image file immediately to protect privacy
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
                req.flash('error', '⚠️ Privacy Protection: A human face was detected in your photo! For safety and privacy reasons, photos containing human faces cannot be uploaded. Please upload a photo of the item only.');
                return res.redirect('/items/create');
            }

            itemData.image = req.file.filename;
        }

        const newItem = await Item.create(itemData);

        // Award reputation points
        const { awardPoints } = require('../utils/reputation');
        awardPoints(req.session.user._id, 'REPORT_ITEM').catch(() => { });

        // Trigger AI matching in background (non-blocking)
        findMatches(newItem).catch((err) => {
            console.error('AI Matching error:', err.message);
        });

        req.flash('success', 'Item reported successfully! +10 reputation points. AI is looking for matches…');
        res.redirect('/items');
    } catch (err) {
        next(err);
    }
};


/* ── GET /items/:id  — Item detail ── */
exports.getItemDetail = async (req, res, next) => {
    try {
        const item = await Item.findOne({ _id: req.params.id, isDeleted: false })
            .populate('createdBy', 'name email userType institutionName')
            .populate('matches.itemId', 'title type category image status')
            .lean();

        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/items');
        }

        // Check institutional privacy isolation
        const user = req.session ? req.session.user : null;
        if (!canUserViewItem(user, item)) {
            req.flash('error', '🔒 Access Denied: This lost & found item is private to members of its campus domain network.');
            return res.redirect('/items');
        }

        // Build dynamic URL accessible by mobile phone camera scanners
        let host = req.get('x-forwarded-host') || req.get('host');
        let protocol = req.get('x-forwarded-proto') || req.protocol;
        let itemUrl = `${protocol}://${host}/items/${item._id}`;

        if (host.includes('localhost') || host.includes('127.0.0.1')) {
            if (process.env.APP_URL) {
                itemUrl = `${process.env.APP_URL.replace(/\/$/, '')}/items/${item._id}`;
            } else {
                // Use LAN IP address for local network mobile device accessibility
                itemUrl = `http://10.61.59.104:3000/items/${item._id}`;
            }
        }

        const qrCodeDataUrl = await QRCode.toDataURL(itemUrl);

        res.render('items/detail', { title: item.title, item, qrCodeUrl: qrCodeDataUrl });
    } catch (err) {
        next(err);
    }
};

/* ── POST /items/:id/delete  — Soft delete (owner only) ── */
exports.deleteItem = async (req, res, next) => {
    try {
        const item = await Item.findOne({ _id: req.params.id, isDeleted: false });

        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/items');
        }

        // Check ownership
        if (item.createdBy.toString() !== req.session.user._id.toString()) {
            req.flash('error', 'You can only delete your own items.');
            return res.redirect('/items');
        }

        item.isDeleted = true;
        item.deletedAt = new Date();
        await item.save();

        req.flash('success', 'Item deleted successfully.');
        res.redirect('/my-reports');
    } catch (err) {
        next(err);
    }
};

/* ── GET /my-reports  — Current user's items ── */
exports.getMyReports = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = 10;
        const skip = (page - 1) * limit;

        const filter = { createdBy: req.session.user._id, isDeleted: false };

        const [items, totalCount] = await Promise.all([
            Item.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            Item.countDocuments(filter),
        ]);

        const totalPages = Math.ceil(totalCount / limit);

        res.render('items/my-reports', {
            title: 'My Reports',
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

/* ── GET /items/:id/matches  — View AI matches for an item ── */
exports.getItemMatches = async (req, res, next) => {
    try {
        const item = await Item.findOne({ _id: req.params.id, isDeleted: false })
            .populate({
                path: 'matches.itemId',
                select: 'title description type category image status createdBy createdAt',
                populate: { path: 'createdBy', select: 'name' },
            })
            .lean();

        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/items');
        }

        // Filter out deleted matches and sort by score descending
        const validMatches = (item.matches || [])
            .filter((m) => m.itemId && !m.itemId.isDeleted)
            .sort((a, b) => b.score - a.score);

        res.render('items/matches', {
            title: `Matches for "${item.title}"`,
            item,
            matches: validMatches,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /items/:id/poster-pdf — Printable Campus Flyer Poster PDF ── */
exports.generateCampusPosterPDF = async (req, res, next) => {
    try {
        const item = await Item.findOne({ _id: req.params.id, isDeleted: false })
            .populate('createdBy', 'name email')
            .lean();

        if (!item) {
            req.flash('error', 'Item not found.');
            return res.redirect('/items');
        }

        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ size: 'A4', margin: 40 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="Campus-Poster-${item._id}.pdf"`);

        doc.pipe(res);

        // Header Background
        const isLost = item.type === 'lost';
        const primaryColor = isLost ? '#EF4444' : '#10B981';

        doc.rect(0, 0, doc.page.width, 100).fill(primaryColor);

        doc.fillColor('#FFFFFF')
            .fontSize(28)
            .font('Helvetica-Bold')
            .text(`CAMPUS ${item.type.toUpperCase()} NOTICE`, 0, 30, { align: 'center' });

        doc.fontSize(14)
            .font('Helvetica')
            .text('SMART LOST & FOUND MANAGEMENT SYSTEM', 0, 68, { align: 'center' });

        doc.moveDown(4);

        // Title
        doc.fillColor('#1E293B')
            .fontSize(24)
            .font('Helvetica-Bold')
            .text(item.title, 40, 130, { align: 'center' });

        // Category & Date Badge
        doc.fontSize(12)
            .font('Helvetica')
            .fillColor('#64748B')
            .text(`Category: ${item.category.toUpperCase()}   |   Date: ${new Date(item.createdAt).toLocaleDateString()}`, 0, 165, { align: 'center' });

        // Location
        if (item.location && item.location.name) {
            doc.fontSize(13)
                .fillColor('#334155')
                .font('Helvetica-Bold')
                .text(`📍 Location: ${item.location.name}`, 0, 188, { align: 'center' });
        }

        // Description Box
        doc.rect(40, 220, doc.page.width - 80, 90)
            .fillAndStroke('#F8FAFC', '#E2E8F0');

        doc.fillColor('#334155')
            .fontSize(11)
            .font('Helvetica')
            .text(item.description || 'No additional details provided.', 55, 235, {
                width: doc.page.width - 110,
                align: 'left',
            });

        // QR Code Box
        const host = req.get('x-forwarded-host') || req.get('host');
        const protocol = req.get('x-forwarded-proto') || req.protocol;
        let itemUrl = `${protocol}://${host}/items/${item._id}`;
        if (host.includes('localhost') || host.includes('127.0.0.1')) {
            if (process.env.APP_URL) {
                itemUrl = `${process.env.APP_URL.replace(/\/$/, '')}/items/${item._id}`;
            } else {
                itemUrl = `http://10.61.59.104:3000/items/${item._id}`;
            }
        }

        const qrCodeBuffer = await QRCode.toBuffer(itemUrl, { margin: 2, width: 180 });

        const qrY = 340;
        doc.image(qrCodeBuffer, (doc.page.width - 160) / 2, qrY, { width: 160, height: 160 });

        doc.fontSize(13)
            .font('Helvetica-Bold')
            .fillColor(primaryColor)
            .text('📱 SCAN WITH PHONE CAMERA TO VIEW OR CLAIM', 0, qrY + 175, { align: 'center' });

        doc.fontSize(10)
            .font('Helvetica')
            .fillColor('#64748B')
            .text(`Direct Web Link: ${itemUrl}`, 0, qrY + 200, { align: 'center' });

        // Footer
        doc.fontSize(9)
            .fillColor('#94A3B8')
            .text('Smart Lost & Found System • Powered by AI matching engine', 0, doc.page.height - 35, { align: 'center' });

        doc.end();
    } catch (err) {
        next(err);
    }
};
