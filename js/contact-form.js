import { db } from './firebase-config.js';
import { collection, addDoc, Timestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// ============================================================
//  contact-form.js  (Phase 3 — inline validation, no alerts)
// ============================================================

// --- REGEX RULES ---
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-()\u2013]{10,20}$/;   // 10-20 digits, allows spaces/dashes/+

// --- DOM REFS ---
const form = document.getElementById('contactForm');
const submitBtn = document.getElementById('submitBtn');
const btnText = document.getElementById('btnText');
const btnIcon = document.getElementById('btnIcon');
const formAlert = document.getElementById('contactFormAlert');
const notification = document.getElementById('notification-box');

if (!form) {
    // Not on a page with this form — exit silently.
    // No errors thrown so other pages aren't affected.
}

// ============================================================
// VALIDATION UTILITIES
// ============================================================

/**
 * Show an inline error below a field.
 * @param {string} fieldId   - The input's id
 * @param {string} [message] - Override message (else uses the pre-set span text)
 */
function showError(fieldId, message) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById('err-' + fieldId);
    if (!field) return;

    field.classList.remove('success', 'input-success');
    field.classList.add('error', 'input-error');

    if (errEl) {
        if (message) errEl.textContent = message;
        errEl.classList.add('visible');
        errEl.style.display = 'block';
    }
}

/**
 * Clear error state from a field.
 */
function clearError(fieldId) {
    const field = document.getElementById(fieldId);
    const errEl = document.getElementById('err-' + fieldId);
    if (!field) return;

    field.classList.remove('error', 'input-error');
    field.classList.add('success', 'input-success');

    if (errEl) {
        errEl.classList.remove('visible');
        errEl.style.display = 'none';
    }
}

/**
 * Show/hide a .form-alert element (for network/server errors).
 * @param {'error'|'success'|null} type - null hides the alert
 */
function setFormAlert(type, message) {
    if (!formAlert) return;
    formAlert.className = 'form-alert';           // Reset classes
    formAlert.textContent = '';

    if (!type) return;                             // hide

    formAlert.textContent = message;
    formAlert.classList.add(type);                 // .error or .success
    formAlert.style.display = 'block';
}

// ============================================================
// FIELD-LEVEL VALIDATORS
// ============================================================

function validateName() {
    const val = document.getElementById('userName')?.value.trim();
    if (!val) { showError('userName'); return false; }
    clearError('userName');
    return true;
}

function validateCompany() {
    const val = document.getElementById('userCompany')?.value.trim();
    if (!val) { showError('userCompany'); return false; }
    clearError('userCompany');
    return true;
}

function validateEmail() {
    const val = document.getElementById('userEmail')?.value.trim();
    if (!val || !EMAIL_RE.test(val)) { showError('userEmail'); return false; }
    clearError('userEmail');
    return true;
}

function validatePhone() {
    const val = document.getElementById('userPhone')?.value.trim();
    if (!val || !PHONE_RE.test(val)) {
        showError('userPhone', 'Enter a valid phone number (10–20 digits).');
        return false;
    }
    clearError('userPhone');
    return true;
}

// Message is now required — validates non-empty.
function validateMessage() {
    const val = document.getElementById('userMessage')?.value.trim();
    if (!val) { showError('userMessage', 'Please enter your message.'); return false; }
    clearError('userMessage');
    return true;
}

// --- CONSENT CHECKBOX ---
function validateConsent() {
    const checkbox = document.getElementById('contactConsent');
    const group = document.getElementById('consent-group-contact');
    const errEl = document.getElementById('err-contactConsent');
    if (!checkbox) return true;   // not on this page

    if (!checkbox.checked) {
        if (group) group.classList.add('has-error');
        if (errEl) errEl.style.display = 'block';
        return false;
    }
    if (group) group.classList.remove('has-error');
    if (errEl) errEl.style.display = 'none';
    return true;
}

// ============================================================
// ATTACH ON-BLUR + LIVE VALIDATION LISTENERS
// ============================================================

function attachValidation(fieldId, validatorFn) {
    const el = document.getElementById(fieldId);
    if (!el) return;

    // Validate on blur (when user leaves the field)
    el.addEventListener('blur', validatorFn);

    // Validate live while typing — only after first blur to avoid premature errors
    let touched = false;
    el.addEventListener('blur', () => { touched = true; });
    el.addEventListener('input', () => { if (touched) validatorFn(); });
}

if (form) {
    attachValidation('userName', validateName);
    attachValidation('userCompany', validateCompany);
    attachValidation('userEmail', validateEmail);
    attachValidation('userPhone', validatePhone);
    attachValidation('userMessage', validateMessage);

    // Clear consent error as soon as the user ticks the box
    const consentBox = document.getElementById('contactConsent');
    if (consentBox) {
        consentBox.addEventListener('change', validateConsent);
    }
}

// ============================================================
// FORM SUBMIT HANDLER
// ============================================================

if (form) {
    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        // --- 1. CLIENT-SIDE VALIDATION (all fields) ---
        const results = [
            validateName(),
            validateCompany(),
            validateEmail(),
            validatePhone(),
            validateMessage(),
            validateConsent(),   // Phase 5: mandatory legal consent
        ];

        if (results.includes(false)) {
            // Scroll to first errored field or the consent checkbox
            const firstError = form.querySelector('.form-input.error, .consent-group.has-error');
            if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        // --- 2. COLLECT VALUES ---
        const nameVal = document.getElementById('userName').value.trim();
        const companyVal = document.getElementById('userCompany').value.trim();
        const emailVal = document.getElementById('userEmail').value.toLowerCase().trim();
        const phoneVal = document.getElementById('userPhone').value.trim();
        const messageVal = document.getElementById('userMessage')?.value.trim() || '';

        // --- 3. LOADING STATE ---
        submitBtn.disabled = true;
        if (btnText) btnText.textContent = 'Sending…';
        if (btnIcon) btnIcon.className = 'fas fa-spinner fa-spin';
        setFormAlert(null);                        // clear previous alerts

        // Replace dots in email for safer Firestore paths
        const safeEmailPath = emailVal.replace(/\./g, '_');

        const formData = {
            name: nameVal,
            company: companyVal,
            email: emailVal,
            phone: phoneVal,
            message: messageVal,                 // empty string if not filled — that's fine
            timestamp: Timestamp.now(),
        };

        // --- 4. SUBMIT TO FIREBASE ---
        try {
            await addDoc(
                collection(db, 'customer_db', 'website_contact_forms', 'submissions', safeEmailPath, 'entries'),
                formData
            );

            // SUCCESS — animated green button
            submitBtn.classList.remove('bg-black', 'hover:bg-gray-800');
            submitBtn.classList.add('bg-green-500', 'hover:bg-green-600', 'scale-105');
            if (btnText) btnText.textContent = 'Submitted!';
            if (btnIcon) btnIcon.className = 'fas fa-check';

            if (notification) {
                notification.innerHTML = `<i class="fas fa-check-circle text-green-400"></i> <span class="text-sm font-medium">Message sent successfully!</span>`;
                notification.classList.add('show');
            }

            form.reset();

            // Clear all inline success states after reset
            ['userName', 'userCompany', 'userEmail', 'userPhone'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.remove('success', 'input-success');
            });

        } catch (error) {
            console.error('Contact form submission error:', error);

            // Show inline non-blocking error — no alert()
            setFormAlert('error', 'Unable to send your message right now. Please check your internet connection and try again.');

            if (btnText) btnText.textContent = 'Send Message';
            if (btnIcon) btnIcon.className = 'fas fa-arrow-right';

        } finally {
            // Reset button to default after 3 seconds
            setTimeout(() => {
                submitBtn.disabled = false;
                submitBtn.classList.remove('bg-green-500', 'hover:bg-green-600', 'scale-105');
                submitBtn.classList.add('bg-black', 'hover:bg-gray-800');
                if (btnText) btnText.textContent = 'Send Message';
                if (btnIcon) btnIcon.className = 'fas fa-arrow-right';
            }, 3000);

            if (notification) {
                setTimeout(() => notification.classList.remove('show'), 4000);
            }
        }
    });
}