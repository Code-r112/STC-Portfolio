document.addEventListener('DOMContentLoaded', () => {
    // 1. Target our inputs and grid containers
    const searchInput = document.getElementById('searchInput');

    // Looks for 'brandGrid' (from products.html) or 'catalogGrid' (from listing page)
    const catalogGrid = document.getElementById('brandGrid') || document.getElementById('catalogGrid');
    const emptyState = document.getElementById('emptyState');

    if (!catalogGrid) return; // Exit if there's no grid on this page

    // 2. Setup Infinite Scroll State
    const BATCH_SIZE = 20; // Number of items to load at a time
    let currentBatchIndex = 0;

    // Extract all cards and their metadata into an array of objects
    // We detach the actual DOM nodes to keep the grid light
    const allCardsData = Array.from(catalogGrid.children)
        .filter(card => card.id !== 'emptyState')
        .map(card => {
            return {
                element: card, // The actual HTML element
                title: (card.getAttribute('data-title') || card.querySelector('h3')?.textContent || card.textContent || '').trim(),
                chipCategories: (card.getAttribute('data-categories') || '').toLowerCase().split(',').map(c => c.trim()).filter(Boolean)
            };
        });

    // Clear the grid initially
    catalogGrid.innerHTML = '';

    // 3. Setup Fuse.js for Fuzzy Search
    let fuse = null;
    if (typeof Fuse !== 'undefined') {
        const fuseOptions = {
            keys: ['title', 'chipCategories'],
            threshold: 0.3, // 0.0 = perfect match, 1.0 = match anything
            ignoreLocation: true
        };
        fuse = new Fuse(allCardsData, fuseOptions);
    } else {
        console.warn('Fuse.js not found. Falling back to strict substring matching.');
    }

    // Filter State
    let activeChipFilter = 'all';
    let filteredData = [...allCardsData]; // Items currently matching filters

    // 4. Render Engine
    const renderNextBatch = () => {
        const start = currentBatchIndex * BATCH_SIZE;
        const end = start + BATCH_SIZE;
        const batch = filteredData.slice(start, end);

        if (batch.length === 0 && currentBatchIndex === 0) {
            // Show empty state if completely empty
            if (emptyState) {
                emptyState.classList.remove('hidden');
                catalogGrid.classList.add('hidden');
            }
            return;
        }

        if (emptyState) {
            emptyState.classList.add('hidden');
            catalogGrid.classList.remove('hidden');
        }

        // Append batch to DOM
        const fragment = document.createDocumentFragment();
        batch.forEach(item => {
            item.element.style.display = ''; // Ensure it's visible
            fragment.appendChild(item.element);
        });

        catalogGrid.appendChild(fragment);
        currentBatchIndex++;
    };

    const resetAndFilter = () => {
        // Reset dom and indices
        catalogGrid.innerHTML = '';
        currentBatchIndex = 0;

        const searchTerm = searchInput ? searchInput.value.trim() : '';

        // Step 1: Search Filtering
        let searchResults = allCardsData;
        if (searchTerm) {
            if (fuse) {
                // Returns [{item: object, refIndex: n}, ...]
                searchResults = fuse.search(searchTerm).map(result => result.item);
            } else {
                // Fallback
                const lowerSearch = searchTerm.toLowerCase();
                searchResults = allCardsData.filter(item => item.title.toLowerCase().includes(lowerSearch));
            }
        }

        // Step 2: Chip Filtering
        filteredData = searchResults.filter(item => {
            if (activeChipFilter === 'all') return true;
            return item.chipCategories.includes(activeChipFilter);
        });

        // Step 3: Trigger first render
        renderNextBatch();
    };

    // 5. Infinite Scroll Observer
    // We add an invisible sentinel div at the end of the grid to trigger loading
    const sentinel = document.createElement('div');
    sentinel.className = 'w-full h-10 col-span-full'; // Span all grid columns

    // Insert it after the grid
    catalogGrid.parentNode.insertBefore(sentinel, catalogGrid.nextSibling);

    const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
            // If the user scrolls to the sentinel and there are more items to render
            if (currentBatchIndex * BATCH_SIZE < filteredData.length) {
                renderNextBatch();
            }
        }
    }, { rootMargin: '0px 0px 400px 0px' }); // Trigger 400px before reaching the bottom

    observer.observe(sentinel);

    // 6. Attach Event Listeners
    if (searchInput) {
        // Debounce search input to prevent lagging while typing
        let searchTimeout;
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(resetAndFilter, 300);
        });
    }

    // Filter chip click handlers
    const filterChips = document.querySelectorAll('.filter-chip');
    filterChips.forEach(chip => {
        chip.addEventListener('click', () => {
            // Update active state visuals
            filterChips.forEach(c => {
                c.classList.remove('active', 'bg-black', 'text-white', 'border-black');
                c.classList.add('border-gray-200');
            });
            chip.classList.add('active', 'bg-black', 'text-white', 'border-black');
            chip.classList.remove('border-gray-200');

            // Apply filter
            activeChipFilter = chip.getAttribute('data-filter');
            resetAndFilter();
        });
    });

    // Global clear function
    window.clearCatalogFilters = () => {
        if (searchInput) searchInput.value = '';
        activeChipFilter = 'all';

        // Reset chip UI
        filterChips.forEach(c => {
            c.classList.remove('active', 'bg-black', 'text-white', 'border-black');
            c.classList.add('border-gray-200');
        });
        const allChip = document.querySelector('.filter-chip[data-filter="all"]');
        if (allChip) {
            allChip.classList.add('active', 'bg-black', 'text-white', 'border-black');
            allChip.classList.remove('border-gray-200');
        }

        resetAndFilter();
    };

    // 7. Initial Render
    resetAndFilter();
});