const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const utils = require('./utils/build-utils');

const CONFIG = {
    excelFile: path.join(__dirname, 'products-template.xlsx'),
    outputFile: path.join(__dirname, '../search-index.json'),
    siteUrl: 'https://www.subodhtrading.com/',
    pagesDir: path.join(__dirname, '../pages'),
    rootDir: path.join(__dirname, '..')
};

// SVG Icons mapping for categories
const ICONS = {
    'Pages': 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', // Home/Page
    'Services': 'M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', // Services loop
    'Blogs': 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', // User/Blog
    'Products': 'M22 12h-4l-3 9L9 3l-3 9H2', // Activity (placeholder)
    'Brands': 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z', // Hexagon
    'Categories': 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'
};

function extractMeta(html, filePath) {
    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);

    let title = titleMatch ? titleMatch[1].replace(' | Subodh Trading Company', '').trim() : path.basename(filePath, '.html');
    let desc = descMatch ? descMatch[1] : '';

    return { title, desc };
}

function processStaticPages(indexData) {
    console.log('Scanning static HTML pages for search index...');

    // 1. Process Root Index
    try {
        const indexHtml = fs.readFileSync(path.join(CONFIG.rootDir, 'index.html'), 'utf8');
        const meta = extractMeta(indexHtml, 'index.html');
        indexData.push({
            id: 'page_home',
            type: 'Pages',
            title: meta.title || 'Home',
            desc: meta.desc || 'Subodh Trading Company Main Website',
            url: 'index.html',
            icon: ICONS['Pages'],
            tag: 'Main'
        });
    } catch (e) { }

    // 2. Process Pages Dir
    if (fs.existsSync(CONFIG.pagesDir)) {
        const files = fs.readdirSync(CONFIG.pagesDir).filter(f => f.endsWith('.html') && f !== '404.html');

        files.forEach((file, index) => {
            const filePath = path.join(CONFIG.pagesDir, file);
            const html = fs.readFileSync(filePath, 'utf8');
            const meta = extractMeta(html, file);

            // Categorize by file name
            let type = 'Pages';
            let icon = ICONS['Pages'];
            let tag = 'Page';

            if (file.includes('blog')) {
                type = 'Blogs';
                icon = ICONS['Blogs'];
                tag = 'Article';
            } else if (file.includes('consultancy') || file.includes('lcms') || file.includes('gcms')) {
                type = 'Services';
                icon = ICONS['Services'];
                tag = 'Training';
            }

            indexData.push({
                id: `page_${index}`,
                type: type,
                title: meta.title,
                desc: meta.desc,
                url: `pages/${file}`,
                icon: icon,
                tag: tag
            });
        });
    }
}

function generateSearchIndex() {
    console.log('Generating global search index for Command Palette...');
    const indexData = [];

    // 1. Static Pages
    processStaticPages(indexData);

    // 2. Excel Data (Products, Brands, Categories)
    try {
        const workbook = XLSX.readFile(CONFIG.excelFile);
        const products = XLSX.utils.sheet_to_json(workbook.Sheets['Products']);

        const uniqueBrands = new Set();
        const uniqueCategories = new Set();

        products.filter(p => String(p.is_active || '').toLowerCase() === 'yes').forEach(p => {
            // Track Brand & Category
            if (p.brand) uniqueBrands.add(p.brand);
            const categoryParts = utils.normalizeCategPath(p.category_path);
            if (categoryParts.length > 0) {
                // Store bottom level category with its full parent path
                uniqueCategories.add(JSON.stringify({
                    name: categoryParts[categoryParts.length - 1],
                    path: categoryParts.join(' › '),
                    slugPath: categoryParts.map(utils.slugify).join('/')
                }));
            }

            const brandSlug = utils.slugify(p.brand);
            const productSlug = p.slug || p.product_id;

            const imageUrl = p.hero_image
                ? (p.hero_image.startsWith('http') ? p.hero_image : `${CONFIG.siteUrl}generated-site/images/products/${p.product_id}/${p.hero_image}`)
                : `${CONFIG.siteUrl}assets/stc-logos/favicon.png`;

            indexData.push({
                id: String(p.product_id),
                type: 'Products',
                title: String(p.product_name),
                desc: `${p.short_description || p.category_path} ${p.seo_keywords || ''}`.trim(),
                url: `generated-site/brands/${brandSlug}/${categoryParts.map(utils.slugify).join('/')}/products/${productSlug}.html`.replace(/\/+/g, '/'),
                icon: ICONS['Products'],
                tag: String(p.brand),
                imgUrl: imageUrl.replace(/([^:]\/)\/+/g, "$1") // for backward compat/advanced UI
            });
        });

        // Add Unique Brands
        uniqueBrands.forEach((brand, idx) => {
            indexData.push({
                id: `brand_${idx}`,
                type: 'Brands',
                title: brand,
                desc: `View all products from ${brand}`,
                url: `generated-site/brands/${utils.slugify(brand)}/index.html`,
                icon: ICONS['Brands'],
                tag: 'Manufacturer'
            });
        });

        // Add Unique Categories
        uniqueCategories.forEach((catStr, idx) => {
            const cat = JSON.parse(catStr);
            indexData.push({
                id: `cat_${idx}`,
                type: 'Categories', // Renamed from Sub-Categories for clarity
                title: cat.name,
                desc: `Browse ${cat.path}`,
                url: `generated-site/brands/all/${cat.slugPath}/index.html`, // Approximation of standard category path
                icon: ICONS['Categories'],
                tag: 'Category'
            });
        });

        fs.writeFileSync(CONFIG.outputFile, JSON.stringify(indexData, null, 2), 'utf8');
        console.log(`  ✓ globalsearch-index.json created successfully (${indexData.length} total items)`);
    } catch (e) {
        console.error('Search Index Error:', e.message);
    }
}

if (require.main === module) generateSearchIndex();
module.exports = { generateSearchIndex };