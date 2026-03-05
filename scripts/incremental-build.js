#!/usr/bin/env node
/**
 * incremental-build.js  (Phase 11 — Clean Placeholder Erasure)
 */

'use strict';

const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const utils = require('./utils/build-utils');

const { generateSitemap } = require('./sitemap-generator');
const seoOptimizer = require('./seo-optimizer');
const imageOptimizer = require('./image-optimizer');
const { generateSearchIndex } = require('./search-index-generator');

const FORCE_REBUILD = process.argv.includes('--force');

const CONFIG = {
    excelFile: path.join(__dirname, 'products-template.xlsx'),
    outputDir: path.join(__dirname, '../generated-site'),
    siteUrl: 'https://www.subodhtrading.com/',
    stateFile: path.join(__dirname, 'build-state.json'),
    productsTemplate: path.join(__dirname, '../templates/products.html'),
    listingTemplate: path.join(__dirname, '../templates/listing-page-template.html'),
    productDetailTemplate: path.join(__dirname, '../templates/product-detail-template.html'),
    componentsDir: path.join(__dirname, '../components'),
};

function hashRow(row) {
    const stable = JSON.stringify(Object.fromEntries(Object.keys(row).sort().map(k => [k, row[k]])));
    return crypto.createHash('sha256').update(stable).digest('hex');
}

function loadState() {
    if (FORCE_REBUILD) return { hashes: {} };
    if (!fs.existsSync(CONFIG.stateFile)) return { hashes: {} };
    try { return JSON.parse(fs.readFileSync(CONFIG.stateFile, 'utf8')); }
    catch (e) { return { hashes: {} }; }
}

function saveState(state) {
    fs.writeFileSync(CONFIG.stateFile, JSON.stringify(state, null, 2), 'utf8');
}

function generateProductsHtml(tree, changedUrls) {
    console.log('📄 Generating products.html…');
    let template = fs.readFileSync(CONFIG.productsTemplate, 'utf8');
    const relativePath = '../';
    const brandCards = Object.values(tree).map(b => utils.generateBrandCard(b, relativePath)).join('\n');
    const filterChips = utils.generateBrandFilterChips(tree);

    const ogUrl = CONFIG.siteUrl + 'generated-site/products.html';
    const ogImage = CONFIG.siteUrl + 'assets/stc-logos/favicon.png';

    template = template
        .replace('{{BRAND_CARDS}}', brandCards)
        .replace('{{BRAND_CATEGORY_FILTERS}}', filterChips)
        .replace(/\{\{ROOT\}\}/g, relativePath.slice(0, -1))
        .replace(/\{\{OG_URL\}\}/g, ogUrl)
        .replace(/\{\{OG_IMAGE\}\}/g, ogImage);

    const outputPath = path.join(CONFIG.outputDir, 'products.html');
    const relUrl = path.relative(path.resolve(CONFIG.outputDir, '..'), outputPath).replace(/\\/g, '/');

    // Smart HTML Diff: Only flag as changed if the HTML actually differs
    const existing = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : '';
    if (existing !== template || FORCE_REBUILD) {
        fs.writeFileSync(outputPath, template, 'utf8');
        changedUrls.add(relUrl);
    }

    console.log('  ✓ products.html');
    return relUrl;
}

function generateListingPage(brand, category, parentPath, depth, changedUrls) {
    let template = fs.readFileSync(CONFIG.listingTemplate, 'utf8');
    const isRootBrand = !category;
    const relativePath = isRootBrand ? utils.calculateRelativePath(depth + 3) : utils.calculateRelativePath(depth + 4);

    let pageHeading = '', pageSubheading = '', backUrl = '', breadcrumb = '', categoryCards = '', productCards = '';
    let hasSubcategories = false, hasProducts = false, relPathToRoot = '';

    if (isRootBrand) {
        relPathToRoot = `generated-site/brands/${brand.slug}/index.html`;
        pageHeading = brand.name;
        pageSubheading = 'Browse our product catalog';
        backUrl = `${relativePath}generated-site/products.html`;
        hasSubcategories = Object.keys(brand.categories).length > 0;
        hasProducts = brand.products.length > 0;
        breadcrumb = `<a href="${relativePath}index.html" class="hover:text-black transition-colors">Home</a><span class="text-gray-300">/</span><a href="${relativePath}generated-site/products.html" class="hover:text-black transition-colors">Products</a><span class="text-gray-300">/</span><span class="text-black">${brand.name}</span>`;
        if (hasSubcategories) categoryCards = Object.values(brand.categories).map(c => utils.generateCategoryCard(c, relativePath)).join('\n');
        if (hasProducts) productCards = brand.products.map(p => utils.generateProductCard(p, relativePath)).join('\n');
        const productFilterChips = hasProducts ? utils.generateProductFilterChips(brand.products) : '';

        template = template
            .replace(/\{\{PAGE_TITLE\}\}/g, brand.seoTitle || `${brand.name} Products`)
            .replace(/\{\{PAGE_DESCRIPTION\}\}/g, brand.seoDesc || `Browse ${brand.name} products`)
            .replace(/\{\{RELATIVE_PATH\}\}/g, relativePath)
            .replace(/\{\{BREADCRUMB\}\}/g, breadcrumb)
            .replace(/\{\{BACK_BUTTON_URL\}\}/g, backUrl)
            .replace(/\{\{PAGE_HEADING\}\}/g, pageHeading)
            .replace(/\{\{PAGE_SUBHEADING\}\}/g, pageSubheading)
            .replace(/\{\{CATEGORY_CARDS\}\}/g, categoryCards)
            .replace(/\{\{PRODUCT_FILTER_CHIPS\}\}/g, productFilterChips)
            .replace(/\{\{PRODUCT_CARDS\}\}/g, productCards);
    } else {
        const categoryPathParts = [...parentPath, category.name];
        const categoryPathStr = categoryPathParts.join(' > ');
        relPathToRoot = `generated-site/brands/${brand.slug}/${categoryPathParts.map(utils.slugify).join('/')}/index.html`;

        pageHeading = category.name;
        pageSubheading = `${brand.name} — ${category.name}`;
        backUrl = parentPath.length > 0 ? '../index.html' : `${relativePath}generated-site/brands/${brand.slug}/index.html`;
        breadcrumb = utils.generateBreadcrumb(brand.name, categoryPathStr, relativePath);
        hasSubcategories = Object.keys(category.subcategories).length > 0;
        hasProducts = category.products.length > 0;

        if (hasSubcategories) categoryCards = Object.values(category.subcategories).map(c => utils.generateCategoryCard(c, relativePath)).join('\n');
        if (hasProducts) productCards = category.products.map(p => utils.generateProductCard(p, relativePath)).join('\n');

        const catPageTitle = category.seoTitle || `${categoryPathStr} | ${brand.name}`;
        const catPageDesc = category.seoDesc || `Browse ${categoryPathStr} products`;
        const productFilterChips = hasProducts ? utils.generateProductFilterChips(category.products) : '';

        template = template
            .replace(/\{\{PAGE_TITLE\}\}/g, catPageTitle)
            .replace(/\{\{PAGE_DESCRIPTION\}\}/g, catPageDesc)
            .replace(/\{\{RELATIVE_PATH\}\}/g, relativePath)
            .replace(/\{\{BREADCRUMB\}\}/g, breadcrumb)
            .replace(/\{\{BACK_BUTTON_URL\}\}/g, backUrl)
            .replace(/\{\{PAGE_HEADING\}\}/g, pageHeading)
            .replace(/\{\{PAGE_SUBHEADING\}\}/g, pageSubheading)
            .replace(/\{\{CATEGORY_CARDS\}\}/g, categoryCards)
            .replace(/\{\{PRODUCT_FILTER_CHIPS\}\}/g, productFilterChips)
            .replace(/\{\{PRODUCT_CARDS\}\}/g, productCards);
    }

    const ogUrl = CONFIG.siteUrl + relPathToRoot;
    let ogImage = CONFIG.siteUrl + 'assets/stc-logos/favicon.png';
    if (isRootBrand && brand.image) ogImage = utils.resolveImageSource(brand.image, `${CONFIG.siteUrl}generated-site/images/categories/`);
    else if (!isRootBrand && category.image) ogImage = utils.resolveImageSource(category.image, `${CONFIG.siteUrl}generated-site/images/categories/`);

    template = template.replace(/\{\{OG_URL\}\}/g, ogUrl).replace(/\{\{OG_IMAGE\}\}/g, ogImage);
    template = utils.applyListingConditionals(template, hasSubcategories, hasProducts, !hasSubcategories && !hasProducts);

    let outputPath;
    if (isRootBrand) {
        outputPath = path.join(CONFIG.outputDir, 'brands', brand.slug, 'index.html');
    } else {
        const pathParts = [...parentPath, category.name].map(utils.slugify);
        outputPath = path.join(CONFIG.outputDir, 'brands', brand.slug, ...pathParts, 'index.html');
    }

    // Smart HTML Diff: Only flag category as changed if products were added/removed
    const existing = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : '';
    if (existing !== template || FORCE_REBUILD) {
        utils.ensureDir(path.dirname(outputPath));
        fs.writeFileSync(outputPath, template, 'utf8');
        changedUrls.add(relPathToRoot);
    }
}

function generateCategoryPages(brand, categories, parentPath, depth, changedUrls) {
    Object.values(categories).forEach(category => {
        generateListingPage(brand, category, parentPath, depth, changedUrls);
        if (Object.keys(category.subcategories).length > 0)
            generateCategoryPages(brand, category.subcategories, [...parentPath, category.name], depth + 1, changedUrls);
    });
}

function generateProductPage(product, brand, categoryPath, depth, state, changedUrls) {
    const productId = String(product.product_id || '');
    const currentHash = hashRow(product);
    const prevHash = state.hashes[productId];

    const brandSlug = utils.slugify(brand.name);
    const categoryLevels = utils.normalizeCategPath(categoryPath);
    const categorySlugs = categoryLevels.map(utils.slugify);
    const productSlug = (String(product.slug || '').trim()) || productId;
    const pathParts = [CONFIG.outputDir, 'brands', brandSlug, ...categorySlugs, 'products'];
    const outputDir2 = path.join(...pathParts);
    const outputPath = path.join(outputDir2, `${productSlug}.html`);
    const relUrl = path.relative(path.resolve(CONFIG.outputDir, '..'), outputPath).replace(/\\/g, '/');

    if (!FORCE_REBUILD && prevHash === currentHash && fs.existsSync(outputPath)) {
        return relUrl;
    }

    let template = utils.loadProductTemplate(product, CONFIG.productDetailTemplate, path.join(__dirname, '..'));

    const totalDepth = 4 + categorySlugs.length;
    const relativePath = '../'.repeat(totalDepth);

    const categoryDisplayName = categoryLevels.length > 0 ? categoryLevels[categoryLevels.length - 1] : brand.name;
    const formattedPrice = utils.formatPrice(product.price, product.show_price);
    const heroImagePath = utils.resolveImageSource(product.hero_image, `${relativePath}images/products/${productId}/`);
    const breadcrumbTrail = utils.generateProductBreadcrumbTrail(brand.name, categoryPath, relativePath);
    const tabButtons = utils.generateTabButtons(product);
    const tabContentSections = utils.generateTabContentSections(product);
    const galleryHtml = utils.generateGalleryHtml(product, relativePath);

    const seoTitle = product.seo_title ? String(product.seo_title).trim() : `${product.product_name} | ${brand.name}`;
    const seoDesc = product.seo_description ? String(product.seo_description).trim() : product.short_description || '';

    const ogUrl = CONFIG.siteUrl + relUrl;

    // Use an absolute URL for Open Graph & JSON-LD if it's not a remote URL already
    let heroImageAbsUrl = '';
    if (product.hero_image) {
        if (String(product.hero_image).startsWith('http')) {
            heroImageAbsUrl = product.hero_image;
        } else {
            heroImageAbsUrl = `${CONFIG.siteUrl}generated-site/images/products/${product.product_id}/${product.hero_image}`;
        }
    }

    template = template
        .replace(/\{\{PRODUCT_NAME\}\}/g, product.product_name || '')
        .replace(/\{\{PRODUCT_ID\}\}/g, productId)
        .replace(/\{\{BRAND\}\}/g, brand.name || '')
        .replace(/\{\{SHORT_DESCRIPTION\}\}/g, product.short_description || '')
        .replace(/\{\{SEO_TITLE\}\}/g, seoTitle)
        .replace(/\{\{SEO_DESCRIPTION\}\}/g, seoDesc)
        .replace(/\{\{SEO_KEYWORDS\}\}/g, product.seo_keywords || '')
        .replace(/\{\{RELATIVE_PATH\}\}/g, relativePath)
        .replace(/\{\{HERO_IMAGE_PATH\}\}/g, heroImagePath)
        .replace(/\{\{GALLERY_IMAGES\}\}/g, galleryHtml)
        .replace(/\{\{CATEGORY_DISPLAY_NAME\}\}/g, categoryDisplayName)
        .replace(/\{\{FORMATTED_PRICE\}\}/g, formattedPrice)
        .replace(/\{\{BREADCRUMB_TRAIL\}\}/g, breadcrumbTrail)
        .replace(/\{\{TAB_BUTTONS\}\}/g, tabButtons)
        .replace(/\{\{TAB_CONTENT_SECTIONS\}\}/g, tabContentSections)
        .replace(/\{\{OG_URL\}\}/g, ogUrl)
        .replace(/\{\{OG_IMAGE\}\}/g, heroImageAbsUrl || `${CONFIG.siteUrl}assets/stc-logos/favicon.png`);

    // --- JSON-LD INJECTION ---
    const productJsonLdBlock = seoOptimizer.buildProductJsonLd(product, brand, heroImageAbsUrl, CONFIG.siteUrl);
    template = template.replace('{{JSONLD_PRODUCT}}', productJsonLdBlock || ''); // Empty string if it fails so placeholder is erased

    const breadcrumbBlock = seoOptimizer.buildProductBreadcrumbBlock(product, brand, categorySlugs, categoryLevels, productSlug, CONFIG.siteUrl);
    template = template.replace('{{JSONLD_BREADCRUMB}}', breadcrumbBlock || ''); // Empty string if it fails

    utils.ensureDir(outputDir2);
    fs.writeFileSync(outputPath, template, 'utf8');

    state.hashes[productId] = currentHash;
    changedUrls.add(relUrl);

    console.log(`      ✓ (rebuilt) ${product.product_name} → ${productSlug}.html`);
    return relUrl;
}

function generateProductPages(brand, categories, parentPath, state, changedUrls) {
    Object.values(categories).forEach(category => {
        const categoryPathParts = [...parentPath, category.name];
        const categoryPathStr = categoryPathParts.join(' > ');
        if (category.products.length > 0)
            category.products.forEach(product => generateProductPage(product, brand, categoryPathStr, categoryPathParts.length, state, changedUrls));
        if (Object.keys(category.subcategories).length > 0)
            generateProductPages(brand, category.subcategories, categoryPathParts, state, changedUrls);
    });
}

// ----- Component Injection Logic -----
const HEADER_MARKER_START = '<!-- COMPONENT: HEADER -->';
const HEADER_MARKER_END = '<!-- /COMPONENT: HEADER -->';
const FOOTER_MARKER_START = '<!-- COMPONENT: FOOTER -->';
const FOOTER_MARKER_END = '<!-- /COMPONENT: FOOTER -->';
function escapeForRegex(str) { return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const HEADER_BLOCK_REGEX = new RegExp(`${escapeForRegex(HEADER_MARKER_START)}[\\s\\S]*?${escapeForRegex(HEADER_MARKER_END)}`);
const FOOTER_BLOCK_REGEX = new RegExp(`${escapeForRegex(FOOTER_MARKER_START)}[\\s\\S]*?${escapeForRegex(FOOTER_MARKER_END)}`);

function injectComponents(generatedDir) {
    const ROOT_DIR = path.resolve(generatedDir, '..');
    const headerPath = path.join(CONFIG.componentsDir, 'header.html');
    const footerPath = path.join(CONFIG.componentsDir, 'footer.html');
    if (!fs.existsSync(headerPath) || !fs.existsSync(footerPath)) return;

    const headerTemplate = fs.readFileSync(headerPath, 'utf-8');
    const footerTemplate = fs.readFileSync(footerPath, 'utf-8');

    function calculatePrefix(absPath) {
        const rel = path.relative(ROOT_DIR, absPath);
        const depth = rel.split(path.sep).length - 1;
        return depth === 0 ? '.' : Array(depth).fill('..').join('/');
    }

    let count = 0;
    function walk(dir) {
        fs.readdirSync(dir).forEach(file => {
            const full = path.join(dir, file);
            if (fs.statSync(full).isDirectory()) { walk(full); return; }
            if (!file.endsWith('.html')) return;
            let content = fs.readFileSync(full, 'utf-8');
            if (!content.includes(HEADER_MARKER_START) && !content.includes(FOOTER_MARKER_START)) return;
            const prefix = calculatePrefix(full);
            const headerContent = headerTemplate.replace(/\{\{ROOT\}\}/g, prefix);
            const footerContent = footerTemplate.replace(/\{\{ROOT\}\}/g, prefix);
            content = content.replace(HEADER_BLOCK_REGEX, `${HEADER_MARKER_START}\n${headerContent}\n${HEADER_MARKER_END}`);
            content = content.replace(FOOTER_BLOCK_REGEX, `${FOOTER_MARKER_START}\n${footerContent}\n${FOOTER_MARKER_END}`);
            fs.writeFileSync(full, content, 'utf-8');
            count++;
        });
    }
    console.log('\n🔨 Injecting header/footer components…');
    walk(generatedDir);
}

async function main() {
    const startTime = Date.now();
    console.log('='.repeat(70));
    console.log(`⚡ Incremental Build Engine${FORCE_REBUILD ? ' [FORCE REBUILD]' : ''}`);
    console.log('='.repeat(70));
    console.log();

    const workbook = XLSX.readFile(path.resolve(CONFIG.excelFile));
    const productsSheet = workbook.Sheets['Products'];
    const products = XLSX.utils.sheet_to_json(productsSheet);
    const catSheet = workbook.Sheets['Categories'];
    const categories = XLSX.utils.sheet_to_json(catSheet);

    let slugsGenerated = 0;
    products.forEach(p => {
        if (!p.slug || String(p.slug).trim() === '') {
            const auto = utils.slugify(p.product_name || p.product_id || '');
            if (auto) { p.slug = auto; slugsGenerated++; }
        }
    });
    if (slugsGenerated > 0) {
        workbook.Sheets['Products'] = XLSX.utils.json_to_sheet(products);
        XLSX.writeFile(workbook, path.resolve(CONFIG.excelFile));
    }

    const state = loadState();
    const tree = utils.buildCategoryTree(products, categories);

    const outputDir = path.resolve(CONFIG.outputDir);
    utils.ensureDir(outputDir);
    utils.ensureDir(path.join(outputDir, 'brands'));

    const changedUrls = new Set();
    console.log('\n📄 Generating pages…');

    generateProductsHtml(tree, changedUrls);
    let rebuilt = 0, skipped = 0;

    Object.values(tree).forEach(brand => {
        console.log(`\n  📁 ${brand.name}`);
        generateListingPage(brand, null, [], 0, changedUrls);
        if (Object.keys(brand.categories).length > 0) generateCategoryPages(brand, brand.categories, [], 0, changedUrls);
        if (brand.products && brand.products.length > 0) {
            brand.products.forEach(product => {
                const relUrl = generateProductPage(product, brand, '', 0, state, changedUrls);
                if (changedUrls.has(relUrl)) rebuilt++; else skipped++;
            });
        }
        if (Object.keys(brand.categories).length > 0) generateProductPages(brand, brand.categories, [], state, changedUrls);
    });

    saveState(state);

    const assetsDir = path.join(path.resolve(CONFIG.outputDir, '..'), 'assets');
    if (fs.existsSync(assetsDir)) await imageOptimizer.processDir(assetsDir);

    injectComponents(outputDir);

    console.log('\n📋 Injecting FAQPage JSON-LD into homepage…');
    seoOptimizer.injectHomepageFaq(path.join(path.resolve(CONFIG.outputDir, '..'), 'index.html'), path.join(__dirname, 'faq-config.json'));

    // Wire up the new Smart Sitemap interface
    generateSitemap(
        CONFIG.outputDir,
        CONFIG.siteUrl,
        FORCE_REBUILD ? null : changedUrls
    );

    console.log('\n🔍 Building client-side search index…');
    generateSearchIndex();

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\n✨ Build complete in ${elapsed}s! Rebuilt: ${rebuilt}, Skipped: ${skipped}`);
}

main().catch(err => {
    console.error('\n❌ Build failed:', err);
    process.exit(1);
});