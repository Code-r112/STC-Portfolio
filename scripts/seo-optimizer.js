/**
 * seo-optimizer.js
 * Generates valid Schema.org JSON-LD for Google Rich Snippets.
 * Optimized for B2B/Industrial: Supports MPN, SKU, Condition, and Availability.
 */

const fs = require('fs');
const path = require('path');

/**
 * Builds the Product JSON-LD schema.
 * Respects the 'show_price' flag to prevent leaking hidden prices to Google.
 */
function buildProductJsonLd(product, brand, absoluteImageUrl, siteUrl) {
    if (!product || !product.product_name) return '';

    const description = product.seo_description
        ? String(product.seo_description).trim()
        : (product.short_description
            ? String(product.short_description).trim()
            : `${product.product_name} by ${brand.name}`);

    const schema = {
        "@context": "https://schema.org/",
        "@type": "Product",
        "name": String(product.product_name).trim(),
        "image": absoluteImageUrl || `${siteUrl}assets/stc-logos/favicon.png`,
        "description": description,
        "sku": product.sku ? String(product.sku).trim() : String(product.product_id || '').trim(),
        "mpn": product.mpn ? String(product.mpn).trim() : String(product.product_id || '').trim(),
        "brand": {
            "@type": "Brand",
            "name": String(brand.name || product.brand || '').trim()
        }
    };

    const rawPrice = parseFloat(product.price);
    const showPrice = String(product.show_price || '').trim().toLowerCase();

    if (showPrice === 'yes' && !isNaN(rawPrice) && rawPrice > 0) {
        const productSlug = (String(product.slug || '').trim()) || product.product_id;
        const brandSlug = String(brand.slug || '').trim();
        const categoryPath = product.category_path ? String(product.category_path) : '';
        const catSlugs = categoryPath.split('>').map(c => c.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')).filter(Boolean);
        const absoluteProductUrl = `${siteUrl}generated-site/brands/${brandSlug}/${catSlugs.join('/')}/products/${productSlug}.html`.replace(/([^:]\/)\/+/g, "$1");

        let conditionUrl = "https://schema.org/NewCondition";
        if (product.condition) {
            const cond = String(product.condition).toLowerCase().replace(/[^a-z]/g, '');
            if (cond.includes('refurbished')) conditionUrl = "https://schema.org/RefurbishedCondition";
            else if (cond.includes('used')) conditionUrl = "https://schema.org/UsedCondition";
        }

        let availabilityUrl = "https://schema.org/InStock";
        if (product.availability) {
            const avail = String(product.availability).toLowerCase().replace(/[^a-z]/g, '');
            if (avail.includes('outofstock') || avail.includes('out')) availabilityUrl = "https://schema.org/OutOfStock";
            else if (avail.includes('backorder')) availabilityUrl = "https://schema.org/BackOrder";
        }

        schema.offers = {
            "@type": "Offer",
            "url": absoluteProductUrl,
            "priceCurrency": "USD",
            "price": rawPrice.toFixed(2),
            "itemCondition": conditionUrl,
            "availability": availabilityUrl
        };
    }

    return `<script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n</script>`;
}

function injectProductJsonLd(htmlTemplate, product, brand, absoluteImageUrl, siteUrl) {
    const jsonLdBlock = buildProductJsonLd(product, brand, absoluteImageUrl, siteUrl);
    return htmlTemplate.replace('{{JSONLD_PRODUCT}}', jsonLdBlock || '');
}

function buildProductBreadcrumbBlock(product, brand, categorySlugs, categoryLevels, productSlug, siteUrl) {
    if (!brand || !brand.name) return '';
    const itemListElement = [];
    let position = 1;

    itemListElement.push({ "@type": "ListItem", "position": position++, "name": "Home", "item": siteUrl });
    const brandSlug = String(brand.slug || '').trim();
    itemListElement.push({ "@type": "ListItem", "position": position++, "name": brand.name, "item": `${siteUrl}generated-site/brands/${brandSlug}/index.html` });

    let currentPath = `generated-site/brands/${brandSlug}`;
    categorySlugs.forEach((slug, index) => {
        currentPath += `/${slug}`;
        itemListElement.push({ "@type": "ListItem", "position": position++, "name": categoryLevels[index], "item": `${siteUrl}${currentPath}/index.html` });
    });

    itemListElement.push({ "@type": "ListItem", "position": position++, "name": product.product_name, "item": `${siteUrl}${currentPath}/products/${productSlug}.html` });

    return `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": itemListElement }, null, 2)}\n</script>`;
}

function injectHomepageFaq(indexPath, faqConfigPath) {
    if (!fs.existsSync(indexPath) || !fs.existsSync(faqConfigPath)) return;
    try {
        const faqData = JSON.parse(fs.readFileSync(faqConfigPath, 'utf8'));
        if (!faqData.faqs || faqData.faqs.length === 0) return;
        const schema = { "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faqData.faqs.map(f => ({ "@type": "Question", "name": f.question, "acceptedAnswer": { "@type": "Answer", "text": f.answer } })) };
        let html = fs.readFileSync(indexPath, 'utf8').replace(/<!-- Dynamic FAQ Schema -->[\s\S]*?<\/script>\n/g, '');
        html = html.replace('</head>', `\n<!-- Dynamic FAQ Schema -->\n<script type="application/ld+json" id="faq-schema">\n${JSON.stringify(schema, null, 2)}\n</script>\n</head>`);
        fs.writeFileSync(indexPath, html, 'utf8');
    } catch (e) { console.error('FAQ Schema Error:', e.message); }
}

module.exports = { buildProductJsonLd, injectProductJsonLd, buildProductBreadcrumbBlock, injectHomepageFaq };