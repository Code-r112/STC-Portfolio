import { db } from './firebase-config.js';
import { collection, addDoc, Timestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// =============================================================================
// email_verification.js  (Phase 3 — inline validation, no alerts)
// =============================================================================

import { EMAILJS_CONFIG } from './config/env.js';

const EMAILJS_SERVICE_ID = EMAILJS_CONFIG.serviceId;
const EMAILJS_TEMPLATE_ID = EMAILJS_CONFIG.templateId;
const EMAILJS_PUBLIC_KEY = EMAILJS_CONFIG.publicKey;

// --- REGEX ---
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-()\u2013]{10,20}$/;

// --- STATE ---
let pendingAction = null;
let currentGeneratedOtp = null;
let currentLeadData = null;

// --- DOM ELEMENTS ---
const leadModal = document.getElementById('leadModal');
const leadForm = document.getElementById('leadForm');
const detailsStep = document.getElementById('detailsStep');
const otpStep = document.getElementById('otpStep');
const notification = document.getElementById('notification-box');
const leadAlert = document.getElementById('leadFormAlert');

// Initialize EmailJS
if (typeof emailjs !== 'undefined') {
    emailjs.init(EMAILJS_PUBLIC_KEY);
} else {
    console.error("EmailJS SDK not loaded.");
}

// =============================================================================
// INLINE VALIDATION HELPERS
// =============================================================================

function showFieldError(fieldId, message) {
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

function clearFieldError(fieldId) {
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

/** Show/hide .form-alert for network/service-level errors (replaces alert()) */
function setLeadAlert(type, message) {
    if (!leadAlert) return;
    leadAlert.className = 'form-alert';
    leadAlert.textContent = '';
    if (!type) return;
    leadAlert.textContent = message;
    leadAlert.classList.add(type);
    leadAlert.style.display = 'block';
}

// Per-field validators
const validators = {
    leadFullName: () => {
        const v = document.getElementById('leadFullName')?.value.trim();
        if (!v) { showFieldError('leadFullName'); return false; }
        clearFieldError('leadFullName'); return true;
    },
    leadOrg: () => {
        const v = document.getElementById('leadOrg')?.value.trim();
        if (!v) { showFieldError('leadOrg'); return false; }
        clearFieldError('leadOrg'); return true;
    },
    leadEmail: () => {
        const v = document.getElementById('leadEmail')?.value.trim();
        if (!v || !EMAIL_RE.test(v)) { showFieldError('leadEmail'); return false; }
        clearFieldError('leadEmail'); return true;
    },
    leadPhone: () => {
        const v = document.getElementById('leadPhone')?.value.trim();
        if (!v || !PHONE_RE.test(v)) { showFieldError('leadPhone', 'Enter a valid phone number (10–20 digits).'); return false; }
        clearFieldError('leadPhone'); return true;
    },
    leadCity: () => {
        const v = document.getElementById('leadCity')?.value.trim();
        if (!v) { showFieldError('leadCity'); return false; }
        clearFieldError('leadCity'); return true;
    },
    leadState: () => {
        const v = document.getElementById('leadState')?.value.trim();
        if (!v) { showFieldError('leadState'); return false; }
        clearFieldError('leadState'); return true;
    },
};

/** Validate the privacy consent checkbox on the lead form */
function validateLeadConsent() {
    const checkbox = document.getElementById('leadConsent');
    const group = document.getElementById('consent-group-lead');
    const errEl = document.getElementById('err-leadConsent');
    if (!checkbox) return true;  // not present on this page — skip

    if (!checkbox.checked) {
        if (group) group.classList.add('has-error');
        if (errEl) errEl.style.display = 'block';
        return false;
    }
    if (group) group.classList.remove('has-error');
    if (errEl) errEl.style.display = 'none';
    return true;
}

/** Attach blur + live-typing validation to all lead form fields */
function attachLeadValidation() {
    Object.entries(validators).forEach(([id, fn]) => {
        const el = document.getElementById(id);
        if (!el) return;
        let touched = false;
        el.addEventListener('blur', () => { touched = true; fn(); });
        el.addEventListener('input', () => { if (touched) fn(); });
    });

    // Auto-clear consent error when user ticks the box
    const consentBox = document.getElementById('leadConsent');
    if (consentBox) consentBox.addEventListener('change', validateLeadConsent);
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function loadLeadData() {
    const savedData = localStorage.getItem('stc_lead_cache');
    if (!savedData) return;
    try {
        const { data, timestamp } = JSON.parse(savedData);
        if (new Date().getTime() - timestamp < 2 * 60 * 60 * 1000) {
            const map = {
                leadFullName: data.fullName,
                leadOrg: data.organization,
                leadEmail: data.email,
                leadPhone: data.phone,
                leadCity: data.city,
                leadState: data.state,
            };
            Object.entries(map).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el && val) el.value = val;
            });
        }
    } catch (e) {
        console.warn("Error loading cached lead data", e);
    }
}

function saveLeadData(data) {
    localStorage.setItem('stc_lead_cache', JSON.stringify({ data, timestamp: new Date().getTime() }));
}

function resetModalSteps() {
    if (detailsStep && otpStep) {
        detailsStep.classList.remove('hidden');
        otpStep.classList.add('hidden');
        const otpInput = document.getElementById('otpInput');
        if (otpInput) otpInput.value = '';
        const otpError = document.getElementById('otpError');
        if (otpError) otpError.classList.add('hidden');

        // Reset Verify Button
        const verifyBtn = document.getElementById('verifyOtpBtn');
        if (verifyBtn) {
            verifyBtn.disabled = false;
            verifyBtn.innerText = "Verify & Download";
        }

        // Clear any network alert
        setLeadAlert(null);
    }
}

// =============================================================================
// EXPORTED LOGIC
// =============================================================================

/**
 * Trigger the Lead Capture Modal
 */
export function handleAction(type, title, url) {
    pendingAction = { type, title, url };
    resetModalSteps();
    loadLeadData();
    if (leadModal) {
        leadModal.classList.add('show');
        document.body.style.overflow = 'hidden';
    } else {
        console.error("Modal element 'leadModal' not found.");
    }
}

/**
 * Initialize Event Listeners for the Email Verification System
 */
export function initEmailVerification() {
    // Attach blur + live validation to all lead-form fields
    attachLeadValidation();

    // 1. Handle Form Submission (Get OTP)
    if (leadForm) {
        leadForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // --- CLIENT-SIDE VALIDATION --- all fields must pass
            const allValid = [...Object.values(validators).map(fn => fn()), validateLeadConsent()];
            if (allValid.includes(false)) {
                const firstError = leadForm.querySelector('.form-input.error, .consent-group.has-error');
                if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }

            const submitBtn = document.getElementById('leadSubmitBtn');
            submitBtn.disabled = true;
            const originalBtnText = submitBtn.innerText;
            submitBtn.innerText = "SENDING CODE…";
            setLeadAlert(null);

            const email = document.getElementById('leadEmail').value.toLowerCase().trim();
            const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
            currentGeneratedOtp = otpCode;

            currentLeadData = {
                fullName: document.getElementById('leadFullName').value.trim(),
                organization: document.getElementById('leadOrg').value.trim(),
                email: email,
                phone: document.getElementById('leadPhone').value.trim(),
                city: document.getElementById('leadCity').value.trim(),
                state: document.getElementById('leadState').value.trim(),
                resourceRequested: pendingAction ? pendingAction.title : 'General',
                timestamp: Timestamp.now(),
            };

            // --- EmailJS availability check (no alert — inline error instead) ---
            if (typeof emailjs === 'undefined') {
                setLeadAlert('error', 'Email service failed to load. Please check your internet connection and refresh the page.');
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
                return;
            }

            const templateParams = {
                to_email: currentLeadData.email,
                reply_to: currentLeadData.email,
                to_name: currentLeadData.fullName,
                otp_code: currentGeneratedOtp,
                resource_name: currentLeadData.resourceRequested,
                message: `Your verification code is: ${currentGeneratedOtp}`,
                content: `Your verification code is: ${currentGeneratedOtp}`,
            };

            try {
                await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams, EMAILJS_PUBLIC_KEY);
                detailsStep.classList.add('hidden');
                otpStep.classList.remove('hidden');
            } catch (err) {
                console.error("Email send failed:", err);
                const detail = err.text ? ` (${err.text})` : '';
                // Inline error — no alert()
                setLeadAlert('error', `Failed to send verification code${detail}. Please check your internet connection and try again.`);
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerText = originalBtnText;
            }
        });
    }

    // 2. Handle OTP Verification
    const verifyBtn = document.getElementById('verifyOtpBtn');
    if (verifyBtn) {
        verifyBtn.addEventListener('click', async () => {
            const otpInput = document.getElementById('otpInput');
            if (!otpInput) return;

            const userInput = otpInput.value.trim();
            const errorText = document.getElementById('otpError');

            if (userInput === currentGeneratedOtp) {
                verifyBtn.disabled = true;
                verifyBtn.innerText = "VERIFIED! UNLOCKING…";
                if (errorText) errorText.classList.add('hidden');

                try {
                    await addDoc(
                        collection(db, "customer_db", "website_resource_forms", "submissions", currentLeadData.email, "entries"),
                        currentLeadData
                    );
                    saveLeadData(currentLeadData);

                    setTimeout(() => {
                        if (leadModal) leadModal.classList.remove('show');
                        document.body.style.overflow = '';

                        if (notification) {
                            notification.classList.add('show');
                            setTimeout(() => notification.classList.remove('show'), 3500);
                        }

                        if (pendingAction && pendingAction.url) {
                            window.open(pendingAction.url, '_blank');
                            pendingAction = null;
                        }
                    }, 500);

                } catch (err) {
                    console.error("Firebase save failed", err);
                    // Verification succeeded — still open the resource. Log error silently.
                    // Show a gentle non-blocking notice instead of alert().
                    if (errorText) {
                        errorText.textContent = "Verified! Data save pending — resource will open now.";
                        errorText.classList.remove('hidden');
                        errorText.style.color = '#22c55e';
                    }

                    if (pendingAction && pendingAction.url) {
                        window.open(pendingAction.url, '_blank');
                        pendingAction = null;
                    }
                    if (leadModal) leadModal.classList.remove('show');
                    document.body.style.overflow = '';
                }
            } else {
                if (errorText) errorText.classList.remove('hidden');
            }
        });
    }

    // 3. Modal Controls
    const backBtn = document.getElementById('backToDetails');
    if (backBtn) {
        backBtn.addEventListener('click', resetModalSteps);
    }

    const closeBtn = document.getElementById('closeModal');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            if (leadModal) leadModal.classList.remove('show');
            document.body.style.overflow = '';
        });
    }
}

// Auto-initialize if running in browser context
if (typeof window !== 'undefined') {
    window.initEmailVerification = initEmailVerification;
}