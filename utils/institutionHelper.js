/**
 * Institution & Domain Helper for Strict Campus Isolation
 */

function getEmailDomain(email) {
    if (!email || typeof email !== 'string') return '';
    const parts = email.trim().toLowerCase().split('@');
    return parts.length > 1 ? parts[1] : '';
}

/**
 * Get normalized institution key or domain for a user or item
 */
function getInstitutionKey(userOrItem) {
    if (!userOrItem) return '';

    // Extract email from object or nested createdBy
    let email = '';
    if (typeof userOrItem.email === 'string') {
        email = userOrItem.email;
    } else if (userOrItem.createdBy && typeof userOrItem.createdBy.email === 'string') {
        email = userOrItem.createdBy.email;
    }

    const domain = getEmailDomain(email);

    // Extract institutionName string
    let instName = '';
    if (typeof userOrItem.institutionName === 'string') {
        instName = userOrItem.institutionName;
    } else if (userOrItem.createdBy && typeof userOrItem.createdBy.institutionName === 'string') {
        instName = userOrItem.createdBy.institutionName;
    }
    instName = instName.trim();

    // Map VES College domain & name
    if (domain === 'ves.ac.in' || instName.includes('VES College of Arts')) {
        return 'ves.ac.in';
    }

    if (domain) {
        const personalDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'rediffmail.com'];
        if (!personalDomains.includes(domain)) {
            return domain;
        }
    }

    if (instName) {
        return instName.toLowerCase();
    }

    return '';
}

/**
 * Check if a given user can view a given lost & found item
 * - Institutional items: ONLY users from the exact same institution domain can view
 * - Individual items: ONLY individual community users can view
 */
function canUserViewItem(user, item) {
    if (!item) return false;
    if (user && user.role === 'admin') return true;

    const itemInstKey = getInstitutionKey(item);
    const userInstKey = getInstitutionKey(user);

    if (itemInstKey) {
        // Item belongs to an institution -> ONLY matching domain members can view
        return userInstKey === itemInstKey;
    } else {
        // Item is an individual community item -> ONLY non-institutional users can view
        return !userInstKey;
    }
}

module.exports = {
    getEmailDomain,
    getInstitutionKey,
    canUserViewItem,
};
