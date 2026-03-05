#!/usr/bin/env node
/**
 * sitemap-generator.js  (Phase 10 — Smart Sitemap Module)
 *
 * Exported function: generateSitemap(outputDir, siteUrl, changedUrls)
 *
 * Behaviour:
 *   • Scans generated-site/ for every .html file (same walk as generate.js Phase 9).
 *   • Loads a previously saved lastmod record from build-state-sitemap.json so that
 *     unchanged pages keep their historical lastmod date.
 *   • URLs whose relative path appears in `changedUrls` (a Set) get today's date.
 *   • Writes sitemap.xml to the project root and saves the updated lastmod record.
 *
 * Usage (from incremental-build.js):
 *   const { generateSitemap } = require('./sitemap-generator');
 *   generateSitemap(outputDir, siteUrl, changedUrlsSet);
 *
 * Usage (standalone — full rebuild mode):
 *   node scripts/sitemap-generator.js
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Priority heuristic — mirrors the logic shipped in generate.js Phase 9
 * but extracted here so both scripts share identical rules.
 */
function resolvePriority(relPath) {
    const parts = relPath.split('/');
    const entry = parts[parts.length - 1];

    // Homepage handled separately (priority 1.0)
    if (relPath === 'index.html') return '1.0';

    // generated-site/brands/<brand>/index.html — brand root
    if (parts.length === 4 && entry === 'index.html' && parts[1] === 'brands') return '0.9';

    // generated-site/brands/<brand>/.../index.html — category page
    if (parts.length > 4 && entry === 'index.html') return '0.8';

    // generated-site/brands/<brand>/.../products/<slug>.html — product page
    if (parts.includes('products') && entry !== 'index.html') return '0.7';

    return '0.6';
}

// ── Main Export ───────────────────────────────────────────────────────────────

/**
 * generateSitemap(outputDir, siteUrl, changedUrls)
 *
 * @param {string}  outputDir   Absolute path to generated-site/
 * @param {string}  siteUrl     Live domain, e.g. 'https://www.subodhtrading.com/'
 * @param {Set}     changedUrls Set of relative URL paths that were rebuilt this run
 *                              (relative to ROOT_DIR, forward-slashes).
 *                              Pass an empty Set (or null) to mark everything as updated.
 */
function generateSitemap(outputDir, siteUrl, changedUrls = null) {
    console.log('\n🗺️  Generating sitemap.xml (smart lastmod)…');

    const ROOT_DIR = path.resolve(outputDir, '..');
    const base = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
    const today = new Date().toISOString().split('T')[0];

    // ── 1. Load previous lastmod record ──────────────────────────────────────
    const lastmodStatePath = path.join(ROOT_DIR, 'scripts', 'build-state-sitemap.json');
    let lastmodRecord = {};
    if (fs.existsSync(lastmodStatePath)) {
        try {
            lastmodRecord = JSON.parse(fs.readFileSync(lastmodStatePath, 'utf8'));
        } catch (e) {
            console.warn('  ⚠️  Could not parse build-state-sitemap.json — starting fresh.');
            lastmodRecord = {};
        }
    }

    // ── 2. Collect all HTML files under generated-site/ ──────────────────────
    const urls = [];

    // 2a. Always include the homepage
    const homepageRel = 'index.html';
    const homepageChanged = !changedUrls || changedUrls.has(homepageRel);
    const homepageLastmod = homepageChanged ? today : (lastmodRecord[homepageRel] || today);
    urls.push({
        loc: `${base}${homepageRel}`,
        rel: homepageRel,
        lastmod: homepageLastmod,
        priority: '1.0',
        changefreq: 'weekly',
    });

    // 2b. Walk generated-site/
    function walkForSitemap(dir) {
        if (!fs.existsSync(dir)) return;
        fs.readdirSync(dir).forEach(entry => {
            const full = path.join(dir, entry);
            if (fs.statSync(full).isDirectory()) {
                walkForSitemap(full);
            } else if (entry.endsWith('.html')) {
                const rel = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
                const priority = resolvePriority(rel);

                // A URL is "changed" if:
                //  a) changedUrls is null (full rebuild — mark everything today)
                //  b) the relative path appears in the changedUrls Set
                const wasChanged = !changedUrls || changedUrls.has(rel);
                const lastmod = wasChanged ? today : (lastmodRecord[rel] || today);

                urls.push({
                    loc: `${base}${rel}`,
                    rel,
                    lastmod,
                    priority,
                    changefreq: 'weekly',
                });
            }
        });
    }

    walkForSitemap(outputDir);
    const pagesDir = path.join(ROOT_DIR, 'pages');
    if (fs.existsSync(pagesDir)) {
        walkForSitemap(pagesDir);
    }

    // ── 3. Build XML ──────────────────────────────────────────────────────────
    const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
        '        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9',
        '          http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">',
    ];

    urls.forEach(u => {
        lines.push('  <url>');
        lines.push(`    <loc>${u.loc}</loc>`);
        lines.push(`    <lastmod>${u.lastmod}</lastmod>`);
        lines.push(`    <changefreq>${u.changefreq}</changefreq>`);
        lines.push(`    <priority>${u.priority}</priority>`);
        lines.push('  </url>');
    });

    lines.push('</urlset>');

    const sitemapPath = path.join(ROOT_DIR, 'sitemap.xml');
    fs.writeFileSync(sitemapPath, lines.join('\n') + '\n', 'utf8');

    // ── 4. Persist the updated lastmod record ─────────────────────────────────
    const newRecord = {};
    urls.forEach(u => { newRecord[u.rel] = u.lastmod; });
    fs.writeFileSync(lastmodStatePath, JSON.stringify(newRecord, null, 2), 'utf8');

    console.log(`  ✓ sitemap.xml — ${urls.length} URLs`);
    console.log(`  ✓ Lastmod state saved → ${path.relative(ROOT_DIR, lastmodStatePath)}`);
    console.log(`  📍 ${sitemapPath}`);
}

// ── Standalone mode (node scripts/sitemap-generator.js) ──────────────────────
if (require.main === module) {
    const CONFIG = {
        outputDir: path.join(__dirname, '../generated-site'),
        siteUrl: 'https://www.subodhtrading.com/',
    };

    if (!fs.existsSync(CONFIG.outputDir)) {
        console.error(`❌ generated-site/ not found at: ${CONFIG.outputDir}`);
        console.error('   Run generate.js (or incremental-build.js) first.');
        process.exit(1);
    }

    // Standalone = treat every URL as updated (full rebuild equivalent)
    generateSitemap(CONFIG.outputDir, CONFIG.siteUrl, null);
    console.log('\n✅ Sitemap generation complete.');
}

module.exports = { generateSitemap };
