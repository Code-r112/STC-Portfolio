// ============================================================
//  ui-interactions.js
//  Single source of truth for all interactive UI behaviour.
//  Requires: GSAP (gsap), Lenis (loaded before this file).
//  NOTE: Cookie consent is handled entirely by cookies.js
// ============================================================

// 1. Lenis Smooth Scroll Setup
const lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    direction: 'vertical',
    gestureDirection: 'vertical',
    smooth: true,
    mouseMultiplier: 1,
    smoothTouch: false,
    touchMultiplier: 2,
});

window.lenis = lenis;

function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
}
requestAnimationFrame(raf);

// 2. Custom Cursor (Dot Only) - Show on desktop, hide on touch devices
const cursorDot = document.querySelector('.cursor-dot');
// Outline removed as per user request
const cursorOutline = document.querySelector('.cursor-outline');
if (cursorOutline) cursorOutline.style.display = 'none';

if (cursorDot) {
    // Check if device has touch capability (mobile/tablet)
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

    if (!isTouchDevice) {
        // Show cursor on desktop (non-touch devices)
        cursorDot.style.display = 'block';

        // Basic Movement
        window.addEventListener('mousemove', (e) => {
            const posX = e.clientX;
            const posY = e.clientY;

            // Dot follows instantly
            cursorDot.style.left = `${posX}px`;
            cursorDot.style.top = `${posY}px`;
        });

        // Hover state (simple scale for dot)
        document.querySelectorAll('a, button, .clickable').forEach(el => {
            el.addEventListener('mouseenter', () => {
                cursorDot.style.transform = 'translate(-50%, -50%) scale(1.5)';
                cursorDot.style.mixBlendMode = 'normal';
                cursorDot.style.backgroundColor = 'rgba(59, 130, 246, 0.5)'; // Transparent Blue
            });
            el.addEventListener('mouseleave', () => {
                cursorDot.style.transform = 'translate(-50%, -50%) scale(1)';
                cursorDot.style.mixBlendMode = 'difference';
                cursorDot.style.backgroundColor = 'white';
            });
        });
    } else {
        // Hide cursor on touch devices
        cursorDot.style.display = 'none';
    }
}

// 3. Scroll Reveal Observer
const revealElements = document.querySelectorAll('[data-reveal]');
const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('active');
            revealObserver.unobserve(entry.target); // reveal only once
        }
    });
}, { threshold: 0.15, rootMargin: '0px 0px -50px 0px' });

revealElements.forEach(el => revealObserver.observe(el));

// 4. Sidebar Theme Observer (Hero Only Dock) & Social Sidebar Scroll Transition
const sidebar = document.getElementById('main-sidebar');
const socialSidebar = document.querySelector('.social-sidebar');
const footer = document.querySelector('footer');
const heroEl = document.getElementById('hero-section');

// 4a. Dock visibility — IntersectionObserver (hero only)
if (sidebar && heroEl) {
    const dockObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.target.id === 'hero-section') {
                if (entry.isIntersecting) {
                    sidebar.classList.remove('hidden-dock');
                    sidebar.classList.add('hero-dock');
                } else {
                    sidebar.classList.add('hidden-dock');
                    sidebar.classList.remove('hero-dock');
                }
            }
        });
    }, { threshold: 0 });

    dockObserver.observe(heroEl);
}

// 4b. Social sidebar — scroll-driven so it transitions as soon as the
//     viewport moves past the hero's bottom edge (content below appears).
if (socialSidebar && heroEl) {
    function updateSocialSidebar() {
        const heroBottom = heroEl.offsetTop + heroEl.offsetHeight;
        const scrolledPastHero = window.scrollY > heroBottom - window.innerHeight;

        let isFooterInView = false;
        if (footer) {
            const footerRect = footer.getBoundingClientRect();
            // Switch to dark theme when footer reaches the middle of the screen where the dock is
            isFooterInView = footerRect.top < (window.innerHeight / 2 + 100);
        }

        if (isFooterInView) {
            // Footer is dark, use dark theme
            socialSidebar.classList.add('is-dark', 'opacity-100');
            socialSidebar.classList.remove('is-light', 'opacity-0');
        } else if (scrolledPastHero) {
            // Content is light, use light theme
            socialSidebar.classList.add('is-light', 'opacity-100');
            socialSidebar.classList.remove('is-dark', 'opacity-0');
        } else {
            // Hidden in hero section
            socialSidebar.classList.add('is-dark', 'opacity-0');
            socialSidebar.classList.remove('is-light', 'opacity-100');
        }
    }

    lenis.on('scroll', updateSocialSidebar);
    updateSocialSidebar(); // set correct state on load
}

// 5. FAQ Interactive Logic
document.querySelectorAll('.faq-question').forEach(button => {
    button.addEventListener('click', () => {
        const item = button.parentElement;
        const isActive = item.classList.contains('active');
        document.querySelectorAll('.faq-item').forEach(otherItem => otherItem.classList.remove('active'));
        if (!isActive) item.classList.add('active');
    });
});

// 6. Lenis-compatible Smooth Scroll for Anchor Links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;

        if (
            targetId.startsWith('#') ||
            (targetId.includes('#') && window.location.pathname.endsWith(targetId.split('#')[0]))
        ) {
            const fragment = targetId.includes('#') ? targetId.split('#')[1] : targetId.substring(1);
            const targetElement = document.getElementById(fragment);

            if (targetElement) {
                e.preventDefault();
                lenis.scrollTo(targetElement, { offset: -64 }); // account for fixed header
            }
        }
    });
});

// 7. Mobile Menu Toggle
const mobileMenuBtn = document.getElementById('mobile-menu-btn');
const mobileMenu = document.getElementById('mobile-menu');

if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
        const isActive = mobileMenu.classList.toggle('active');
        mobileMenuBtn.classList.toggle('active', isActive);

        // Animate hamburger → X
        const spans = mobileMenuBtn.querySelectorAll('span');
        if (spans.length >= 2) {
            if (isActive) {
                spans[0].style.transform = 'translateY(4px) rotate(45deg)';
                spans[1].style.transform = 'translateY(-4px) rotate(-45deg)';
            } else {
                spans[0].style.transform = '';
                spans[1].style.transform = '';
            }
        }
    });
}

// 8. Mobile Submenu Toggle
function toggleMobileSubmenu(id) {
    const submenu = document.getElementById(id);
    if (!submenu) return;

    // Close other open submenus
    document.querySelectorAll('.mobile-submenu.active').forEach(other => {
        if (other.id !== id) {
            other.classList.remove('active');
            const siblingBtn = other.previousElementSibling;
            if (siblingBtn) {
                const icon = siblingBtn.querySelector('i');
                if (icon) icon.style.transform = '';
            }
        }
    });

    // Toggle current submenu
    submenu.classList.toggle('active');

    // Rotate chevron
    const parentBtn = submenu.previousElementSibling;
    if (parentBtn) {
        const icon = parentBtn.querySelector('i');
        if (icon) {
            icon.style.transform = submenu.classList.contains('active') ? 'rotate(180deg)' : '';
        }
    }
}
// Expose globally — used by onclick="" in header.html
window.toggleMobileSubmenu = toggleMobileSubmenu;

// 9. Product Detail — Tab Switching
//    Handles .tab-btn / .tab-content on product detail pages.
//    Safe to load on all pages — no-op if elements are absent.
(function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    if (tabBtns.length === 0) return; // not a product detail page

    function activateTab(tabId) {
        // Deactivate all
        tabBtns.forEach(btn => btn.classList.remove('active'));
        tabContents.forEach(pane => pane.classList.remove('active'));

        // Activate target
        const targetBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
        const targetPane = document.getElementById(tabId);

        if (targetBtn) targetBtn.classList.add('active');
        if (targetPane) targetPane.classList.add('active');
    }

    // Click handler
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            activateTab(tabId);
            // Update URL hash without triggering a scroll jump
            history.replaceState(null, '', `#${tabId}`);
        });
    });

    // On page load: honour URL hash if it matches a tab
    const hash = window.location.hash.substring(1);
    if (hash && document.querySelector(`.tab-btn[data-tab="${hash}"]`)) {
        activateTab(hash);
    }
})();

// 10. Generic Image Lazy Loading with Shimmer Effect
// ... existing code ...
function initImageLazyLoad() {
    const lazyImages = document.querySelectorAll('img.lazy-image');

    const loadImage = (img) => {
        const handleLoad = () => {
            img.classList.remove('opacity-0');
            const shimmerParent = img.closest('.shimmer');
            if (shimmerParent) {
                shimmerParent.classList.remove('shimmer');
                shimmerParent.style.background = 'transparent';
            }
        };

        // Handle WebP <source> tags robustly
        const picture = img.closest('picture');
        if (picture) {
            const sources = picture.querySelectorAll('source');
            sources.forEach(source => {
                if (source.dataset.srcset) {
                    source.srcset = source.dataset.srcset;
                }
            });
        }

        // Set main image source
        if (img.dataset.src) {
            img.src = img.dataset.src;
        }

        // Check if image is already loaded, otherwise attach event listener with fallback
        if (img.complete && img.naturalHeight > 1) {
            handleLoad();
        } else {
            img.onload = handleLoad;
            // Force show the image after 1 second if onload fails (browser Edge Cases)
            setTimeout(handleLoad, 1000);
        }
    };

    if ('IntersectionObserver' in window) {
        const imageObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    loadImage(entry.target);
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: '200px 0px', threshold: 0.01 });

        lazyImages.forEach(img => imageObserver.observe(img));
    } else {
        // Fallback for very old browsers
        lazyImages.forEach(loadImage);
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initImageLazyLoad);
} else {
    initImageLazyLoad();
}