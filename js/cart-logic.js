/**
 * cart-logic.js  — Phase 12: Quote Cart  (ES Module)
 *
 * Self-contained: imports Firebase directly (same pattern as products.js).
 * No dependency on window._stcFirebase.
 *
 * Exposes on window:
 * window.CartAPI  — add / remove / clear / has / count / getAll
 * window.CartUI   — open / close / removeItem / submitBatch
 *
 * LocalStorage key: 'stc_quote_cart'
 * Format: [{ id, name, brand, category, imageUrl, pageUrl, variantInfo? }]
 */

import { db } from './firebase-config.js';
import {
    collection, addDoc, Timestamp
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

// ─── Storage helpers ───────────────────────────────────────────────────────────
const CART_KEY = 'stc_quote_cart';

function readCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); }
    catch { return []; }
}
function writeCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
}

// ─── Core Cart API ─────────────────────────────────────────────────────────────
const CartAPI = {
    getAll() { return readCart(); },
    count() { return readCart().length; },
    has(id) { return readCart().some(i => i.id === id); },

    add(item) {
        const cart = readCart();
        if (cart.some(i => i.id === item.id)) return false;
        cart.push({ ...item, addedAt: Date.now() });
        writeCart(cart);
        _notifyAll();
        return true;
    },

    remove(id) {
        writeCart(readCart().filter(i => i.id !== id));
        _notifyAll();
    },

    clear() {
        writeCart([]);
        _notifyAll();
    },

    _listeners: [],
    onChange(fn) { CartAPI._listeners.push(fn); },
};

function _notifyAll() {
    const count = CartAPI.count();
    CartAPI._listeners.forEach(fn => fn(count));
    _updateAllBadges(count);
    CartUI.refreshItems();
}

// ─── Badge sync (FAB + header icon) ───────────────────────────────────────────
function _updateAllBadges(count) {
    // FAB badge
    const fab = document.getElementById('stc-cart-fab');
    const badge = document.getElementById('stc-cart-badge');
    if (badge) {
        badge.textContent = count > 9 ? '9+' : count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    }
    if (fab) fab.classList.toggle('has-items', count > 0);

    // Header icon badge
    const hBadge = document.getElementById('header-cart-badge');
    if (hBadge) {
        hBadge.textContent = count > 9 ? '9+' : count;
        hBadge.style.display = count > 0 ? 'flex' : 'none';
    }

    // Subtitle in panel
    const sub = document.getElementById('stc-cart-count-label');
    if (sub) sub.textContent = `${count} item${count !== 1 ? 's' : ''} selected`;
}

// ─── Cart UI ───────────────────────────────────────────────────────────────────
const CartUI = {

    // Build and inject the FAB + drawer modal into <body> once
    init() {
        const modal = document.getElementById('stc-cart-modal');
        if (!modal) return;

        // Remove old duplicate injection logic since HTML is in the header now.
        if (document.getElementById('stc-cart-btn')) {
            document.getElementById('stc-cart-btn').addEventListener('click', CartUI.open);
        }

        // ── Wire events ────────────────────────────────────────────────────────
        const backdrop = modal.querySelector('.stc-cart-backdrop');
        if (backdrop) backdrop.addEventListener('click', CartUI.close);
        modal.querySelector('.stc-cart-close').addEventListener('click', CartUI.close);
        document.getElementById('stc-cart-submit-btn').addEventListener('click', CartUI.submitBatch);
        document.getElementById('stc-cart-done-btn').addEventListener('click', CartUI._resetAfterSuccess);

        // Also wire the header cart button if present
        const hBtn = document.getElementById('header-cart-btn');
        if (hBtn) hBtn.addEventListener('click', CartUI.open);

        // Sync initial state
        _updateAllBadges(CartAPI.count());
        CartUI.refreshItems();
    },

    open() {
        const modal = document.getElementById('stc-cart-modal');
        if (modal) {
            modal.classList.add('open');
            document.body.style.overflow = 'hidden';
            if (window.lenis) window.lenis.stop();
        }
    },

    close() {
        const modal = document.getElementById('stc-cart-modal');
        if (modal) {
            modal.classList.remove('open');
            document.body.style.overflow = '';
            if (window.lenis) window.lenis.start();
        }
    },

    // Rebuild the item list and toggle empty/form states
    refreshItems() {
        const items = CartAPI.getAll();
        const itemsEl = document.getElementById('stc-cart-items');
        const emptyEl = document.getElementById('stc-cart-empty');
        const formEl = document.getElementById('stc-cart-form-wrap');
        const successEl = document.getElementById('stc-cart-success');

        if (!itemsEl) return;   // modal not yet in DOM

        const isEmpty = items.length === 0;

        if (emptyEl) emptyEl.style.display = isEmpty ? 'flex' : 'none';
        if (formEl) formEl.style.display = isEmpty ? 'none' : 'block';
        if (successEl) successEl.style.display = 'none';

        // Task 16 Implementation: Dynamic WebP Picture Tags!
        itemsEl.innerHTML = items.map(item => {
            let imageHtml = `<i class="fas fa-flask"></i>`;
            if (item.imageUrl) {
                const safeUrl = _esc(item.imageUrl);
                // Smart regex: Replaces .jpg, .jpeg, or .png with .webp (case-insensitive)
                const webpUrl = safeUrl.replace(/\.(jpe?g|png)$/i, '.webp');

                imageHtml = `
                <picture>
                    <source srcset="${webpUrl}" type="image/webp">
                    <img src="${safeUrl}" alt="${_esc(item.name)}" loading="lazy">
                </picture>`;
            }

            return `
            <div class="stc-cart-item" data-id="${_esc(item.id)}">
                <div class="stc-cart-item-img">
                    ${imageHtml}
                </div>
                <div class="stc-cart-item-info">
                    <p class="stc-cart-item-name">${_esc(item.name)}</p>
                    <p class="stc-cart-item-meta">${_esc(item.brand)}${item.category ? ' · ' + _esc(item.category) : ''}</p>
                    ${item.variantInfo
                    ? `<span class="stc-cart-item-variant text-xs font-semibold text-blue-600 block mt-1">${_esc(item.variantInfo)}</span>`
                    : ''}
                </div>
                <button class="stc-cart-item-remove" data-remove="${_esc(item.id)}" aria-label="Remove ${_esc(item.name)}">
                    <i class="fas fa-times"></i>
                </button>
            </div>`;
        }).join('');

        // Wire per-item remove buttons
        itemsEl.querySelectorAll('[data-remove]').forEach(btn => {
            btn.addEventListener('click', () => CartUI.removeItem(btn.dataset.remove));
        });
    },

    removeItem(id) {
        CartAPI.remove(id);
        // If we're on a product page and the removed item matches the add-to-cart button, un-toggle it
        const addBtn = document.getElementById('add-to-cart-btn');
        if (addBtn && addBtn.dataset.productId === id) {
            _setAddBtn(addBtn, false);
        }
    },

    // ── Validation ───────────────────────────────────────────────────────────
    _validate() {
        const PHONE_RE = /^\+?[\d\s\-()\u2013]{10,20}$/;
        const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        let ok = true;

        function setErr(id, msg) {
            const el = document.getElementById(id);
            if (el) { el.textContent = msg; el.style.display = 'block'; }
            ok = false;
        }
        function clearErr(id) {
            const el = document.getElementById(id);
            if (el) { el.textContent = ''; el.style.display = 'none'; }
        }

        const name = document.getElementById('cart-name')?.value.trim() || '';
        const email = document.getElementById('cart-email')?.value.trim() || '';
        const mobile = document.getElementById('cart-mobile')?.value.trim() || '';
        const consent = document.getElementById('cart-consent')?.checked;

        name ? clearErr('err-cart-name') : setErr('err-cart-name', 'Please enter your name.');
        email && EMAIL_RE.test(email)
            ? clearErr('err-cart-email') : setErr('err-cart-email', 'Enter a valid email address.');
        mobile && PHONE_RE.test(mobile)
            ? clearErr('err-cart-mobile') : setErr('err-cart-mobile', 'Enter a valid phone number.');

        const consentWrap = document.getElementById('stc-cart-consent-wrap');
        if (!consent) {
            document.getElementById('err-cart-consent').style.display = 'block';
            if (consentWrap) consentWrap.classList.add('has-error');
            ok = false;
        } else {
            document.getElementById('err-cart-consent').style.display = 'none';
            if (consentWrap) consentWrap.classList.remove('has-error');
        }

        return ok;
    },

    // ── Firebase batch submit ────────────────────────────────────────────────
    async submitBatch() {
        if (!CartUI._validate()) return;

        const items = CartAPI.getAll();
        if (items.length === 0) return;

        const btn = document.getElementById('stc-cart-submit-btn');
        const alertEl = document.getElementById('stc-cart-alert');

        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>&nbsp; Sending…'; }
        if (alertEl) alertEl.style.display = 'none';

        const payload = {
            fullName: document.getElementById('cart-name').value.trim(),
            email: document.getElementById('cart-email').value.trim().toLowerCase(),
            phone: document.getElementById('cart-mobile').value.trim(),
            organization: document.getElementById('cart-company')?.value.trim() || '',
            city: '',
            state: '',
            sourceForm: 'product_quote',
            sourcePage: window.location.href,
            status: 'new',
            priority: 'medium',
            data: {
                message: document.getElementById('cart-message')?.value.trim() || '',
                product_count: items.length,
                products: items.map(i => ({
                    id: i.id,
                    name: i.name,
                    brand: i.brand,
                    category: i.category || '',
                    variant: i.variantInfo || '',
                    url: i.pageUrl || '',
                }))
            },
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now()
        };

        try {
            await addDoc(collection(db, 'leads'), payload);

            // Show success state
            const count = items.length;
            CartAPI.clear();
            document.getElementById('stc-success-count').textContent = count;
            document.getElementById('stc-cart-items').innerHTML = '';
            document.getElementById('stc-cart-form-wrap').style.display = 'none';
            document.getElementById('stc-cart-empty').style.display = 'none';
            document.getElementById('stc-cart-success').style.display = 'flex';

        } catch (err) {
            console.error('CartUI.submitBatch error:', err);
            if (alertEl) {
                alertEl.textContent = 'Unable to send your request. Please check your connection and try again.';
                alertEl.style.display = 'block';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-paper-plane"></i>&nbsp; Submit Inquiry';
            }
        }
    },

    _resetAfterSuccess() {
        CartUI.close();
        setTimeout(() => {
            // Clear form fields
            ['cart-name', 'cart-email', 'cart-mobile', 'cart-company', 'cart-message'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
            const consent = document.getElementById('cart-consent');
            if (consent) consent.checked = false;
            CartUI.refreshItems();
        }, 350);
    },
};

// ─── "Add to Quote Cart" button on product detail pages ──────────────────────
function _setAddBtn(btn, inCart) {
    if (!btn) return;
    if (inCart) {
        btn.textContent = '✓ Added to Quote';
        btn.classList.add('in-cart');
        btn.setAttribute('aria-pressed', 'true');
    } else {
        btn.textContent = 'Add to Quote Cart';
        btn.classList.remove('in-cart');
        btn.setAttribute('aria-pressed', 'false');
    }
}

function _initAddToCartBtn() {
    const btn = document.getElementById('add-to-cart-btn');
    if (!btn) return;

    const id = btn.dataset.productId || '';
    const name = btn.dataset.productName || '';
    const brand = btn.dataset.brand || '';
    const category = btn.dataset.category || '';
    const imageUrl = btn.dataset.imageUrl || '';
    const pageUrl = window.location.href;

    // Restore state from cart
    _setAddBtn(btn, CartAPI.has(id));

    btn.addEventListener('click', () => {
        if (CartAPI.has(id)) {
            CartAPI.remove(id);
            _setAddBtn(btn, false);
        } else {
            // Capture any selected variant from table rows
            const variantEl = document.getElementById('modal-selected-variant');
            const variant = variantEl ? variantEl.value.trim() : '';

            const added = CartAPI.add({ id, name, brand, category, imageUrl, pageUrl, variantInfo: variant });
            if (added) {
                _setAddBtn(btn, true);
                btn.classList.add('bounce');
                setTimeout(() => btn.classList.remove('bounce'), 600);
            }
        }
    });
}

// ─── Escape helper ────────────────────────────────────────────────────────────
function _esc(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────
function _boot() {
    CartUI.init();
    _initAddToCartBtn();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _boot);
} else {
    _boot();
}

// Expose globally for header onclick handlers and inline use
window.CartAPI = CartAPI;
window.CartUI = CartUI;