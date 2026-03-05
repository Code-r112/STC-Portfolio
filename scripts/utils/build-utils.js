/**
 * Shared Utilities for Site Generation (Phase 16 - WebP Support)
 * Prevents code duplication between generate.js and incremental-build.js
 */

const fs = require('fs');
const path = require('path');
const marked = require('marked');

marked.setOptions({ gfm: true, tables: true, breaks: false, smartLists: true });

function slugify(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function normalizeCategPath(rawPath) {
    if (!rawPath || String(rawPath).trim() === '') return [];
    return String(rawPath).replace(/->|\u2192|\//g, '>').split('>').map(l => l.trim()).filter(Boolean);
}

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function formatPrice(price, showPrice) {
    if (showPrice !== 'yes' || !price || parseFloat(price) === 0) return 'Contact for pricing';
    return `$${parseFloat(price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function calculateRelativePath(depth) {
    return depth === 0 ? '' : '../'.repeat(depth);
}

function resolveImageSource(imageName, localBasePath) {
    if (!imageName) return '';
    const trimmed = String(imageName).trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) return trimmed;
    return `${localBasePath}${trimmed}`;
}

function loadProductTemplate(product, defaultTemplatePath, rootDir) {
    const templateCol = product.template ? String(product.template).trim() : '';
    if (templateCol && templateCol !== 'default') {
        const customPath = path.join(rootDir, 'templates', `${templateCol}.html`);
        if (fs.existsSync(customPath)) return fs.readFileSync(customPath, 'utf8');
    }
    return fs.readFileSync(path.resolve(defaultTemplatePath), 'utf8');
}

function buildCategoryTree(products, categories) {
    const tree = {};
    const categoryImageMap = {};
    const categoryDescriptionMap = {};
    const categoryIsActiveMap = {};
    const categorySeoTitleMap = {};
    const categorySeoDescMap = {};
    const brandImageMap = {};
    const brandSeoTitleMap = {};
    const brandSeoDescMap = {};
    const brandCategoriesMap = {};

    categories.forEach(cat => {
        if (!cat.category_path || String(cat.category_path).trim() === '') {
            const bKey = slugify(cat.brand);
            brandImageMap[bKey] = cat.category_image || '';
            if (!brandSeoTitleMap[bKey] && cat.seo_title) brandSeoTitleMap[bKey] = String(cat.seo_title).trim();
            if (!brandSeoDescMap[bKey] && cat.seo_description) brandSeoDescMap[bKey] = String(cat.seo_description).trim();
            if (cat.brand_categories && String(cat.brand_categories).trim()) brandCategoriesMap[bKey] = String(cat.brand_categories).trim();
            return;
        }
        const normLevels = normalizeCategPath(cat.category_path);
        const normPath = normLevels.join(' > ');
        const key = `${slugify(cat.brand)}::${normPath}`;
        categoryImageMap[key] = cat.category_image || '';
        categoryDescriptionMap[key] = cat.category_description || '';
        const rawActive = cat.is_active !== undefined ? String(cat.is_active).trim().toLowerCase() : 'yes';
        categoryIsActiveMap[key] = rawActive !== 'no';
        categorySeoTitleMap[key] = cat.seo_title || '';
        categorySeoDescMap[key] = cat.seo_description || '';
    });

    products.forEach(product => {
        if (product.is_active !== 'yes') return;
        const brand = product.brand || 'Unknown';
        const brandSlug = slugify(brand);
        const levels = normalizeCategPath(product.category_path);

        if (!tree[brandSlug]) {
            tree[brandSlug] = {
                name: brand, slug: brandSlug, image: brandImageMap[brandSlug] || '',
                seoTitle: brandSeoTitleMap[brandSlug] || '', seoDesc: brandSeoDescMap[brandSlug] || '',
                brandCategories: brandCategoriesMap[brandSlug] || '', categories: {}, productCount: 0, products: [],
            };
        }
        tree[brandSlug].productCount++;
        if (levels.length === 0) { tree[brandSlug].products.push(product); return; }

        let currentLevel = tree[brandSlug].categories;
        const pathSoFar = [];
        let aborted = false;

        levels.forEach((levelName, index) => {
            if (aborted) return;
            const levelSlug = slugify(levelName);
            pathSoFar.push(levelName);
            if (!currentLevel[levelSlug]) {
                const fullPath = pathSoFar.join(' > ');
                const imageKey = `${brandSlug}::${fullPath}`;
                if (categoryIsActiveMap[imageKey] === false) { aborted = true; return; }
                currentLevel[levelSlug] = {
                    name: levelName, slug: levelSlug, fullPath,
                    image: categoryImageMap[imageKey] || '', description: categoryDescriptionMap[imageKey] || '',
                    seoTitle: categorySeoTitleMap[imageKey] || '', seoDesc: categorySeoDescMap[imageKey] || '',
                    level: index, subcategories: {}, products: [], productCount: 0,
                };
            }
            currentLevel[levelSlug].productCount++;
            if (index === levels.length - 1) currentLevel[levelSlug].products.push(product);
            currentLevel = currentLevel[levelSlug].subcategories;
        });
    });

    function countActiveProducts(node) {
        return node.products.length + Object.values(node.subcategories).reduce((s, sub) => s + countActiveProducts(sub), 0);
    }
    function pruneEmpty(catMap) {
        Object.keys(catMap).forEach(key => {
            pruneEmpty(catMap[key].subcategories);
            if (countActiveProducts(catMap[key]) === 0) delete catMap[key];
        });
    }
    Object.values(tree).forEach(brand => pruneEmpty(brand.categories));
    return tree;
}

function generateBreadcrumb(brand, categoryPath, relativePath) {
    const brandSlug = slugify(brand);
    let html = `<a href="${relativePath}index.html" class="hover:text-black transition-colors">Home</a><span class="text-gray-300">/</span><a href="${relativePath}generated-site/products.html" class="hover:text-black transition-colors">Products</a><span class="text-gray-300">/</span><a href="${relativePath}generated-site/brands/${brandSlug}/index.html" class="hover:text-black transition-colors">${brand}</a>`;
    if (categoryPath) {
        const levels = normalizeCategPath(categoryPath);
        const pathSoFar = [];
        levels.forEach((level, index) => {
            pathSoFar.push(level);
            const isLast = index === levels.length - 1;
            const pathUrl = pathSoFar.map(p => slugify(p)).join('/');
            html += `\n    <span class="text-gray-300">/</span>`;
            if (isLast) html += `\n    <span class="text-black">${level}</span>`;
            else html += `\n    <a href="${relativePath}generated-site/brands/${brandSlug}/${pathUrl}/index.html" class="hover:text-black transition-colors">${level}</a>`;
        });
    }
    return html;
}

function generateProductBreadcrumbTrail(brand, categoryPath, relativePath) {
    const brandSlug = slugify(brand);
    let trail = `<span class="mx-2 text-gray-300">/</span><a href="${relativePath}generated-site/brands/${brandSlug}/index.html" class="hover:text-black transition-colors">${brand}</a>`;
    if (categoryPath) {
        const levels = normalizeCategPath(categoryPath);
        const pathSoFar = [];
        levels.forEach((level, index) => {
            pathSoFar.push(level);
            const pathUrl = pathSoFar.map(p => slugify(p)).join('/');
            const isLast = index === levels.length - 1;
            trail += `<span class="mx-2 text-gray-300">/</span>`;
            if (isLast) trail += `<span class="text-black">${level}</span>`;
            else trail += `<a href="${relativePath}generated-site/brands/${brandSlug}/${pathUrl}/index.html" class="hover:text-black transition-colors">${level}</a>`;
        });
    }
    return trail;
}

function generateBrandCard(brand, relativePath) {
    const hasImage = brand.image && brand.image.trim() !== '';
    const imageSrc = hasImage ? resolveImageSource(brand.image, `${relativePath}images/categories/`) : '';
    const webpSrc = hasImage ? imageSrc.replace(/\.(jpe?g|png)$/i, '.webp') : '';
    const dataCategories = brand.brandCategories ? brand.brandCategories.split(',').map(c => c.trim().toLowerCase()).join(',') : '';

    const imageHtml = hasImage
        ? `<div class="aspect-square bg-gray-50 rounded-lg mb-4 overflow-hidden shimmer"><picture><source data-srcset="${webpSrc}" type="image/webp"><img data-src="${imageSrc}" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="${brand.name}" class="lazy-image opacity-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"></picture></div>`
        : `<div class="aspect-square bg-gray-50 rounded-lg mb-4 flex items-center justify-center"><i class="fas fa-flask text-5xl text-gray-300 group-hover:text-gray-400 transition-colors duration-300"></i></div>`;

    return `<a href="brands/${brand.slug}/index.html" class="brand-card border border-gray-100 rounded-xl p-6 hover:shadow-lg transition-all duration-300 group cursor-pointer bg-white" data-categories="${dataCategories}">${imageHtml}<h3 class="text-base font-bold mb-1 text-gray-900 tracking-tight">${brand.name}</h3><p class="text-gray-400 text-xs mb-4 uppercase tracking-widest font-bold">Partner Brand</p><div class="text-xs font-bold uppercase tracking-widest text-black flex items-center gap-2 group-hover:gap-3 transition-all">${brand.productCount} Products <i class="fas fa-arrow-right"></i></div></a>`;
}

function generateCategoryCard(category, relativePath) {
    const hasImage = category.image && category.image.trim() !== '';
    const description = category.description || '';
    if (hasImage) {
        const imageSrc = resolveImageSource(category.image, `${relativePath}images/categories/`);
        const webpSrc = imageSrc.replace(/\.(jpe?g|png)$/i, '.webp');
        return `<a href="${category.slug}/index.html" class="border border-gray-100 rounded-xl overflow-hidden hover:shadow-lg transition-all duration-300 group bg-white"><div class="aspect-square bg-gray-50 overflow-hidden shimmer"><picture><source data-srcset="${webpSrc}" type="image/webp"><img data-src="${imageSrc}" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="${category.name}" class="lazy-image opacity-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"></picture></div><div class="p-5"><h3 class="text-base font-bold mb-1 text-gray-900 tracking-tight">${category.name}</h3>${description ? `<p class="text-gray-400 text-xs mb-4 line-clamp-2">${description}</p>` : ''}<div class="text-xs font-bold uppercase tracking-widest text-black flex items-center gap-2 group-hover:gap-3 transition-all ${description ? '' : 'mt-3'}">${category.productCount} Products <i class="fas fa-arrow-right"></i></div></div></a>`;
    }
    return `<a href="${category.slug}/index.html" class="border border-gray-100 rounded-xl overflow-hidden hover:shadow-lg transition-all duration-300 group bg-white"><div class="aspect-square bg-gray-50 flex items-center justify-center"><i class="fas fa-folder-open text-5xl text-gray-300 group-hover:text-gray-400 transition-colors duration-300"></i></div><div class="p-5"><h3 class="text-base font-bold mb-1 text-gray-900 tracking-tight">${category.name}</h3>${description ? `<p class="text-gray-400 text-xs mb-4 line-clamp-2">${description}</p>` : ''}<div class="text-xs font-bold uppercase tracking-widest text-black flex items-center gap-2 group-hover:gap-3 transition-all ${description ? '' : 'mt-3'}">${category.productCount} Products <i class="fas fa-arrow-right"></i></div></div></a>`;
}

function generateProductCard(product, relativePath) {
    const price = formatPrice(product.price, product.show_price);
    const productSlug = (String(product.slug || '').trim()) || product.product_id;
    const imageSrc = resolveImageSource(product.hero_image, `${relativePath}images/products/${product.product_id}/`);
    const webpSrc = imageSrc.replace(/\.(jpe?g|png)$/i, '.webp');

    const catLevels = normalizeCategPath(product.category_path);
    const categoryDisplay = catLevels.length > 0 ? `<span class="text-[9px] font-black uppercase text-blue-500 bg-blue-50 px-2 py-0.5 rounded tracking-widest inline-block mb-2">${catLevels[catLevels.length - 1]}</span>` : '';
    const badge = product.promo_badge ? String(product.promo_badge).trim() : '';
    const badgeHtml = badge ? `<span class="absolute top-2 left-2 z-10 bg-black text-white text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full">${badge}</span>` : '';
    const filterCats = product.filter_categories ? String(product.filter_categories).split(',').map(c => c.trim().toLowerCase()).join(',') : '';

    return `<a href="products/${productSlug}.html" class="product-card border border-gray-100 rounded-xl overflow-hidden hover:shadow-xl transition-all duration-300 group bg-white" data-categories="${filterCats}"><div class="aspect-square bg-gray-50 overflow-hidden relative shimmer">${badgeHtml}<picture><source data-srcset="${webpSrc}" type="image/webp"><img data-src="${imageSrc}" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="${product.product_name}" class="lazy-image opacity-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"></picture></div><div class="p-5">${categoryDisplay}<h3 class="text-sm font-bold mb-1 text-gray-900 tracking-tight leading-tight">${product.product_name}</h3><p class="text-gray-400 text-xs mb-4 line-clamp-2">${product.short_description || ''}</p><div class="flex justify-between items-center"><span class="text-sm font-bold text-gray-900">${price}</span><span class="text-xs font-bold uppercase tracking-widest text-black flex items-center gap-2 group-hover:gap-3 transition-all">View <i class="fas fa-arrow-right"></i></span></div></div></a>`;
}

function convertTableToHTML(lines) {
    if (lines.length < 2) return lines.join('\n');
    const parseRow = line => line.split('|').slice(1, -1).map(cell => cell.trim());
    const headerCells = parseRow(lines[0]);
    const rows = lines.slice(2).map(parseRow);
    let html = '<table class="min-w-full divide-y divide-gray-200 border border-gray-200">\n  <thead class="bg-gray-50">\n    <tr>\n';
    headerCells.forEach(cell => { html += `      <th class="px-6 py-3 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">${cell}</th>\n`; });
    html += '    </tr>\n  </thead>\n  <tbody class="bg-white divide-y divide-gray-200">\n';
    rows.forEach(row => {
        html += '    <tr>\n';
        row.forEach(cell => { html += `      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${cell}</td>\n`; });
        html += '    </tr>\n';
    });
    html += '  </tbody>\n</table>';
    return html;
}

function parseMarkdownTables(content) {
    const lines = content.split('\n');
    let inTable = false, tableLines = [], result = [];
    for (const line of lines) {
        const t = line.trim();
        if (t.startsWith('|') && t.endsWith('|')) {
            if (!inTable) { inTable = true; tableLines = []; }
            tableLines.push(t);
        } else {
            if (inTable && tableLines.length > 0) {
                result.push(convertTableToHTML(tableLines));
                tableLines = []; inTable = false;
            }
            if (t) result.push(t);
        }
    }
    if (inTable && tableLines.length > 0) result.push(convertTableToHTML(tableLines));
    return result.join('\n');
}

function generateTabButtons(product) {
    let buttons = '', isFirst = true;
    for (let i = 1; i <= 5; i++) {
        if (product[`tab_${i}_enabled`] === 'yes' && product[`tab_${i}_name`]) {
            const tabId = slugify(product[`tab_${i}_name`]);
            buttons += `<button class="tab-btn${isFirst ? ' active' : ''}" data-tab="${tabId}">${product[`tab_${i}_name`]}</button>\n`;
            isFirst = false;
        }
    }
    return buttons;
}

function generateTabContentSections(product) {
    let sections = '', isFirst = true;
    for (let i = 1; i <= 5; i++) {
        if (product[`tab_${i}_enabled`] === 'yes' && product[`tab_${i}_name`] && product[`tab_${i}_content`]) {
            const tabId = slugify(product[`tab_${i}_name`]);
            const withTables = parseMarkdownTables(String(product[`tab_${i}_content`]).replace(/\\n/g, '\n'));
            const htmlContent = marked.parse(withTables);
            sections += `<div id="${tabId}" class="tab-content${isFirst ? ' active' : ''}">\n  <div class="prose">${htmlContent}</div>\n</div>\n`;
            isFirst = false;
        }
    }
    return sections;
}

function generateGalleryHtml(product, relativePath) {
    const baseImgDir = `${relativePath}images/products/${product.product_id}/`;
    const rawGallery = product.gallery_images ? String(product.gallery_images).trim() : '';
    let imageList = rawGallery.split(',').map(i => i.trim()).filter(Boolean);
    const heroName = product.hero_image ? String(product.hero_image).trim() : '';
    if (heroName && !imageList.includes(heroName)) imageList.unshift(heroName);
    if (imageList.length === 0) return '';

    const srcs = imageList.map(img => resolveImageSource(img, baseImgDir));
    const webps = srcs.map(src => src.replace(/\.(jpe?g|png)$/i, '.webp'));

    if (srcs.length === 1) {
        return `<div class="w-full shimmer" style="aspect-ratio:1/1;min-height:280px;max-height:560px;overflow:hidden;border-radius:1.5rem;background:#f9fafb;"><picture><source id="gallery-main-source" data-srcset="${webps[0]}" type="image/webp"><img id="gallery-main-img" data-src="${srcs[0]}" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="${product.product_name || ''}" class="lazy-image opacity-0 w-full h-full object-contain transition-opacity duration-300"></picture></div>`;
    }
    const thumbId = `gallery-thumbs-${slugify(product.product_id || 'p')}`;
    const mainImg = `<div class="w-full shimmer" style="aspect-ratio:1/1;min-height:280px;max-height:560px;overflow:hidden;border-radius:1.5rem;background:#f9fafb;"><picture><source id="gallery-main-source" data-srcset="${webps[0]}" type="image/webp"><img id="gallery-main-img" data-src="${srcs[0]}" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt="${product.product_name || ''}" class="lazy-image opacity-0 w-full h-full object-contain transition-opacity duration-300"></picture></div>`;

    // Inline JS to swap BOTH the main WebP source and the main JPG fallback source
    const onClickLogic = `(function(el){
        document.getElementById('gallery-main-img').src = el.dataset.src;
        const sourceEl = document.getElementById('gallery-main-source');
        if(sourceEl) sourceEl.srcset = el.dataset.webp;
        document.querySelectorAll('#${thumbId} button').forEach(function(b){b.classList.remove('ring-2','ring-black');});
        el.classList.add('ring-2','ring-black');
    })(this)`.replace(/\s+/g, '');

    const thumbs = srcs.map((src, idx) => `<button type="button" onclick="${onClickLogic}" data-src="${src}" data-webp="${webps[idx]}" class="flex-shrink-0 ${idx === 0 ? 'ring-2 ring-black' : ''}" style="width:72px;height:72px;border-radius:0.75rem;overflow:hidden;background:#f1f5f9;"><picture><source srcset="${webps[idx]}" type="image/webp"><img src="${src}" alt="View ${idx + 1}" style="width:100%;height:100%;object-fit:contain;"></picture></button>`).join('');
    return mainImg + `<div id="${thumbId}" class="flex gap-2 overflow-x-auto py-2 no-scrollbar" style="max-width:100%;">${thumbs}</div>`;
}

function resolveConditional(template, flag, value) {
    const regex = new RegExp(`\\{\\{#if ${flag}\\}\\}([\\s\\S]*?)\\{\\{/if\\}\\}`, 'g');
    return value ? template.replace(regex, '$1') : template.replace(regex, '');
}

function applyListingConditionals(template, hasSubcategories, hasProducts, isEmpty) {
    let r = template;
    r = resolveConditional(r, 'HAS_SUBCATEGORIES', hasSubcategories);
    r = resolveConditional(r, 'HAS_PRODUCTS', hasProducts);
    r = resolveConditional(r, 'IS_EMPTY', isEmpty);
    return r;
}

function generateBrandFilterChips(tree) {
    const allTags = new Set();
    Object.values(tree).forEach(b => {
        if (b.brandCategories) b.brandCategories.split(',').forEach(t => { const tag = t.trim(); if (tag) allTags.add(tag); });
    });
    if (allTags.size === 0) return '';
    const chips = Array.from(allTags).map(tag => `<button class="filter-chip px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider border border-gray-200 hover:bg-black hover:text-white transition-all" data-filter="${tag.toLowerCase()}">${tag}</button>`).join('\n            ');
    return `<div class="brand-filters flex flex-wrap gap-2 mb-8 justify-center"><button class="filter-chip active px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider bg-black text-white border border-black transition-all" data-filter="all">All</button>${chips}</div>`;
}

function generateProductFilterChips(productsArray) {
    const allTags = new Set();
    productsArray.forEach(p => {
        if (p.filter_categories) String(p.filter_categories).split(',').forEach(t => { const tag = t.trim(); if (tag) allTags.add(tag); });
    });
    if (allTags.size === 0) return '';
    const chips = Array.from(allTags).map(tag => `<button class="filter-chip px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider border border-gray-200 hover:bg-black hover:text-white transition-all" data-filter="${tag.toLowerCase()}">${tag}</button>`).join('\n            ');
    return `<div class="product-filters flex flex-wrap gap-2 mb-8"><button class="filter-chip active px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider bg-black text-white border border-black transition-all" data-filter="all">All</button>${chips}</div>`;
}

module.exports = {
    slugify, normalizeCategPath, ensureDir, formatPrice, calculateRelativePath,
    resolveImageSource, loadProductTemplate, buildCategoryTree,
    generateBreadcrumb, generateProductBreadcrumbTrail, generateBrandCard,
    generateCategoryCard, generateProductCard, generateTabButtons,
    generateTabContentSections, generateGalleryHtml, applyListingConditionals,
    generateBrandFilterChips, generateProductFilterChips
};