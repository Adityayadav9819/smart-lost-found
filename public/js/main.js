/**
 * Main Client-Side JavaScript
 * Handles: mobile nav toggle, image preview, flash auto-dismiss, confirm dialogs.
 */
document.addEventListener('DOMContentLoaded', function () {

    /* ── Mobile Navigation Toggle ── */
    const navToggle = document.getElementById('navToggle');
    const navMenu = document.getElementById('navMenu');

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', function () {
            navMenu.classList.toggle('open');
            // Animate hamburger to X
            navToggle.classList.toggle('active');
        });

        // Close menu on link click (mobile)
        navMenu.querySelectorAll('.nav-link').forEach(function (link) {
            link.addEventListener('click', function () {
                navMenu.classList.remove('open');
                navToggle.classList.remove('active');
            });
        });
    }



    /* ── Auto-dismiss Flash Messages ── */
    const flashMessages = document.querySelectorAll('.flash');
    flashMessages.forEach(function (flash) {
        // Close button
        const closeBtn = flash.querySelector('.flash-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', function () {
                flash.style.animation = 'slideDown 0.3s ease reverse';
                setTimeout(function () {
                    flash.remove();
                }, 300);
            });
        }

        // Auto-dismiss after 5 seconds
        setTimeout(function () {
            if (flash && flash.parentNode) {
                flash.style.animation = 'slideDown 0.3s ease reverse';
                setTimeout(function () {
                    if (flash.parentNode) flash.remove();
                }, 300);
            }
        }, 5000);
    });

    /* ── Form Submit Loading State ── */
    document.querySelectorAll('form').forEach(function (form) {
        form.addEventListener('submit', function () {
            var btn = form.querySelector('button[type="submit"]');
            if (btn && !btn.classList.contains('btn--loading')) {
                btn.classList.add('btn--loading');
                btn.disabled = true;
            }
        });
    });

    /* ── Notification Bell Toggle & Mark Read ── */
    const notifBtn = document.getElementById('notifBtn');
    const notifMenu = document.getElementById('notifMenu');
    const markReadBtn = document.getElementById('markReadBtn');

    if (notifBtn && notifMenu) {
        notifBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            notifMenu.style.display = notifMenu.style.display === 'block' ? 'none' : 'block';
        });

        document.addEventListener('click', function (e) {
            if (notifMenu && !notifMenu.contains(e.target) && e.target !== notifBtn) {
                notifMenu.style.display = 'none';
            }
        });
    }

    if (markReadBtn) {
        markReadBtn.addEventListener('click', function () {
            const csrfInput = document.querySelector('input[name="_csrf"]');
            fetch('/notifications/read-all', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfInput ? csrfInput.value : '',
                },
            }).then(function () {
                const badge = document.getElementById('notifBadge');
                if (badge) badge.remove();
                document.querySelectorAll('.notif-item').forEach(function (el) {
                    el.style.background = 'transparent';
                });
                markReadBtn.remove();
            }).catch(function (err) {
                console.error('Error marking notifications as read:', err);
            });
        });
    }

    /* ── Remove page loader after load ── */
    var loader = document.querySelector('.page-loader');
    if (loader) {
        setTimeout(function () {
            loader.style.display = 'none';
        }, 1600);
    }

});
