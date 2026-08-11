/**
 * Theme Toggle Script
 * Persists dark/light preference in localStorage and applies on load.
 */
(function () {
    const STORAGE_KEY = 'lf-theme';

    /** Get saved theme or default to 'light' */
    function getSavedTheme() {
        return localStorage.getItem(STORAGE_KEY) || 'light';
    }

    /** Apply theme to <html> element */
    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem(STORAGE_KEY, theme);
        window.dispatchEvent(new CustomEvent('themeChanged', { detail: { theme } }));
    }

    /** Toggle between light and dark */
    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'light' ? 'dark' : 'light';
        applyTheme(next);
    }

    // Apply saved theme immediately (prevents flash)
    applyTheme(getSavedTheme());

    // Bind toggle button after DOM loads
    document.addEventListener('DOMContentLoaded', function () {
        const toggleBtn = document.getElementById('themeToggle');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', toggleTheme);
        }
    });
})();
