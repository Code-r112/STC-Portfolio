/**
 * Security Utility: Sanitizer
 * Prevents XSS attacks by escaping HTML and validating URLs.
 */
export const Sanitizer = {
    /**
     * Escapes HTML special characters to prevent tag injection.
     * @param {string} str - The string to escape.
     * @returns {string} Escaped string safe for HTML attributes or text content.
     */
    escapeHTML: (str) => {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    /**
     * Validates and sanitizes a URL.
     * Allows only http, https, mailto, and tel protocols.
     * @param {string} url - The URL to sanitize.
     * @returns {string} The original URL if safe, or '#' if unsafe.
     */
    sanitizeUrl: (url) => {
        try {
            const parsed = new URL(url);
            const allowedProtocols = ['http:', 'https:', 'mailto:', 'tel:'];
            return allowedProtocols.includes(parsed.protocol) ? url : '#';
        } catch (e) {
            // Invalid URL format
            return '#';
        }
    }
};