#!/usr/bin/env node
/**
 * build.js — Header/Footer Injector
 *
 * Walks generated-site/ and injects the shared header + footer components
 * into every HTML file that contains the <!-- COMPONENT: HEADER/FOOTER -->
 * marker pairs.
 *
 * This is the ONLY script that touches header.html / footer.html.
 * generate.js does NOT inject header or footer.
 *
 * Usage : node scripts/build.js   (or via watch.js after generate.js)
 * Layout: scripts/build.js lives inside  <project-root>/scripts/
 *         components/ lives at           <project-root>/components/
 *         generated-site/ lives at       <project-root>/generated-site/
 */

'use strict';

const fs = require('fs');
const path = require('path');

// __dirname = <project-root>/scripts/
const SCRIPTS_DIR = __dirname;
const ROOT_DIR = path.resolve(SCRIPTS_DIR, '..');
const COMPONENTS_DIR = path.join(ROOT_DIR, 'components');

// Directories to process
const GENERATED_DIR = path.join(ROOT_DIR, 'generated-site');
const PAGES_DIR = path.join(ROOT_DIR, 'pages');
const INDEX_FILE = path.join(ROOT_DIR, 'index.html');

// ==================== FILE DISCOVERY ====================

const filesToProcess = [];

function walkDir(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir);

    entries.forEach(file => {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            walkDir(fullPath);                      // recurse into every subdir
        } else if (file.endsWith('.html')) {
            filesToProcess.push(fullPath);          // store absolute paths
        }
    });
}

walkDir(GENERATED_DIR);
walkDir(PAGES_DIR);
if (fs.existsSync(INDEX_FILE)) {
    filesToProcess.push(INDEX_FILE);
}
console.log(`🔍 Found ${filesToProcess.length} HTML files to process`);

// ==================== LOAD COMPONENTS ====================

const headerComponentPath = path.join(COMPONENTS_DIR, 'header.html');
const footerComponentPath = path.join(COMPONENTS_DIR, 'footer.html');

if (!fs.existsSync(headerComponentPath) || !fs.existsSync(footerComponentPath)) {
    console.error('❌ Components missing! Expected:');
    console.error(`   ${headerComponentPath}`);
    console.error(`   ${footerComponentPath}`);
    process.exit(1);
}

const headerTemplate = fs.readFileSync(headerComponentPath, 'utf-8');
const footerTemplate = fs.readFileSync(footerComponentPath, 'utf-8');

// ==================== MARKER CONSTANTS ====================

const HEADER_MARKER_START = '<!-- COMPONENT: HEADER -->';
const HEADER_MARKER_END = '<!-- /COMPONENT: HEADER -->';
const FOOTER_MARKER_START = '<!-- COMPONENT: FOOTER -->';
const FOOTER_MARKER_END = '<!-- /COMPONENT: FOOTER -->';

// Pre-escape marker strings for safe use inside RegExp constructors
function escapeForRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HEADER_BLOCK_REGEX = new RegExp(
    `${escapeForRegex(HEADER_MARKER_START)}[\\s\\S]*?${escapeForRegex(HEADER_MARKER_END)}`
);
const FOOTER_BLOCK_REGEX = new RegExp(
    `${escapeForRegex(FOOTER_MARKER_START)}[\\s\\S]*?${escapeForRegex(FOOTER_MARKER_END)}`
);

// ==================== PREFIX CALCULATION ====================

/**
 * Returns the relative path prefix needed to reach the project root
 * from a given HTML file.
 *
 * File location is expressed as absolute path inside generated-site/.
 * We count how many directory levels separate the file from ROOT_DIR.
 *
 * Examples (project root = /project/):
 *   /project/generated-site/products.html          → depth 1 → '..'
 *   /project/generated-site/brands/sigma/index.html → depth 3 → '../../..'
 */
function calculatePrefix(absoluteFilePath) {
    const relFromRoot = path.relative(ROOT_DIR, absoluteFilePath);
    const depth = relFromRoot.split(path.sep).length - 1;   // subtract filename
    if (depth === 0) return '.';
    return Array(depth).fill('..').join('/');
}

// ==================== FILE PROCESSOR ====================

function updateFile(absoluteFilePath) {
    const relFromRoot = path.relative(ROOT_DIR, absoluteFilePath);
    let content = fs.readFileSync(absoluteFilePath, 'utf-8');

    // Skip files that carry no markers (e.g. any non-generated HTML accidentally in tree)
    if (!content.includes(HEADER_MARKER_START) || !content.includes(FOOTER_MARKER_START)) {
        console.warn(`⚠️  Skipping ${relFromRoot}: markers not found.`);
        return;
    }

    const prefix = calculatePrefix(absoluteFilePath);

    // Build resolved header block
    const headerContent = headerTemplate.replace(/\{\{ROOT\}\}/g, prefix);
    const headerBlock = `${HEADER_MARKER_START}\n${headerContent}\n${HEADER_MARKER_END}`;

    // Build resolved footer block
    const footerContent = footerTemplate.replace(/\{\{ROOT\}\}/g, prefix);
    const footerBlock = `${FOOTER_MARKER_START}\n${footerContent}\n${FOOTER_MARKER_END}`;

    // Replace the full marker block (handles both empty markers and previously-injected content)
    content = content.replace(HEADER_BLOCK_REGEX, headerBlock);
    content = content.replace(FOOTER_BLOCK_REGEX, footerBlock);

    fs.writeFileSync(absoluteFilePath, content, 'utf-8');
    console.log(`🔨 Injected: ${relFromRoot}`);
}

// ==================== RUN ====================

console.log('🚀 Starting header/footer injection...');
filesToProcess.forEach(updateFile);
console.log(`✅ Complete — ${filesToProcess.length} files processed.`);