/**
 * cookies.js — STC Portfolio
 * ─────────────────────────────────────────────────────────────
 * Standalone Cookie Consent Manager
 *
 * Responsibilities:
 *   • Show/hide the cookie consent banner
 *   • Persist the user's choice in localStorage
 *   • Fire loadAnalytics() only after explicit "Accept"
 *   • Expose window.cookieConsent for external querying
 *
 * Usage: <script src="js/cookies.js"></script>
 *   (no imports needed — plain ES5-compatible IIFE)
 *
 * NOTE: This is the ONLY file that handles cookie banner logic.
 *       Do NOT add cookie banner code to ui-interactions.js or
 *       any other script.
 * ─────────────────────────────────────────────────────────────
 */

(function () {
    'use strict';

    /* ── Constants ─────────────────────────────────────────── */
    var STORAGE_KEY = 'stc_cookie_consent'; // 'accepted' | 'declined' | null
    var BANNER_SHOW_DELAY_MS = 300;         // slight delay before banner appears

    /* ── Analytics Stub ─────────────────────────────────────
       Replace the body of this function with your real
       analytics initialisation when ready (e.g. gtag, Plausible).
       It will ONLY be called after the user clicks "Accept".
    ─────────────────────────────────────────────────────────── */
    function loadAnalytics() {
        // TODO: initialise your analytics platform here.
        // Example (Google Analytics 4):
        //   var s = document.createElement('script');
        //   s.src = 'https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX';
        //   s.async = true;
        //   document.head.appendChild(s);
        //   window.dataLayer = window.dataLayer || [];
        //   function gtag(){dataLayer.push(arguments);}
        //   gtag('js', new Date());
        //   gtag('config', 'G-XXXXXXXXXX');
        console.info('[STC] Analytics loaded (consent accepted).');
    }

    /* ── Helpers ─────────────────────────────────────────── */
    function getConsent() { return localStorage.getItem(STORAGE_KEY); }
    function setConsent(value) { localStorage.setItem(STORAGE_KEY, value); }

    function hideBanner(banner) {
        banner.classList.remove('translate-y-0', 'opacity-100');
        banner.classList.add('translate-y-8', 'opacity-0');
        // Remove from tab order after animation completes
        setTimeout(function () { banner.style.display = 'none'; }, 600);
    }

    function showBanner(banner) {
        // Ensure it's visible before animating in
        banner.style.display = 'flex';
        // Double rAF to ensure display:flex is painted before transition fires
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                banner.classList.remove('translate-y-8', 'opacity-0');
                banner.classList.add('translate-y-0', 'opacity-100');
            });
        });
    }

    /* ── Main Init ─────────────────────────────────────────── */
    function init() {
        var banner = document.getElementById('cookie-banner');
        if (!banner) return; // banner not present on this page

        var acceptBtn = document.getElementById('cookie-accept');
        var declineBtn = document.getElementById('cookie-decline');

        var existing = getConsent();

        /* If the user already decided, honour it immediately */
        if (existing === 'accepted') {
            loadAnalytics();
            // Ensure banner is fully hidden — no flash
            banner.style.display = 'none';
            return;
        }
        if (existing === 'declined') {
            banner.style.display = 'none';
            return;
        }

        /* First visit — show banner after a short delay */
        setTimeout(function () {
            showBanner(banner);
        }, BANNER_SHOW_DELAY_MS);

        /* Accept handler */
        if (acceptBtn) {
            acceptBtn.addEventListener('click', function () {
                setConsent('accepted');
                hideBanner(banner);
                loadAnalytics();
            });
        }

        /* Decline handler */
        if (declineBtn) {
            declineBtn.addEventListener('click', function () {
                setConsent('declined');
                hideBanner(banner);
            });
        }
    }

    /* ── Public API ─────────────────────────────────────────── */
    window.cookieConsent = {
        /** Returns 'accepted', 'declined', or null (not yet decided) */
        getStatus: function () { return getConsent(); },
        /** Returns true only when the user has explicitly accepted */
        isAccepted: function () { return getConsent() === 'accepted'; },
        /** Programmatically reset (useful for "settings" pages) */
        reset: function () {
            localStorage.removeItem(STORAGE_KEY);
            var banner = document.getElementById('cookie-banner');
            if (banner) {
                banner.style.display = '';
                showBanner(banner);
            }
        }
    };

    /* ── Boot ─────────────────────────────────────────────── */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();