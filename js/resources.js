import { db } from './firebase-config.js';
import { collection, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { handleAction, initEmailVerification } from '../js/email_verification.js';
// Import Sanitizer
import { Sanitizer } from '../scripts/utils/sanitizer.js';

// Initialize Email Logic from Module
initEmailVerification();

// Expose handleAction globally for onclick events in generated HTML
window.handleAction = handleAction;

window.clearResourceFilters = function () {
    if (searchInput) searchInput.value = '';
    searchTerm = '';
    selectedCategory = "All";

    // Reset custom dropdown visual state
    if (selectedCategoryText) selectedCategoryText.textContent = "All Categories";

    renderAll();
};

let allResources = [];
let searchTerm = "";
let selectedCategory = "All";

const mainContainer = document.getElementById('resource-container');
const searchInput = document.getElementById('resource-local-search');
const customDropdownCtx = document.getElementById('categoryDropdownCtx');
const customDropdownMenu = document.getElementById('categoryDropdownMenu');
const customDropdownIcon = document.getElementById('categoryDropdownIcon');
const categoryList = document.getElementById('categoryList');
const selectedCategoryText = document.getElementById('selected-category-text');

// Custom Dropdown Logic
if (customDropdownCtx && customDropdownMenu) {
    // Toggle Menu
    customDropdownCtx.addEventListener('click', (e) => {
        e.stopPropagation(); // prevent document click from firing immediately
        const isOpen = !customDropdownMenu.classList.contains('pointer-events-none');
        if (isOpen) {
            closeDropdown();
        } else {
            openDropdown();
        }
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!customDropdownCtx.contains(e.target) && !customDropdownMenu.contains(e.target)) {
            closeDropdown();
        }
    });

    // Handle Item Selection (Event Delegation)
    if (categoryList) {
        categoryList.addEventListener('click', (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;

            selectedCategory = btn.getAttribute('data-value');
            selectedCategoryText.textContent = btn.textContent.trim();
            closeDropdown();
            renderAll();
        });
    }
}

function openDropdown() {
    if (!customDropdownMenu) return;
    customDropdownMenu.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
    if (customDropdownIcon) customDropdownIcon.classList.add('rotate-180');
}

function closeDropdown() {
    if (!customDropdownMenu) return;
    customDropdownMenu.classList.add('opacity-0', 'scale-95', 'pointer-events-none');
    if (customDropdownIcon) customDropdownIcon.classList.remove('rotate-180');
}

if (searchInput) {
    let timeout = null;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(timeout);
        searchTerm = e.target.value.toLowerCase();
        timeout = setTimeout(() => renderAll(), 300);
    });
}

// ================= FIREBASE LISTENER =================
const q = query(collection(db, "resources"), orderBy("createdAt", "desc"));

onSnapshot(q, (snapshot) => {
    allResources = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    }));

    // Extract unique categories for the dropdown
    const categories = ["All", ...new Set(allResources.map(r => r.cat || r.category || "Uncategorized"))];
    updateDropdownUI(categories);

    renderAll();
});

function updateDropdownUI(categories) {
    if (!categoryList) return;

    categoryList.innerHTML = categories.map(cat => {
        const val = Sanitizer.escapeHTML(cat);
        const displayName = val === "All" ? "All Categories" : val;
        // Add an active/checked state icon placeholder or specific styling if desired
        return `
            <li>
                <button type="button" class="w-full text-left px-5 py-2.5 hover:bg-gray-50 hover:text-blue-600 transition-colors font-medium text-gray-700" data-value="${val}">
                    ${displayName}
                </button>
            </li>
        `;
    }).join('');

    // Ensure the previously selected category stays selected if it still exists
    if (!categories.includes(selectedCategory)) {
        selectedCategory = "All";
    }

    // Update label text
    const displayCat = selectedCategory === "All" ? "All Categories" : selectedCategory;
    if (selectedCategoryText) {
        selectedCategoryText.textContent = Sanitizer.escapeHTML(displayCat);
    }
}

function renderAll() {
    if (!mainContainer) return;
    mainContainer.innerHTML = "";

    // 1. Filter Data
    let filtered = allResources.filter(r => {
        const title = (r.title || "").toLowerCase();
        const desc = (r.desc || r.description || "").toLowerCase();
        const cat = r.cat || r.category || "Uncategorized";
        const catLower = cat.toLowerCase();

        // Match search term against Title, Description, and Category
        const matchesSearch = title.includes(searchTerm) || desc.includes(searchTerm) || catLower.includes(searchTerm);
        const matchesCat = selectedCategory === "All" || cat === selectedCategory;

        return matchesSearch && matchesCat;
    });

    if (filtered.length === 0) {
        mainContainer.innerHTML = `
            <div class="text-center py-20 px-6 sm:px-12 bg-gray-50/50 rounded-2xl border border-gray-100 flex flex-col items-center justify-center min-h-[400px]">
                <div class="relative w-24 h-24 mb-6">
                    <div class="absolute inset-0 bg-blue-100 rounded-full animate-ping opacity-20"></div>
                    <div class="relative w-full h-full bg-white rounded-full shadow-sm border border-gray-100 flex items-center justify-center animate-float">
                        <i class="fas fa-search text-3xl text-blue-500"></i>
                    </div>
                </div>
                <h3 class="text-2xl font-bold mb-3 text-gray-900">No resources found</h3>
                <p class="text-gray-500 mb-8 max-w-md mx-auto leading-relaxed">We couldn't find any documents matching your current search or category filter. Try adjusting your constraints.</p>
                <button onclick="clearResourceFilters()"
                    class="inline-flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-6 py-3 rounded-full text-sm font-bold uppercase tracking-widest hover:border-gray-900 hover:text-gray-900 transition-all shadow-sm">
                    <i class="fas fa-undo pb-[1px]"></i> Clear Filters
                </button>
            </div>
        `;
        return;
    }

    // 2. Group by Category
    const grouped = {};
    filtered.forEach(item => {
        const c = item.cat || item.category || "Uncategorized";
        if (!grouped[c]) grouped[c] = [];
        grouped[c].push(item);
    });

    // 3. Render Groups
    Object.keys(grouped).forEach(catName => {
        const groupItems = grouped[catName];
        const section = document.createElement('div');
        section.className = "mb-12";

        const safeCatName = Sanitizer.escapeHTML(catName);

        section.innerHTML = `
            <h2 class="category-title text-2xl font-bold mb-6 text-black border-l-4 border-blue-500 pl-4">${safeCatName}</h2>
            <div class="overflow-hidden rounded-xl border border-gray-100 shadow-sm bg-white">
                <table class="w-full text-left border-collapse">
                    <tbody>
                        ${groupItems.map(item => {
            // Sanitize display text
            const safeTitle = Sanitizer.escapeHTML(item.title || "Untitled Document");
            const safeDesc = Sanitizer.escapeHTML(item.desc || item.description || "No description available.");
            // Validate URL protocol
            const safeLink = Sanitizer.sanitizeUrl(item.link || "#");

            // Escape single quotes for the onclick handler string
            const jsSafeTitle = (item.title || "").replace(/'/g, "\\'");

            return `
                            <tr class="group hover:bg-gray-50 transition-colors border-b last:border-b-0 border-gray-100">
                                <td class="p-6 cursor-pointer" onclick="handleAction('download', '${jsSafeTitle}', '${safeLink}')">
                                    <div>
                                        <h3 class="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition-colors flex items-center gap-3 mb-2">
                                            <i class="fas fa-file-alt text-blue-500"></i>
                                            ${safeTitle}
                                        </h3>
                                        <!-- Added line-clamp-2 to limit description height to max two lines -->
                                        <p class="text-sm text-gray-500 font-light leading-relaxed pl-7 max-w-2xl line-clamp-2">
                                            ${safeDesc}
                                        </p>
                                    </div>
                                </td>
                            </tr>
                        `}).join('')}
                    </tbody>
                </table>
            </div>
        `;
        mainContainer.appendChild(section);
    });
}