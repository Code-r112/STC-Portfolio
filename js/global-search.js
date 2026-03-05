/**
 * global-search.js  — Command Palette Global Search
 * Features: Split-panel UI, Keyboard Nav, Fuzzy Ranking, Multi-Category Indexing
 */

'use strict';

(function globalSearch() {
    const MAX_RESULTS_PER_GROUP = 12;
    const DEBOUNCE_MS = 150;

    const metaRoot = document.querySelector('meta[name="site-root"]');
    const ROOT = metaRoot ? metaRoot.content.replace(/\/+$/, '') : '';
    const INDEX_URL = ROOT ? `${ROOT}/search-index.json` : '/search-index.json';

    // State
    let searchIndex = [];
    let isModalOpen = false;
    let currentFilterIndex = 0;
    let selectedResultIndex = 0;
    let currentResults = [];
    let searchQuery = "";
    let debounceTimer = null;

    const CATEGORIES = ['All', 'Products', 'Brands', 'Categories', 'Pages', 'Services', 'Blogs'];

    // DOM Elements
    const overlay = document.getElementById('cmdk-overlay');
    const modal = document.getElementById('cmdk-modal');
    const input = document.getElementById('global-search-input');
    const sidebar = document.getElementById('cmdk-sidebar');
    const hitsContainer = document.getElementById('cmdk-hits');
    const initialView = document.getElementById('cmdk-initial');
    const emptyView = document.getElementById('cmdk-empty');

    // Triggers
    const searchBtn = document.getElementById('header-search-btn');
    const closeBtn = document.getElementById('closeSearchModal');

    if (!input || !overlay || !sidebar || !hitsContainer) return;

    // 1. INITIALIZATION & DATA CACHING
    function init() {
        bindEvents();
    }

    async function fetchIndex() {
        if (searchIndex.length > 0) return; // already loaded

        const CACHE_KEY = 'stc_global_index_v2';
        const TTL_KEY = 'stc_global_index_ttl_v2';
        const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

        try {
            const cachedData = localStorage.getItem(CACHE_KEY);
            const cachedTTL = localStorage.getItem(TTL_KEY);

            if (cachedData && cachedTTL && (Date.now() < parseInt(cachedTTL, 10))) {
                searchIndex = JSON.parse(cachedData);
            } else {
                const res = await fetch(INDEX_URL);
                if (!res.ok) throw new Error('Index fetch failed');
                searchIndex = await res.json();

                localStorage.setItem(CACHE_KEY, JSON.stringify(searchIndex));
                localStorage.setItem(TTL_KEY, (Date.now() + TTL_MS).toString());
            }
            renderSidebar();
        } catch (err) {
            console.error('Command Palette Data Error:', err);
        }
    }

    // 2. RENDERING SIDEBAR
    function renderSidebar() {
        // Calculate counts
        const counts = {};
        CATEGORIES.forEach(cat => counts[cat] = 0);
        counts['All'] = searchIndex.length;

        searchIndex.forEach(item => {
            if (counts[item.type] !== undefined) counts[item.type]++;
        });

        // Generate HTML
        sidebar.innerHTML = CATEGORIES.map((cat, idx) => `
            <div class="filter-item ${idx === currentFilterIndex ? 'is-active' : ''}" data-index="${idx}">
                ${cat}
                <span class="filter-count">${counts[cat] || 0}</span>
            </div>
        `).join('');

        // Bind clicks
        sidebar.querySelectorAll('.filter-item').forEach(el => {
            el.addEventListener('click', () => {
                setFilter(parseInt(el.dataset.index));
                input.focus();
            });
        });
    }

    // 3. SEARCH & RANKING
    function scoreMatch(item, query) {
        const q = query.toLowerCase().trim();
        if (!q) return 0;

        const titleL = item.title.toLowerCase();
        const descL = (item.desc || '').toLowerCase();
        const tagL = (item.tag || '').toLowerCase();

        if (titleL === q) return 100;
        if (titleL.startsWith(q)) return 80;
        if (titleL.includes(q)) return 60;
        if (tagL.includes(q)) return 40;
        if (descL.includes(q)) return 20;

        return 0;
    }

    function escapeHTML(str) {
        if (!str) return '';
        return String(str).replace(/[&<>'"]/g, tag => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        }[tag] || tag));
    }

    function getHighlightedText(text, query) {
        const safeText = escapeHTML(text);
        if (!query) return safeText;
        const safeQuery = escapeHTML(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${safeQuery})`, 'gi');
        return safeText.replace(regex, '<mark>$1</mark>');
    }

    function performSearch() {
        const query = input.value;
        searchQuery = query;
        const activeFilterCat = CATEGORIES[currentFilterIndex];

        let results = searchIndex.filter(item => {
            if (activeFilterCat !== 'All' && item.type !== activeFilterCat) return false;
            if (!query.trim()) return true;
            return scoreMatch(item, query) > 0;
        });

        if (query.trim()) {
            results.sort((a, b) => scoreMatch(b, query) - scoreMatch(a, query));
        }

        const grouped = {};
        results.forEach(res => {
            if (!grouped[res.type]) grouped[res.type] = [];
            if (grouped[res.type].length < MAX_RESULTS_PER_GROUP) {
                grouped[res.type].push(res);
            }
        });

        renderResults(grouped, results.length);
    }

    function renderResults(grouped, totalMatchCount) {
        if (!searchQuery && totalMatchCount === searchIndex.length && CATEGORIES[currentFilterIndex] === 'All') {
            initialView.style.display = 'flex';
            emptyView.style.display = 'none';
            hitsContainer.innerHTML = '';
            currentResults = [];
            return;
        }

        initialView.style.display = 'none';

        if (totalMatchCount === 0) {
            emptyView.style.display = 'flex';
            hitsContainer.innerHTML = '';
            currentResults = [];
            return;
        }

        emptyView.style.display = 'none';
        let html = '';
        let globalIndex = 0;
        currentResults = [];

        CATEGORIES.forEach(cat => {
            if (grouped[cat] && grouped[cat].length > 0) {
                html += `
                    <div class="result-group">
                        <div class="result-group-label">${cat}</div>
                `;

                grouped[cat].forEach(item => {
                    currentResults.push(item);
                    const isSelected = globalIndex === selectedResultIndex;
                    const iconData = item.icon || '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>';
                    const badgeText = escapeHTML(item.tag || item.type);

                    const displayTitle = getHighlightedText(item.title, searchQuery);
                    const displayDesc = getHighlightedText(item.desc || '', searchQuery);

                    // Prefix url with ROOT if not already absolute
                    const finalUrl = item.url.startsWith('http') ? item.url : `${ROOT ? ROOT + '/' : ''}${item.url}`;

                    html += `
                        <a href="${finalUrl}" class="result-item" aria-selected="${isSelected}" data-index="${globalIndex}">
                            <div class="result-icon">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    ${iconData}
                                </svg>
                            </div>
                            <div class="result-content">
                                <div class="result-title">${displayTitle}</div>
                                <div class="result-desc">${displayDesc}</div>
                            </div>
                            <div class="result-badge">${badgeText}</div>
                        </a>
                    `;
                    globalIndex++;
                });
                html += `</div>`;
            }
        });

        hitsContainer.innerHTML = html;

        if (selectedResultIndex >= currentResults.length) {
            selectedResultIndex = Math.max(0, currentResults.length - 1);
        }
        updateSelectionUI();

        hitsContainer.querySelectorAll('.result-item').forEach(el => {
            el.addEventListener('mouseenter', () => {
                selectedResultIndex = parseInt(el.dataset.index);
                updateSelectionUI();
            });
        });
    }

    // 4. NAVIGATION
    function updateSelectionUI() {
        const items = hitsContainer.querySelectorAll('.result-item');
        if (items.length === 0) return;

        items.forEach((item, idx) => {
            const isSelected = idx === selectedResultIndex;
            item.setAttribute('aria-selected', isSelected.toString());

            if (isSelected) {
                const containerRect = hitsContainer.parentElement.getBoundingClientRect();
                const itemRect = item.getBoundingClientRect();

                if (itemRect.bottom > containerRect.bottom) {
                    item.scrollIntoView({ block: "end" });
                } else if (itemRect.top < containerRect.top) {
                    item.scrollIntoView({ block: "start" });
                }
            }
        });
    }

    function setFilter(index) {
        currentFilterIndex = index;
        if (currentFilterIndex >= CATEGORIES.length) currentFilterIndex = 0;
        if (currentFilterIndex < 0) currentFilterIndex = CATEGORIES.length - 1;

        selectedResultIndex = 0;

        sidebar.querySelectorAll('.filter-item').forEach((el, idx) => {
            if (idx === currentFilterIndex) el.classList.add('is-active');
            else el.classList.remove('is-active');
        });

        performSearch();
    }

    // 5. MODAL TOGGLE
    function openModal() {
        isModalOpen = true;
        overlay.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        if (window.lenis && typeof window.lenis.stop === 'function') window.lenis.stop();

        fetchIndex();
        input.value = '';
        selectedResultIndex = 0;
        setFilter(0);
        setTimeout(() => input.focus(), 100);
    }

    function closeModal() {
        isModalOpen = false;
        overlay.classList.remove('is-open');
        document.body.style.overflow = '';
        if (window.lenis && typeof window.lenis.start === 'function') window.lenis.start();
        input.blur();
    }

    // 6. EVENT BINDING
    function bindEvents() {
        if (searchBtn) searchBtn.addEventListener('click', openModal);
        if (closeBtn) closeBtn.addEventListener('click', closeModal);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });

        input.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                selectedResultIndex = 0;
                performSearch();
            }, DEBOUNCE_MS);
        });

        document.querySelectorAll('.hint-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                input.value = chip.dataset.query;
                input.focus();
                selectedResultIndex = 0;
                performSearch();
            });
        });

        document.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                if (isModalOpen) closeModal();
                else openModal();
                return;
            }

            if (!isModalOpen) return;

            switch (e.key) {
                case 'Escape':
                    e.preventDefault();
                    closeModal();
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    if (currentResults.length > 0) {
                        selectedResultIndex = (selectedResultIndex + 1) % currentResults.length;
                        updateSelectionUI();
                    }
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    if (currentResults.length > 0) {
                        selectedResultIndex = (selectedResultIndex - 1 + currentResults.length) % currentResults.length;
                        updateSelectionUI();
                    }
                    break;
                case 'Enter':
                    if (currentResults.length > 0) {
                        const targetUrl = currentResults[selectedResultIndex].url;
                        const finalUrl = targetUrl.startsWith('http') ? targetUrl : `${ROOT ? ROOT + '/' : ''}${targetUrl}`;
                        window.location.href = finalUrl;
                    }
                    break;
                case 'Tab':
                    e.preventDefault();
                    setFilter(currentFilterIndex + (e.shiftKey ? -1 : 1));
                    break;
            }
        });
    }

    init();

})();