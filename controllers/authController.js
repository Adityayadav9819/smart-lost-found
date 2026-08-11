const User = require('../models/User');

const PERSONAL_EMAIL_DOMAINS = [
    'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
    'icloud.com', 'aol.com', 'rediffmail.com', 'mail.com',
    'protonmail.com', 'yandex.com', 'live.com'
];

function isPersonalEmail(email) {
    const domain = email.toLowerCase().split('@')[1];
    return PERSONAL_EMAIL_DOMAINS.includes(domain);
}

const VES_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+\.[a-zA-Z0-9._%+-]+\.\d{7}@ves\.ac\.in$/i;

/* ── GET /auth/register ── */
exports.getRegister = (req, res) => {
    res.render('auth/register', { title: 'Register' });
};

/* ── POST /auth/register ── */
exports.postRegister = async (req, res, next) => {
    try {
        const { name, email, password, userType, institutionName, customInstitutionName } = req.body;

        const isInstitutional = userType === 'institutional';
        let selectedInstitution = '';
        if (isInstitutional) {
            if (institutionName === 'Other Institution' && customInstitutionName && customInstitutionName.trim()) {
                selectedInstitution = customInstitutionName.trim();
            } else {
                selectedInstitution = institutionName || 'VES College of Arts, Science & Commerce (Autonomous)';
            }
        }
        const normalizedEmail = email.trim().toLowerCase();

        // Prevent VES College emails from registering as individual accounts
        if (!isInstitutional && normalizedEmail.endsWith('@ves.ac.in')) {
            req.flash(
                'error',
                'Registration Blocked: @ves.ac.in email addresses belong to an institution. Please select "Institution Member" as your account type.'
            );
            return res.redirect('/auth/register');
        }

        // Institutional Registration Validations
        if (isInstitutional) {
            // Block personal email domains (Gmail, Yahoo, Outlook, etc.) for Institutional accounts
            if (isPersonalEmail(normalizedEmail)) {
                req.flash(
                    'error',
                    `Registration Blocked: Personal email domain (@${normalizedEmail.split('@')[1]}) is not allowed for Institutional accounts. Please use your official college/institution email address.`
                );
                return res.redirect('/auth/register');
            }

            // Strict Validation for VES College of Arts, Science & Commerce (Autonomous)
            if (selectedInstitution === 'VES College of Arts, Science & Commerce (Autonomous)') {
                if (!normalizedEmail.endsWith('@ves.ac.in')) {
                    req.flash(
                        'error',
                        'Registration Blocked: You selected "VES College of Arts, Science & Commerce (Autonomous)". You must use an official @ves.ac.in email address to register for this institution.'
                    );
                    return res.redirect('/auth/register');
                }

                if (!VES_EMAIL_REGEX.test(normalizedEmail)) {
                    req.flash(
                        'error',
                        'Registration Blocked: Invalid email format for VES College! Please use your official student email ID ending with your 7-digit ID (e.g. name.surname.7digitID@ves.ac.in).'
                    );
                    return res.redirect('/auth/register');
                }
            }
        }

        // Check if user already exists
        const existing = await User.findOne({ email: normalizedEmail });
        if (existing) {
            req.flash('error', 'An account with this email address already exists.');
            return res.redirect('/auth/register');
        }

        // Create user
        const user = await User.create({
            name,
            email: normalizedEmail,
            password,
            userType: isInstitutional ? 'institutional' : 'individual',
            institutionName: selectedInstitution,
        });

        // Auto-login after registration
        req.session.user = {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            userType: user.userType,
            institutionName: user.institutionName,
        };

        req.flash('success', `Registration successful! Welcome to ${isInstitutional ? selectedInstitution : 'our community'}.`);
        
        if (isInstitutional) {
            return res.redirect('/items?scope=institution');
        }
        res.redirect('/items');
    } catch (err) {
        next(err);
    }
};

/* ── GET /auth/login ── */
exports.getLogin = (req, res) => {
    res.render('auth/login', { title: 'Login' });
};

/* ── POST /auth/login ── */
exports.postLogin = async (req, res, next) => {
    try {
        const { email, password, loginType } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        // Find user (include soft-deleted check)
        const user = await User.findOne({ email: normalizedEmail, isDeleted: false });
        if (!user) {
            req.flash('error', 'Invalid email or password.');
            return res.redirect('/auth/login');
        }

        // Compare password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            req.flash('error', 'Invalid email or password.');
            return res.redirect('/auth/login');
        }

        // Strict Check when logging in via Institution Sign In tab
        if (loginType === 'institutional') {
            if (user.userType !== 'institutional') {
                req.flash(
                    'error',
                    `Login Blocked: The account '${normalizedEmail}' is an Individual account. Please switch to the "Individual Sign In" tab to log in.`
                );
                return res.redirect('/auth/login');
            }

            // Verify institution domain requirements for VES College
            if (user.institutionName === 'VES College of Arts, Science & Commerce (Autonomous)' || normalizedEmail.endsWith('@ves.ac.in')) {
                if (!VES_EMAIL_REGEX.test(normalizedEmail)) {
                    req.flash(
                        'error',
                        'Login Blocked: VES College accounts must use an official @ves.ac.in student email ID format.'
                    );
                    return res.redirect('/auth/login');
                }
            }
        }

        // Create session
        req.session.user = {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            userType: user.userType || 'individual',
            institutionName: user.institutionName || '',
        };

        req.flash('success', `Welcome back, ${user.name}!`);

        // Redirect admin to dashboard
        if (user.role === 'admin') {
            return res.redirect('/admin/dashboard');
        }

        // Redirect institutional logins directly to institution scope
        if (loginType === 'institutional' || user.userType === 'institutional') {
            return res.redirect('/items?scope=institution');
        }

        res.redirect('/items');
    } catch (err) {
        next(err);
    }
};

/* ── GET /auth/profile ── */
exports.getProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.session.user._id).lean();
        if (!user) {
            req.flash('error', 'User not found.');
            return res.redirect('/');
        }

        const Item = require('../models/Item');
        const items = await Item.find({ createdBy: user._id, isDeleted: false })
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        const totalReported = await Item.countDocuments({ createdBy: user._id, isDeleted: false });
        const totalReturned = await Item.countDocuments({ createdBy: user._id, status: 'resolved', isDeleted: false });

        const pts = user.reputationPoints || 0;
        let nextBadge = { label: 'Helper', emoji: '🤝', minPoints: 50 };
        let prevPoints = 0;

        if (pts >= 250) {
            nextBadge = { label: 'Campus Legend', emoji: '👑', minPoints: 500 };
            prevPoints = 250;
        } else if (pts >= 100) {
            nextBadge = { label: 'Campus Hero', emoji: '🦸', minPoints: 250 };
            prevPoints = 100;
        } else if (pts >= 50) {
            nextBadge = { label: 'Star Finder', emoji: '⭐', minPoints: 100 };
            prevPoints = 50;
        } else {
            nextBadge = { label: 'Helper', emoji: '🤝', minPoints: 50 };
            prevPoints = 0;
        }

        const range = nextBadge.minPoints - prevPoints;
        const progressInTier = pts - prevPoints;
        const xpProgressPercent = Math.min(100, Math.max(0, Math.round((progressInTier / range) * 100)));

        res.render('auth/profile', {
            title: 'My Profile',
            user,
            items,
            totalReported,
            totalReturned,
            nextBadge,
            xpProgressPercent,
        });
    } catch (err) {
        next(err);
    }
};

/* ── GET /auth/logout ── */
exports.getLogout = (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Session destroy error:', err);
        }
        res.redirect('/auth/login');
    });
};
