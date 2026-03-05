#!/usr/bin/env node
/**
 * image-optimizer.js  (Phase 11 — Automated Image Optimization)
 *
 * TWO MODES:
 *
 * 1. BATCH MODE  (default / called by build pipeline):
 *    node scripts/image-optimizer.js
 *    → Scans all source image folders for JPG/JPEG/PNG/GIF files that do NOT
 *      yet have a corresponding .webp sibling.
 *    → Generates compressed WebP versions alongside the originals.
 *    → Skips images that already have an up-to-date .webp file (size check).
 *
 * 2. WATCH MODE:
 *    node scripts/image-optimizer.js --watch
 *    → Same as batch, then watches the image folders for new files.
 *    → When a non-WebP image is added (or modified), auto-converts to WebP.
 *
 * SOURCE FOLDERS WATCHED:
 *   • <project>/assets/stc-gallery/
 *   • <project>/assets/stc-showcase/
 *   • <project>/assets/stc-logos/
 *   • <project>/assets/stc-logos-carousal/
 *   ← Any sub-folder of assets/ is also supported via recursive scan.
 *   ← Product images (images/products/...) are also scanned if they exist.
 *
 * WebP QUALITY: 82  (good balance; lossless for PNG logos available via flag)
 *
 * USAGE:
 *   npm run images            → batch convert
 *   npm run images:watch      → batch + watch
 *   npm run images:force      → force re-convert even if .webp exists
 *
 * DEPS: sharp (npm install sharp)
 */

'use strict';

const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ── Config ────────────────────────────────────────────────────────────────────
const ROOT_DIR = path.resolve(__dirname, '..');
const WATCH_MODE = process.argv.includes('--watch');
const FORCE_MODE = process.argv.includes('--force');

const WEBP_QUALITY = 82;          // 0-100; higher = larger file but better quality
const LOGO_QUALITY = 90;          // slightly higher quality for logos
const SOURCE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif']);

// Folders to scan and watch
const IMAGE_DIRS = [
    path.join(ROOT_DIR, 'assets', 'stc-gallery'),
    path.join(ROOT_DIR, 'assets', 'stc-showcase'),
    path.join(ROOT_DIR, 'assets', 'stc-logos'),
    path.join(ROOT_DIR, 'assets', 'stc-logos-carousal'),
].filter(d => fs.existsSync(d));

// Also include generated-site product images if present
const productImagesDir = path.join(ROOT_DIR, 'images');
if (fs.existsSync(productImagesDir)) IMAGE_DIRS.push(productImagesDir);

// ── State (used to debounce watcher events) ──────────────────────────────────
const processingSet = new Set();  // paths currently being converted

// ── Helpers ───────────────────────────────────────────────────────────────────

function isLogo(filePath) {
    const rel = path.relative(ROOT_DIR, filePath).replace(/\\/g, '/');
    return rel.includes('logos');
}

/**
 * Compute the output .webp path for a given source image.
 * The .webp file is placed alongside the original.
 */
function webpPathFor(srcPath) {
    const dir = path.dirname(srcPath);
    const base = path.basename(srcPath, path.extname(srcPath));
    return path.join(dir, `${base}.webp`);
}

/**
 * Convert a single image to WebP.
 * Returns true if converted, false if skipped.
 */
async function convertToWebP(srcPath) {
    const ext = path.extname(srcPath).toLowerCase();
    if (!SOURCE_EXTS.has(ext)) return false;

    // Skip already-WebP files
    if (ext === '.webp') return false;

    const destPath = webpPathFor(srcPath);

    // Skip if destination already exists and we're not forcing
    if (!FORCE_MODE && fs.existsSync(destPath)) {
        // Also skip if destination is newer than source
        try {
            const srcStat = fs.statSync(srcPath);
            const destStat = fs.statSync(destPath);
            if (destStat.mtimeMs >= srcStat.mtimeMs) {
                return false; // already up-to-date
            }
        } catch { /* continue */ }
    }

    try {
        const quality = isLogo(srcPath) ? LOGO_QUALITY : WEBP_QUALITY;
        const instance = sharp(srcPath);

        // For PNGs that might have transparency — preserve alpha channel
        if (ext === '.png') {
            await instance
                .webp({ quality, lossless: false, alphaQuality: 95 })
                .toFile(destPath);
        } else {
            await instance
                .webp({ quality })
                .toFile(destPath);
        }

        const srcSize = fs.statSync(srcPath).size;
        const destSize = fs.statSync(destPath).size;
        const savings = Math.round((1 - destSize / srcSize) * 100);
        console.log(`  ✓ ${path.relative(ROOT_DIR, srcPath)} → .webp  (${savings > 0 ? '-' + savings + '%' : '+' + Math.abs(savings) + '%'})`);
        return true;
    } catch (err) {
        console.error(`  ✗ Failed: ${path.relative(ROOT_DIR, srcPath)} — ${err.message}`);
        return false;
    }
}

// ── Batch Scan ────────────────────────────────────────────────────────────────

/**
 * Recursively collect all image files in a directory.
 */
function collectImages(dir, results = []) {
    if (!fs.existsSync(dir)) return results;
    fs.readdirSync(dir).forEach(entry => {
        const full = path.join(dir, entry);
        if (fs.statSync(full).isDirectory()) {
            collectImages(full, results);
        } else if (SOURCE_EXTS.has(path.extname(entry).toLowerCase())) {
            results.push(full);
        }
    });
    return results;
}

async function runBatch() {
    console.log('🖼️  Scanning for images to convert…');
    let total = 0, converted = 0;

    for (const dir of IMAGE_DIRS) {
        const images = collectImages(dir);
        total += images.length;
        for (const img of images) {
            const didConvert = await convertToWebP(img);
            if (didConvert) converted++;
        }
    }

    if (converted === 0) {
        console.log(`  ✓ All ${total} image(s) already have WebP versions — nothing to do.`);
    } else {
        console.log(`\n  ✅ Converted ${converted} / ${total} image(s) to WebP.`);
    }
}

// ── Watcher ───────────────────────────────────────────────────────────────────

function startWatcher() {
    // Use chokidar if available (project already has it), else fall back to fs.watch
    let chokidar;
    try {
        chokidar = require('chokidar');
    } catch (e) {
        chokidar = null;
    }

    console.log('\n👁️  Watching image folders for changes…');
    IMAGE_DIRS.forEach(d => console.log(`   • ${path.relative(ROOT_DIR, d)}`));
    console.log('   (Press Ctrl+C to stop)\n');

    const handler = async (filePath) => {
        const ext = path.extname(filePath).toLowerCase();
        if (!SOURCE_EXTS.has(ext)) return;
        if (processingSet.has(filePath)) return;   // debounce

        processingSet.add(filePath);
        // Small delay to let the file finish writing
        await new Promise(r => setTimeout(r, 400));

        console.log(`\n📸 New/changed: ${path.relative(ROOT_DIR, filePath)}`);
        await convertToWebP(filePath);
        processingSet.delete(filePath);
    };

    if (chokidar) {
        const watcher = chokidar.watch(IMAGE_DIRS, {
            persistent: true,
            ignoreInitial: true,     // batch mode already ran
            awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
        });
        watcher.on('add', handler);
        watcher.on('change', handler);
    } else {
        // Fallback: native fs.watch (no recursive on all platforms, but works on Windows)
        IMAGE_DIRS.forEach(dir => {
            fs.watch(dir, { recursive: true }, (eventType, filename) => {
                if (!filename) return;
                const full = path.join(dir, filename);
                handler(full);
            });
        });
    }
}

// ── Exports (for use by incremental-build.js) ─────────────────────────────────

/**
 * processDir(dir)
 * Convert all unconverted images under a given directory tree.
 * Returns count of newly converted images.
 */
async function processDir(dir) {
    const images = collectImages(dir);
    let count = 0;
    for (const img of images) {
        const ok = await convertToWebP(img);
        if (ok) count++;
    }
    return count;
}

module.exports = { convertToWebP, processDir, webpPathFor };

// ── Entry point ───────────────────────────────────────────────────────────────
if (require.main === module) {
    (async () => {
        if (IMAGE_DIRS.length === 0) {
            console.warn('⚠️  No image directories found — nothing to process.');
            process.exit(0);
        }

        await runBatch();

        if (WATCH_MODE) {
            startWatcher();
        } else {
            console.log('\n✅ Image optimization complete.');
        }
    })().catch(err => {
        console.error('❌ Image optimizer error:', err);
        process.exit(1);
    });
}
