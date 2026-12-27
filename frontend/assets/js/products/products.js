/**
 * RonVick Gas - Shop page
 * Loads products from the database (GET /api/products), then filters,
 * sorts and paginates them in the browser.
 */
import {
  apiFetch,
  escapeHtml,
  renderProductCard,
  registerProducts,
  bindProductGrid,
  markWishlistedProducts,
} from "../main.js";

const ITEMS_PER_PAGE = 12;

/** Footer links such as /products/#lpg map to real category names */
const HASH_TO_CATEGORY = {
  lpg: "LPG Cylinders",
  refill: "Refill",
  accessories: "Accessories",
  safety: "Safety Equipment",
};

const $ = (id) => document.getElementById(id);
const grid = $("productsGrid");

const state = {
  all: [],
  filtered: [],
  page: 1,
  sort: "default",
  filters: { categories: [], brands: [], availability: [], ratings: [], min: 0, max: Infinity, search: "" },
  priceBounds: { min: 0, max: 0 },
};

/* ------------------------------ loading ------------------------------ */
async function loadProducts() {
  grid.innerHTML = '<div class="loading-spinner">Loading products...</div>';
  try {
    state.all = await apiFetch("/products", { auth: false });
    registerProducts(state.all);

    const prices = state.all.map((p) => p.price);
    state.priceBounds = { min: prices.length ? Math.min(...prices) : 0, max: prices.length ? Math.max(...prices) : 0 };
    state.filters.min = state.priceBounds.min;
    state.filters.max = state.priceBounds.max;
    setupPriceControls();
    buildFilterLists();
    applyUrlPresets();
    refresh();
  } catch (error) {
    console.error("Error loading products:", error);
    grid.innerHTML = `<p class="error-message">${escapeHtml(error.message)} <button class="btn btn-outline" id="retryLoad">Try again</button></p>`;
    $("retryLoad")?.addEventListener("click", loadProducts);
  }
}

/* ------------------------------ filters UI ------------------------------ */
function checkboxGroup(listEl, allLabel, options) {
  listEl.innerHTML =
    `<li><label class="filter-checkbox"><input type="checkbox" value="all" checked><span class="checkmark"></span>${escapeHtml(allLabel)}</label></li>` +
    options
      .map(
        (o) => `<li>
          <label class="filter-checkbox"><input type="checkbox" value="${escapeHtml(o.value)}"><span class="checkmark"></span>${o.labelHtml ?? escapeHtml(o.label)}</label>
          ${o.count !== undefined ? `<span class="filter-count">(${o.count})</span>` : ""}
        </li>`,
      )
      .join("");

  // "All" and the specific options exclude each other
  const boxes = [...listEl.querySelectorAll("input")];
  const all = boxes[0];
  boxes.forEach((box) =>
    box.addEventListener("change", () => {
      if (box === all && all.checked) boxes.slice(1).forEach((b) => (b.checked = false));
      else if (box !== all && box.checked) all.checked = false;
      if (!boxes.some((b) => b.checked)) all.checked = true;
    }),
  );
}

const checkedValues = (listId) =>
  [...$(listId).querySelectorAll("input:checked")].map((b) => b.value).filter((v) => v !== "all");

function buildFilterLists() {
  const count = (fn) => state.all.filter(fn).length;
  const unique = (key) => [...new Set(state.all.map((p) => p[key]).filter(Boolean))].sort();

  checkboxGroup($("categoryFilter"), "All Categories",
    unique("category").map((c) => ({ value: c, label: c, count: count((p) => p.category === c) })));
  checkboxGroup($("brandFilter"), "All Brands",
    unique("brand").map((b) => ({ value: b, label: b, count: count((p) => p.brand === b) })));
  checkboxGroup($("availabilityFilter"), "All Items", [
    { value: "in_stock", label: "In Stock", count: count((p) => p.inStock) },
    { value: "out_of_stock", label: "Out of Stock", count: count((p) => !p.inStock) },
  ]);

  const stars = (n) => `<span class="rating-stars">${'<i class="fas fa-star"></i>'.repeat(n)}${'<i class="far fa-star"></i>'.repeat(5 - n)}</span> & up`;
  checkboxGroup($("ratingFilter"), "All Ratings", [5, 4, 3].map((n) => ({
    value: String(n), labelHtml: stars(n), count: count((p) => p.rating >= n),
  })));
}

function setupPriceControls() {
  const { min, max } = state.priceBounds;
  const range = $("priceRange");
  [$("minPrice"), $("maxPrice"), range].forEach((el) => { if (el) { el.min = min; el.max = max; } });
  $("minPrice").value = min;
  $("maxPrice").value = max;
  range.value = max;
  range.step = Math.max(1000, Math.round((max - min) / 100 / 1000) * 1000);

  range.addEventListener("input", () => ($("maxPrice").value = range.value));
  $("maxPrice").addEventListener("input", () => (range.value = $("maxPrice").value));
}

/** ?category=Refill, ?search=regulator or #lpg from other pages */
function applyUrlPresets() {
  const params = new URLSearchParams(window.location.search);
  const category = params.get("category") || HASH_TO_CATEGORY[window.location.hash.replace("#", "")];
  if (category) {
    const match = [...$("categoryFilter").querySelectorAll("input")].find((b) => b.value.toLowerCase() === category.toLowerCase());
    if (match) {
      $("categoryFilter").querySelector('input[value="all"]').checked = false;
      match.checked = true;
    }
  }
  if (params.get("search")) $("searchInput").value = params.get("search");
  readFilters();
}

function readFilters() {
  const f = state.filters;
  f.categories = checkedValues("categoryFilter");
  f.brands = checkedValues("brandFilter");
  f.availability = checkedValues("availabilityFilter");
  f.ratings = checkedValues("ratingFilter").map(Number);
  f.min = Number($("minPrice").value) || 0;
  f.max = Number($("maxPrice").value) || Infinity;
  f.search = $("searchInput").value.trim().toLowerCase();
}

/* ------------------------------ filter / sort / render ------------------------------ */
function filterProducts() {
  const f = state.filters;
  state.filtered = state.all.filter((p) => {
    if (f.categories.length && !f.categories.includes(p.category)) return false;
    if (f.brands.length && !f.brands.includes(p.brand)) return false;
    if (p.price < f.min || p.price > f.max) return false;
    if (f.availability.length === 1) {
      if (f.availability[0] === "in_stock" && !p.inStock) return false;
      if (f.availability[0] === "out_of_stock" && p.inStock) return false;
    }
    if (f.ratings.length && p.rating < Math.min(...f.ratings)) return false;
    if (f.search && !`${p.name} ${p.category} ${p.brand}`.toLowerCase().includes(f.search)) return false;
    return true;
  });
}

const SORTERS = {
  default: (a, b) => a.id - b.id,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price,
  popular: (a, b) => b.reviews - a.reviews,
  rating: (a, b) => b.rating - a.rating,
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
};

function refresh() {
  filterProducts();
  state.filtered.sort(SORTERS[state.sort] || SORTERS.default);
  const pages = Math.max(1, Math.ceil(state.filtered.length / ITEMS_PER_PAGE));
  state.page = Math.min(state.page, pages);
  render();
}

function render() {
  const total = state.filtered.length;
  const start = (state.page - 1) * ITEMS_PER_PAGE;
  const pageItems = state.filtered.slice(start, start + ITEMS_PER_PAGE);

  $("totalProducts").textContent = total;
  $("showingStart").textContent = total ? start + 1 : 0;
  $("showingEnd").textContent = start + pageItems.length;

  grid.innerHTML = total
    ? pageItems.map(renderProductCard).join("")
    : '<p class="no-products">No products match your filters. Try resetting them.</p>';
  markWishlistedProducts(grid);
  renderPagination(Math.ceil(total / ITEMS_PER_PAGE));
}

function renderPagination(pages) {
  const el = $("pagination");
  if (pages <= 1) { el.innerHTML = ""; return; }
  const btn = (label, page, { active = false, disabled = false } = {}) =>
    `<button class="page-btn${active ? " active" : ""}${disabled ? " disabled" : ""}" data-page="${page}" ${disabled ? "disabled" : ""}>${label}</button>`;
  let html = btn('<i class="fas fa-chevron-left"></i>', state.page - 1, { disabled: state.page === 1 });
  for (let i = 1; i <= pages; i++) html += btn(i, i, { active: i === state.page });
  html += btn('<i class="fas fa-chevron-right"></i>', state.page + 1, { disabled: state.page === pages });
  el.innerHTML = html;
}

/* ------------------------------ events ------------------------------ */
function closeSidebar() {
  $("productsSidebar")?.classList.remove("active");
  document.body.style.overflow = "";
}

function bindEvents() {
  bindProductGrid(grid, { cardClick: "detail" });

  $("pagination").addEventListener("click", (e) => {
    const btn = e.target.closest(".page-btn");
    if (!btn || btn.disabled) return;
    state.page = Number(btn.dataset.page);
    render();
    grid.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("applyFilters").addEventListener("click", () => { readFilters(); state.page = 1; refresh(); closeSidebar(); });

  $("resetFilters").addEventListener("click", () => {
    buildFilterLists();
    setupPriceControls();
    $("searchInput").value = "";
    state.sort = "default";
    $("sortSelect").value = "default";
    readFilters();
    state.page = 1;
    refresh();
    closeSidebar();
  });

  const search = () => { readFilters(); state.page = 1; refresh(); };
  $("searchBtn").addEventListener("click", search);
  $("searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") search(); });

  $("sortSelect").addEventListener("change", (e) => { state.sort = e.target.value; state.page = 1; refresh(); });

  document.querySelectorAll(".view-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".view-btn").forEach((b) => b.classList.toggle("active", b === btn));
      grid.classList.toggle("list-view", btn.dataset.view === "list");
    }),
  );

  $("filterToggle")?.addEventListener("click", () => {
    $("productsSidebar").classList.add("active");
    document.body.style.overflow = "hidden";
  });
  $("sidebarClose")?.addEventListener("click", closeSidebar);

  // Collapsible filter sections
  document.querySelectorAll(".filter-title").forEach((title) =>
    title.addEventListener("click", () => title.parentElement.classList.toggle("collapsed")),
  );
}

bindEvents();
loadProducts();
