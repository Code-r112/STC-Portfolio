import { db } from './firebase-config.js';
import { collection, addDoc, Timestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { Sanitizer } from '../scripts/utils/sanitizer.js';

// ============================================================
// PHASE 3: Inline validation helpers for quote modal
// ============================================================
const PHONE_RE = /^\+?[\d\s\-()\u2013]{10,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showQuoteError(fieldId, message) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById('err-' + fieldId);
    if (!field) return;
    field.classList.remove('success', 'input-success');
    field.classList.add('error', 'input-error');
    if (errEl) {
        if (message) errEl.textContent = message;
        errEl.style.display = 'block';
        errEl.classList.add('visible');
    }
}

function clearQuoteError(fieldId) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById('err-' + fieldId);
    if (!field) return;
    field.classList.remove('error', 'input-error');
    field.classList.add('success', 'input-success');
    if (errEl) {
        errEl.style.display = 'none';
        errEl.classList.remove('visible');
    }
}

function setQuoteAlert(type, message) {
    const alertEl = document.getElementById('quoteFormAlert');
    if (!alertEl) return;
    alertEl.className = 'form-alert';
    alertEl.textContent = '';
    if (!type) return;
    alertEl.textContent = message;
    alertEl.classList.add(type);
    alertEl.style.display = 'block';
}

/** Validate the quote form consent checkbox */
function validateQuoteConsent() {
    const checkbox = document.getElementById('quoteConsent');
    const group = document.getElementById('consent-group-quote');
    const errEl = document.getElementById('err-quoteConsent');
    if (!checkbox) return true;

    if (!checkbox.checked) {
        if (group) group.classList.add('has-error');
        if (errEl) errEl.style.display = 'block';
        return false;
    }
    if (group) group.classList.remove('has-error');
    if (errEl) errEl.style.display = 'none';
    return true;
}

/** Attach blur + live validation to quote form fields */
function attachQuoteValidation() {
    const quoteValidators = {
        'quote-name': () => {
            const v = document.getElementById('quote-name')?.value.trim();
            if (!v) { showQuoteError('quote-name'); return false; }
            clearQuoteError('quote-name'); return true;
        },
        'quote-mobile': () => {
            const v = document.getElementById('quote-mobile')?.value.trim();
            if (!v || !PHONE_RE.test(v)) { showQuoteError('quote-mobile', 'Enter a valid phone number (10\u201320 digits).'); return false; }
            clearQuoteError('quote-mobile'); return true;
        },
        'quote-email': () => {
            const v = document.getElementById('quote-email')?.value.trim();
            if (!v || !EMAIL_RE.test(v)) { showQuoteError('quote-email'); return false; }
            clearQuoteError('quote-email'); return true;
        },
    };
    window._quoteValidators = quoteValidators;

    Object.entries(quoteValidators).forEach(([id, fn]) => {
        const el = document.getElementById(id);
        if (!el) return;
        let touched = false;
        el.addEventListener('blur', () => { touched = true; fn(); });
        el.addEventListener('input', () => { if (touched) fn(); });
    });

    // Auto-clear consent error when user ticks the box
    const consentBox = document.getElementById('quoteConsent');
    if (consentBox) consentBox.addEventListener('change', validateQuoteConsent);
}

// Run attachment once DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachQuoteValidation);
} else {
    attachQuoteValidation();
}


// --- STATE ---
let currentCatalog = '';

// --- INTERACTIVE ELEMENTS ---

// 1. Auto-Detect and Initialize Tables
function initTableInteractions() {
    const tables = document.querySelectorAll('.prose table, .tab-content table');

    if (tables.length === 0) return;

    tables.forEach(table => {
        // Still add hover/pointer classes to rows for UX
        const rows = table.querySelectorAll('tbody tr');
        rows.forEach(row => {
            row.classList.add('cursor-pointer', 'transition-colors', 'duration-200', 'hover:bg-gray-50');
        });

        // OPTIMIZATION: Event Delegation
        table.addEventListener('click', (e) => {
            const row = e.target.closest('tbody tr');
            if (!row) return; // Ignore clicks that aren't on table body rows
            handleRowSelection(row);
        });
    });
}

function handleRowSelection(row) {
    document.querySelectorAll('.prose table tbody tr, .tab-content table tbody tr').forEach(r => {
        r.classList.remove('bg-blue-50', 'bg-blue-100/50');
    });

    row.classList.add('bg-blue-50');

    // Extract Data
    const cells = row.querySelectorAll('td');
    let variantInfo = '';

    // Build a string from the first 2-3 columns to identify the variant
    if (cells.length > 0) variantInfo += cells[0].innerText.trim();
    if (cells.length > 1) variantInfo += ' - ' + cells[1].innerText.trim();

    currentCatalog = variantInfo;

    // Auto-fill into the modal if it exists and is open
    const variantInput = document.getElementById('modal-selected-variant');
    const variantContainer = document.getElementById('modal-variant-container');
    if (variantInput && variantContainer) {
        variantInput.value = currentCatalog;
        variantContainer.classList.remove('hidden');
    }

    // Display selected variant in the quote card below the price
    const quoteCardDisplay = document.getElementById('quote-card-display');
    if (quoteCardDisplay) {
        let variantDisplay = document.getElementById('selected-variant-display');

        // Create the element if it doesn't exist yet
        if (!variantDisplay) {
            variantDisplay = document.createElement('div');
            variantDisplay.id = 'selected-variant-display';
            variantDisplay.className = 'mt-3 pt-3 border-t border-gray-200 transition-all duration-300';
            quoteCardDisplay.appendChild(variantDisplay);
        }

        // Update the content to show the selected configuration
        variantDisplay.innerHTML = `
            <span class="block text-[10px] font-black uppercase tracking-widest text-blue-500 mb-1">Selected Configuration</span>
            <div class="text-sm font-bold text-blue-900">${currentCatalog}</div>
        `;
    }
}

// 2. Initialize on Load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTableInteractions);
} else {
    initTableInteractions();
}

// 3. Quote Modal Controls
window.openQuoteModal = function (inquiryType = 'Quote Request') {
    const quoteModal = document.getElementById('quote-modal');
    if (!quoteModal) return;

    quoteModal.classList.remove('hidden');
    quoteModal.classList.add('flex'); // Add flex to center content

    // Auto-fill product variant if a table row was selected
    const variantInput = document.getElementById('modal-selected-variant');
    const variantContainer = document.getElementById('modal-variant-container');

    if (variantInput && currentCatalog) {
        variantInput.value = currentCatalog;
        variantInput.readOnly = true;
        if (variantContainer) variantContainer.classList.remove('hidden');
    }

    // Attempt to pre-fill the product name based on the page's main title
    const productTitleDisplay = document.getElementById('product-title-display');
    const modalProductName = document.getElementById('modal-product-name');
    if (productTitleDisplay && modalProductName && !modalProductName.value) {
        modalProductName.value = productTitleDisplay.innerText;
    }

    // Auto-populate the message field with product-specific text
    const messageField = document.getElementById('modal-description');
    const productName = productTitleDisplay ? productTitleDisplay.innerText : 'this product';

    if (messageField && !messageField.value) {
        let autoMessage = `I am interested in ${productName}. Please provide more details about pricing, availability, and technical specifications.`;

        // If a variant is selected, mention it in the message
        if (currentCatalog) {
            autoMessage = `I am interested in ${productName} (${currentCatalog}). Please provide more details about pricing, availability, and technical specifications.`;
        }

        messageField.value = autoMessage;
    }
};

window.closeQuoteModal = function () {
    const quoteModal = document.getElementById('quote-modal');
    if (!quoteModal) return;

    quoteModal.classList.add('hidden');
    quoteModal.classList.remove('flex');

    // Clear the message field so it can be auto-populated again on next open
    const messageField = document.getElementById('modal-description');
    if (messageField) {
        messageField.value = '';
    }
};

// --- SUCCESS POPUP CONTROLS ---
window.openSuccessPopup = function () {
    const popup = document.getElementById('success-popup');
    if (popup) {
        popup.classList.remove('hidden');
        popup.classList.add('flex');
    }
};

window.closeSuccessPopup = function () {
    const popup = document.getElementById('success-popup');
    if (popup) {
        popup.classList.add('hidden');
        popup.classList.remove('flex');
    }
};

// 4. Submit Logic
window.submitQuote = async function (e) {
    if (e) e.preventDefault();

    // --- CLIENT-SIDE VALIDATION (inline, no alert) ---
    const validators = window._quoteValidators || {};
    const results = [...Object.values(validators).map(fn => fn()), validateQuoteConsent()];
    if (results.includes(false)) {
        const firstError = document.querySelector('#quote-form .form-input.error, #quote-form .consent-group.has-error');
        if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    const nameVal = document.getElementById('quote-name').value.trim();
    const emailVal = document.getElementById('quote-email').value.trim();
    const mobileVal = document.getElementById('quote-mobile').value.trim();
    const detailsVal = document.getElementById('modal-description')?.value.trim() || '';  // Optional — blank is fine
    const productNameVal = document.getElementById('modal-product-name')?.value.trim() || '';

    const variantInput = document.getElementById('modal-selected-variant');
    const variantVal = variantInput ? variantInput.value.trim() : currentCatalog.trim();

    // --- LOADING STATE ---
    const submitBtn = document.getElementById('submit-quote-btn');
    let originalText = 'Send Request';
    setQuoteAlert(null);                          // clear previous alerts
    if (submitBtn) {
        originalText = submitBtn.innerText;
        submitBtn.disabled = true;
        submitBtn.innerText = 'Sending…';
        submitBtn.classList.add('opacity-75', 'cursor-not-allowed');
    }

    const formData = {
        name: nameVal,
        email: emailVal,
        mobile: mobileVal,
        details: detailsVal,           // empty string is safe
        product_name: productNameVal,
        product_variant: variantVal,
        timestamp: Timestamp.now(),
    };

    // --- SUBMIT TO FIREBASE ---
    try {
        await addDoc(collection(db, 'customer_db', 'website_quote_requests', 'submissions'), formData);

        // Reset form state
        document.getElementById('quote-form').reset();
        // Clear success/error classes after reset
        ['quote-name', 'quote-mobile', 'quote-email'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('success', 'input-success', 'error', 'input-error');
        });
        if (variantInput) variantInput.value = '';
        currentCatalog = '';

        const variantDisplay = document.getElementById('selected-variant-display');
        if (variantDisplay) variantDisplay.remove();

        window.closeQuoteModal();
        window.openSuccessPopup();

    } catch (error) {
        console.error('Error submitting quote:', error);
        // Inline error — no alert()
        setQuoteAlert('error', 'Unable to send your request right now. Please check your internet connection and try again.');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = originalText;
            submitBtn.classList.remove('opacity-75', 'cursor-not-allowed');
        }
    }
};