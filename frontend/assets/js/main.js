/**
 * RonVick Gas - Main JavaScript (single shared file for ALL pages)
 *
 * Sections
 *  1. Config & helpers
 *  2. API client
 *  3. Cart
 *  4. Wishlist
 *  5. Authentication
 *  6. Modals
 *  7. Shared UI (mobile nav, dropdown, newsletter, header, bottom nav)
 *  8. Product cards, homepage sliders, quick view
 *  9. Bootstrap
 *
 * Every feature checks that its elements exist, so it is safe to load
 * this one file on every page.
 */

/* ==========================================================================
   1. CONFIG & HELPERS
   ========================================================================== */

import { PRODUCTION_API_URL } from "./config.js";

const IS_LOCAL = ["localhost", "127.0.0.1"].includes(window.location.hostname);

/**
 * Where the API lives.
 *  - Normal case: the Node server also serves the website, so "/api" just works
 *    (open http://localhost:5000 while developing).
 *  - If you open the pages with a separate dev server (Live Server on :5500, Vite...),
 *    the API is assumed at http://localhost:5000/api.
 *  - To host the API on a different domain (Netlify + Render, say), set
 *    PRODUCTION_API_URL in assets/js/config.js. A <meta name="api-base"> tag overrides it.
 */
const DEV_STATIC_PORTS = ["5500", "5501", "5173", "4173", "3000", "8000", "8080"];
const metaApiBase = document.querySelector('meta[name="api-base"]')?.content;

export const API_BASE_URL = (
  metaApiBase ||
  (IS_LOCAL
    ? DEV_STATIC_PORTS.includes(window.location.port)
      ? "http://localhost:5000/api"
      : "/api"
    : PRODUCTION_API_URL || "/api")
).replace(/\/+$/, "");

const CART_STORAGE_KEY = "ronvick_cart";
const AUTH_TOKEN_KEY = "authToken";
const AUTH_USER_KEY = "authUser";
const PLACEHOLDER_IMG = "/assets/images/placeholder.svg";

const $ = (id) => document.getElementById(id);

export const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const formatPrice = (amount) => `UGX ${Number(amount || 0).toLocaleString()}`;

export const countItems = (items) =>
  items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

/** Lightweight toast notification (self-styled, no CSS needed). */
export function showToast(message, type = "success") {
  let box = $("toastContainer");
  if (!box) {
    box = document.createElement("div");
    box.id = "toastContainer";
    Object.assign(box.style, {
      position: "fixed",
      top: "20px",
      right: "20px",
      zIndex: "5000",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      maxWidth: "calc(100vw - 40px)",
    });
    document.body.appendChild(box);
  }

  const toast = document.createElement("div");
  toast.textContent = message;
  toast.setAttribute("role", "status");
  Object.assign(toast.style, {
    padding: "12px 18px",
    borderRadius: "6px",
    color: "#fff",
    fontSize: "14px",
    boxShadow: "0 5px 15px rgba(0,0,0,0.2)",
    background: type === "error" ? "#e74c3c" : "#2ecc71",
    transition: "opacity 0.3s ease",
  });
  box.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/* ==========================================================================
   2. API CLIENT
   ========================================================================== */

export const getToken = () => localStorage.getItem(AUTH_TOKEN_KEY);

function clearSession() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

/**
 * Single place for fetch + auth header + error handling.
 * Throws an Error (with .status) for any non-2xx response.
 */
export async function apiFetch(path, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const networkError = new Error("Cannot reach the server. Check your connection and try again.");
    networkError.network = true;
    throw networkError;
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      /* response had no JSON body */
    }
    // Expired / invalid token: drop the session so the UI recovers
    if (auth && token && response.status === 401) {
      clearSession();
      updateAuthUI();
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.status === 204 ? null : response.json();
}

/* ==========================================================================
   3. CART
   ========================================================================== */

export function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function setCartBadge(total) {
  document.querySelectorAll(".cart-count").forEach((el) => {
    el.textContent = total;
  });
}

const notifyCartChanged = () => window.dispatchEvent(new Event("cartUpdated"));
/** Fired after login / signup so pages can reload their data. */
const notifyAuthChanged = () => window.dispatchEvent(new Event("authChanged"));

/** Local (guest) cart: save + update badge + notify. */
export function saveCart(cart) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  setCartBadge(countItems(cart));
  notifyCartChanged();
}

/** Refresh the cart badge from the right source (server if logged in). */
export async function updateCartCount() {
  if (isLoggedIn()) {
    try {
      setCartBadge(countItems(await apiFetch("/cart")));
      return;
    } catch (error) {
      console.error("Could not load server cart count:", error);
    }
  }
  setCartBadge(countItems(getCart()));
}

/**
 * Cart items from the right source: the server cart when logged in,
 * otherwise the local cart. Note the shapes differ: server rows use
 * `product_id` (and `id` is the cart-row id), local items use `id`.
 */
export async function getCartItems() {
  if (isLoggedIn()) {
    try {
      return await apiFetch("/cart");
    } catch (error) {
      console.error("Could not load server cart:", error);
    }
  }
  return getCart();
}

async function findServerCartItem(productId) {
  const items = await apiFetch("/cart");
  return items.find((item) => String(item.product_id) === String(productId));
}

/** After a server cart change: update badge and tell the page. */
async function afterServerCartChange() {
  const cart = await apiFetch("/cart");
  setCartBadge(countItems(cart));
  notifyCartChanged();
  return cart;
}

function addToLocalCart(product, quantity) {
  const cart = getCart();
  const existing = cart.find((item) => String(item.id) === String(product.id));
  if (existing) existing.quantity += quantity;
  else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      quantity,
    });
  }
  saveCart(cart);
  return cart;
}

export async function addToCart(product) {
  const quantity = Number(product.quantity) || 1;

  if (isLoggedIn()) {
    // Logged-in carts live in the database. Real errors (out of stock, offline...)
    // are thrown so the page can tell the customer, instead of hiding them.
    const serverCart = await apiFetch("/cart", {
      method: "POST",
      body: { productId: product.id, quantity },
    });
    setCartBadge(countItems(serverCart));
    notifyCartChanged();
    return serverCart;
  }
  return addToLocalCart(product, quantity);
}

export async function removeFromCart(productId) {
  if (isLoggedIn()) {
    try {
      const item = await findServerCartItem(productId);
      if (item) {
        await apiFetch(`/cart/${item.id}`, { method: "DELETE" });
        return await afterServerCartChange();
      }
    } catch (error) {
      console.error("Error removing from server cart:", error);
    }
    return undefined;
  }
  const cart = getCart().filter(
    (item) => String(item.id) !== String(productId),
  );
  saveCart(cart);
  return cart;
}

export async function updateCartItemQuantity(productId, quantity) {
  if (quantity <= 0) return removeFromCart(productId);

  if (isLoggedIn()) {
    try {
      const item = await findServerCartItem(productId);
      if (item) {
        await apiFetch(`/cart/${item.id}`, {
          method: "PUT",
          body: { quantity },
        });
        return await afterServerCartChange();
      }
    } catch (error) {
      console.error("Error updating server cart:", error);
    }
    return undefined;
  }

  const cart = getCart();
  const item = cart.find((i) => String(i.id) === String(productId));
  if (item) {
    item.quantity = quantity;
    saveCart(cart);
  }
  return cart;
}

export async function clearCart() {
  if (isLoggedIn()) {
    try {
      const items = await apiFetch("/cart");
      await Promise.all(
        items.map((item) => apiFetch(`/cart/${item.id}`, { method: "DELETE" })),
      );
      setCartBadge(0);
      notifyCartChanged();
    } catch (error) {
      console.error("Error clearing server cart:", error);
    }
    return;
  }
  localStorage.removeItem(CART_STORAGE_KEY);
  setCartBadge(0);
  notifyCartChanged();
}

/** Merge the guest cart into the user's server cart right after login. */
async function syncCartToServer() {
  const localCart = getCart();
  if (!isLoggedIn() || localCart.length === 0) return;

  try {
    await apiFetch("/cart/merge", {
      method: "POST",
      body: {
        guestCart: localCart.map(({ id, quantity }) => ({ id, quantity })),
      },
    });
    localStorage.removeItem(CART_STORAGE_KEY);
  } catch (error) {
    console.error("Failed to sync cart:", error);
  }
}

/* ==========================================================================
   4. WISHLIST
   ========================================================================== */

export async function getWishlist() {
  if (!isLoggedIn()) return [];
  try {
    return await apiFetch("/wishlist");
  } catch (error) {
    console.error("Error fetching wishlist:", error);
    return [];
  }
}

export async function addToWishlist(productId) {
  if (!isLoggedIn()) {
    openAuthModal();
    return { success: false };
  }
  try {
    const wishlist = await apiFetch("/wishlist", {
      method: "POST",
      body: { productId },
    });
    return { success: true, wishlist, action: "add" };
  } catch (error) {
    console.error("Error adding to wishlist:", error);
    showToast("Failed to add to wishlist", "error");
    return { success: false };
  }
}

export async function removeFromWishlist(productId) {
  if (!isLoggedIn()) return { success: false };
  try {
    const wishlist = await apiFetch(`/wishlist/${productId}`, {
      method: "DELETE",
    });
    return { success: true, wishlist, action: "remove" };
  } catch (error) {
    console.error("Error removing from wishlist:", error);
    showToast("Failed to remove from wishlist", "error");
    return { success: false };
  }
}

export async function toggleWishlist(productId) {
  if (!isLoggedIn()) return addToWishlist(productId); // opens login modal
  const wishlist = await getWishlist();
  const exists = wishlist.some(
    (item) => String(item.product_id) === String(productId),
  );
  return exists ? removeFromWishlist(productId) : addToWishlist(productId);
}

/* ==========================================================================
   5. AUTHENTICATION
   ========================================================================== */

export const isLoggedIn = () => !!getToken();

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_USER_KEY));
  } catch {
    return null;
  }
}

async function authenticate(path, payload) {
  const data = await apiFetch(path, {
    method: "POST",
    body: payload,
    auth: false,
  });
  localStorage.setItem(AUTH_TOKEN_KEY, data.token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
  await syncCartToServer();
  updateAuthUI();
  await updateCartCount();
  notifyAuthChanged();
  return data.user;
}

/** Re-checks the saved login with the server: refreshes the role, drops expired logins. */
export async function refreshSession() {
  if (!isLoggedIn()) return null;
  try {
    const { user } = await apiFetch("/auth/me");
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    updateAuthUI();
    return user;
  } catch (error) {
    // apiFetch already cleared the stale login on a 401
    if (error.status === 401) showToast("Your session expired. Please log in again.", "error");
    return null;
  }
}

export async function login(email, password) {
  try {
    const user = await authenticate("/auth/login", { email, password });
    return { success: true, user };
  } catch (error) {
    console.error("Login error:", error);
    return { success: false, error: error.message };
  }
}

export async function signup(name, email, password) {
  try {
    const user = await authenticate("/auth/register", {
      name,
      email,
      password,
    });
    return { success: true, user };
  } catch (error) {
    console.error("Signup error:", error);
    return { success: false, error: error.message };
  }
}

export function logout() {
  clearSession();
  updateAuthUI();
  window.location.href = "/";
}

export function updateAuthUI() {
  const user = isLoggedIn() ? getUser() : null;
  const show = (el, display) => el && (el.style.display = display);

  const userDisplay = $("userDisplay");
  if (userDisplay) {
    userDisplay.textContent = user
      ? `Hi, ${(user.name || "there").split(" ")[0]}`
      : "";
  }
  show($("logoutBtn"), user ? "inline-block" : "none");
  show($("loginLink"), user ? "none" : "inline-block");
  show($("adminDashboardLink"), user?.role === "admin" ? "block" : "none");

  const header = $("dropdownHeader");
  if (header) header.textContent = user?.name || "Account";
}

/* ==========================================================================
   6. MODALS
   ========================================================================== */

export function openModal(modal) {
  if (!modal) return;
  modal.classList.add("active");
  document.body.style.overflow = "hidden";
}

export function closeModal(modal) {
  if (!modal) return;
  modal.classList.remove("active");
  // Only unlock scrolling if nothing else is holding it
  if (!document.querySelector(".modal.active, .nav-links.active")) {
    document.body.style.overflow = "";
  }
}

export const openAuthModal = () => openModal($("authModal"));

function initModals() {
  // One delegated handler for every modal: close button + backdrop click
  document.addEventListener("click", (e) => {
    const closeBtn = e.target.closest(".modal-close");
    if (closeBtn) {
      closeModal(closeBtn.closest(".modal"));
      return;
    }
    if (e.target.classList?.contains("modal")) closeModal(e.target);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal.active").forEach(closeModal);
    }
  });
}

function initAuthModal() {
  const authModal = $("authModal");
  if (!authModal) return;

  const tabs = { login: $("loginTab"), signup: $("signupTab") };
  const forms = { login: $("loginForm"), signup: $("signupForm") };

  const switchTab = (name) => {
    Object.entries(tabs).forEach(([key, tab]) =>
      tab?.classList.toggle("active", key === name),
    );
    Object.entries(forms).forEach(([key, form]) =>
      form?.classList.toggle("active", key === name),
    );
  };

  tabs.login?.addEventListener("click", () => switchTab("login"));
  tabs.signup?.addEventListener("click", () => switchTab("signup"));

  /** Run an auth action with a disabled submit button and toast on error. */
  const handleSubmit = (form, action, errorPrefix) => {
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      const result = await action();
      if (submitBtn) submitBtn.disabled = false;

      if (result?.success) {
        form.reset();
        closeModal(authModal);
        showToast("Welcome to RonVick Gas!");
      } else if (result) {
        showToast(`${errorPrefix}: ${result.error}`, "error");
      }
    });
  };

  handleSubmit(
    forms.login,
    () => login($("loginEmail").value.trim(), $("loginPassword").value),
    "Login failed",
  );

  handleSubmit(
    forms.signup,
    async () => {
      const name = $("signupName").value.trim();
      const email = $("signupEmail").value.trim();
      const password = $("signupPassword").value;
      const confirm = $("signupConfirmPassword").value;

      if (password.length < 8) {
        showToast("Password must be at least 8 characters", "error");
        return null;
      }
      if (password !== confirm) {
        showToast("Passwords do not match", "error");
        return null;
      }
      return signup(name, email, password);
    },
    "Signup failed",
  );

  $("loginLink")?.addEventListener("click", (e) => {
    e.preventDefault();
    openAuthModal();
  });
}

/* ==========================================================================
   7. SHARED UI
   ========================================================================== */

function initMobileNav() {
  const hamburger = $("hamburger");
  const navLinks = $("navLinks");
  if (!hamburger || !navLinks) return;

  const open = () => {
    navLinks.classList.add("active");
    document.body.style.overflow = "hidden";
  };
  const close = () => {
    navLinks.classList.remove("active");
    if (!document.querySelector(".modal.active")) {
      document.body.style.overflow = "";
    }
  };

  hamburger.addEventListener("click", open);
  $("navClose")?.addEventListener("click", close);
  navLinks.addEventListener("click", (e) => {
    if (e.target.closest("a")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}

/**
 * Account dropdown (desktop) and account button (mobile bottom bar).
 * Uses ONE delegated listener, so it survives re-renders and can never be
 * attached twice.
 */
function initUserDropdown() {
  const dropdown = $("userDropdown");

  document.addEventListener("click", (e) => {
    // Desktop user icon: toggle dropdown
    if (e.target.closest("#userIcon")) {
      e.preventDefault();
      dropdown?.classList.toggle("active");
      return;
    }

    // Mobile bottom-bar account button
    if (e.target.closest("#mobileUserIcon")) {
      e.preventDefault();
      if (isLoggedIn()) window.location.href = "/my-profile/";
      else openAuthModal();
      return;
    }

    // Logout buttons (top bar + dropdown)
    if (e.target.closest("#dropdownLogout, #logoutBtn")) {
      e.preventDefault();
      logout();
      return;
    }

    // Click anywhere else closes the dropdown
    if (dropdown && !dropdown.contains(e.target)) {
      dropdown.classList.remove("active");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") dropdown?.classList.remove("active");
  });
}

function initNewsletter() {
  const form = $("newsletterForm");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('[type="submit"]');
    const email = form.querySelector('input[type="email"]').value.trim();
    if (submitBtn) submitBtn.disabled = true;

    try {
      await apiFetch("/newsletter/subscribe", {
        method: "POST",
        body: { email },
        auth: false,
      });
      showToast("Thank you for subscribing!");
      form.reset();
    } catch (error) {
      showToast(
        error.message || "Subscription failed. Please try again.",
        "error",
      );
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function initStickyHeader() {
  const header = document.querySelector(".header");
  if (!header) return;
  const update = () => header.classList.toggle("sticky", window.scrollY > 50);
  window.addEventListener("scroll", update, { passive: true });
  update();
}

function setActiveMobileNav() {
  const normalize = (path) =>
    path.replace(/index\.html$/, "").replace(/\/+$/, "") || "/";
  const current = normalize(window.location.pathname);

  document.querySelectorAll(".mobile-nav-item").forEach((item) => {
    item.classList.remove("active");
    const href = item.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("tel:")) return;

    const target = normalize(new URL(href, window.location.href).pathname);
    const isActive =
      target === current ||
      (target !== "/" && current.startsWith(`${target}/`));
    item.classList.toggle("active", isActive);
  });
}

/* ==========================================================================
   8. HOMEPAGE
   ========================================================================== */

/** Reusable auto-playing slider (used by hero and testimonials). */
function createSlider({ items, dots = [], prev, next, interval, hoverTarget }) {
  if (!items.length) return;

  let current = Math.max(
    0,
    items.findIndex((el) => el.classList.contains("active")),
  );
  let timer = null;

  const show = (index) => {
    current = (index + items.length) % items.length;
    items.forEach((el, i) => el.classList.toggle("active", i === current));
    dots.forEach((dot, i) => dot.classList.toggle("active", i === current));
  };
  const stop = () => clearInterval(timer);
  const start = () => {
    stop();
    timer = setInterval(() => show(current + 1), interval);
  };
  const go = (index) => {
    show(index);
    start();
  };

  prev?.addEventListener("click", () => go(current - 1));
  next?.addEventListener("click", () => go(current + 1));
  dots.forEach((dot, i) => dot.addEventListener("click", () => go(i)));

  if (hoverTarget) {
    hoverTarget.addEventListener("mouseenter", stop);
    hoverTarget.addEventListener("mouseleave", start);
  }

  show(current);
  start();
}

function initHeroSlider() {
  createSlider({
    items: [...document.querySelectorAll(".hero-slide")],
    dots: [...document.querySelectorAll(".hero-slider-dots .dot")],
    prev: document.querySelector(".slider-prev"),
    next: document.querySelector(".slider-next"),
    interval: 5000,
  });
}

function initTestimonialsSlider() {
  createSlider({
    items: [...document.querySelectorAll(".testimonial-card")],
    dots: [...document.querySelectorAll(".testimonials-dots .dot")],
    prev: document.querySelector(".testimonial-prev"),
    next: document.querySelector(".testimonial-next"),
    interval: 7000,
    hoverTarget: document.querySelector(".testimonials-slider"),
  });
}

/* ---------- Product cards (shared by the homepage and the shop page) ---------- */

/** id -> product, so cards never need data-* attributes for product info. */
const productCache = new Map();

/** Call with products you render so clicks on their cards can find them. */
export const registerProducts = (products) =>
  products.forEach((p) => productCache.set(String(p.id), p));

export function generateRatingStars(rating = 0) {
  let stars = "";
  for (let i = 1; i <= 5; i++) {
    if (rating >= i) stars += '<i class="fas fa-star"></i>';
    else if (rating > i - 1) stars += '<i class="fas fa-star-half-alt"></i>';
    else stars += '<i class="far fa-star"></i>';
  }
  return stars;
}

/** Percentage saved when a product has an old (higher) price, e.g. 11 for "-11%". */
export function discountPercent(product) {
  const price = Number(product.price);
  const oldPrice = Number(product.oldPrice);
  if (!oldPrice || !price || oldPrice <= price) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

/** "-11%" pill shown beside the old price (empty when there is no discount). */
export const discountBadge = (product, className = "discount-badge") => {
  const pct = discountPercent(product);
  return pct > 0 ? `<span class="${className}">-${pct}%</span>` : "";
};

export function renderProductCard(product) {
  const name = escapeHtml(product.name);
  const badge = product.badge
    ? `<div class="product-badges"><span class="product-badge ${escapeHtml(product.badge)}">${escapeHtml(String(product.badge).replace(/-/g, " "))}</span></div>`
    : !product.inStock
      ? '<div class="product-badges"><span class="product-badge out-of-stock">Out of stock</span></div>'
      : "";
  const oldPrice = discountPercent(product)
    ? `<span class="old-price-group"><span class="old-price">${formatPrice(product.oldPrice)}</span>${discountBadge(product)}</span>`
    : "";

  return `
    <div class="product-card" data-product-id="${escapeHtml(product.id)}">
      ${badge}
      <div class="product-img">
        <img src="${escapeHtml(product.image || PLACEHOLDER_IMG)}" alt="${name}" loading="lazy"
             onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'">
        <div class="product-actions">
          <button class="quick-view" title="Quick View" aria-label="Quick view"><i class="fas fa-eye"></i></button>
          <button class="add-to-wishlist" title="Add to Wishlist" aria-label="Add to wishlist"><i class="far fa-heart"></i></button>
        </div>
      </div>
      <div class="product-info">
        <p class="product-category">${escapeHtml(product.category)}</p>
        <h3 class="product-title">${name}</h3>
        <div class="product-price">
          <span class="current-price">${formatPrice(product.price)}</span>
          ${oldPrice}
        </div>
        <div class="product-rating">
          <div class="stars">${generateRatingStars(product.rating)}</div>
          <span class="rating-count">(${Number(product.reviews) || 0})</span>
        </div>
      </div>
      <button class="add-to-cart" ${product.inStock ? "" : "disabled"}>${product.inStock ? '<i class="fas fa-cart-plus"></i> Add to Cart' : "Out of Stock"}</button>
    </div>`;
}

export const toCartItem = (product, quantity = 1) => ({
  id: String(product.id),
  name: product.name,
  price: Number(product.price),
  image: product.image,
  quantity,
});

/** Add to cart + a friendly message. Shows the server's reason if it fails. */
export async function addToCartWithFeedback(product, quantity = 1) {
  if (!product.inStock) {
    showToast("Sorry, this product is out of stock.", "error");
    return false;
  }
  try {
    await addToCart(toCartItem(product, quantity));
    showToast(quantity > 1 ? `${quantity} × ${product.name} added to cart!` : `${product.name} added to cart!`);
    return true;
  } catch (error) {
    showToast(error.message, "error");
    return false;
  }
}

export function setWishlistIcon(button, active) {
  const icon = button?.querySelector("i");
  if (!icon) return;
  icon.classList.toggle("fas", active);
  icon.classList.toggle("far", !active);
  button.style.color = active ? "#e74c3c" : "";
}

/** Fill the hearts of products that are already in the user's wishlist. */
export async function markWishlistedProducts(root) {
  const cards = root.querySelectorAll(".product-card");
  const wishlist = isLoggedIn() ? await getWishlist() : [];
  const ids = new Set(wishlist.map((item) => String(item.product_id)));
  cards.forEach((card) => {
    setWishlistIcon(card.querySelector(".add-to-wishlist"), ids.has(card.dataset.productId));
  });
}

/**
 * One click listener for a whole grid of cards (works for cards added later).
 * cardClick: "quickview" opens the quick-view window, "detail" opens the product page.
 */
export function bindProductGrid(grid, { cardClick = "quickview" } = {}) {
  grid.addEventListener("click", async (e) => {
    const card = e.target.closest(".product-card");
    if (!card) return;
    const product = productCache.get(card.dataset.productId);
    if (!product) return;

    const button = e.target.closest("button");
    if (!button) {
      if (cardClick === "detail") window.location.href = `/products/product-detail.html?id=${product.id}`;
      else openQuickView(product);
      return;
    }
    e.preventDefault();

    if (button.classList.contains("add-to-cart")) {
      await addToCartWithFeedback(product);
    } else if (button.classList.contains("quick-view")) {
      openQuickView(product);
    } else if (button.classList.contains("add-to-wishlist")) {
      const result = await toggleWishlist(product.id);
      if (result.success) {
        setWishlistIcon(button, result.action === "add");
        showToast(result.action === "add" ? "Added to wishlist!" : "Removed from wishlist");
      }
    }
  });

  // After login/signup, show which items are already wishlisted
  window.addEventListener("authChanged", () => markWishlistedProducts(grid));
}

async function initPopularProducts() {
  const grid = $("popularProductsGrid");
  if (!grid) return;

  bindProductGrid(grid, { cardClick: "quickview" });
  grid.innerHTML = '<div class="loading-spinner">Loading popular products...</div>';

  try {
    const products = await apiFetch("/products?popular=true&limit=4", { auth: false });

    if (!products.length) {
      grid.innerHTML = '<p class="no-products">No popular products found.</p>';
      return;
    }

    registerProducts(products);
    grid.innerHTML = products.map(renderProductCard).join("");
    markWishlistedProducts(grid);
  } catch (error) {
    console.error("Error loading popular products:", error);
    grid.innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
  }
}

/* ---------- Quick view ---------- */

export function openQuickView(product) {
  const modal = $("quickViewModal");
  const content = modal?.querySelector(".quick-view-content");
  if (!modal || !content) return;

  const name = escapeHtml(product.name);
  const category = escapeHtml(product.category);
  const description = escapeHtml(
    product.description ||
      "This premium gas product is designed for both home and industrial use, featuring the highest safety standards and durability.",
  );

  content.innerHTML = `
    <div class="quick-view-img">
      <img src="${escapeHtml(product.image || PLACEHOLDER_IMG)}" alt="${name}"
           onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'">
    </div>
    <div class="quick-view-info">
      <span class="quick-view-category">${category}</span>
      <h2>${name}</h2>
      <div class="quick-view-price">
        ${formatPrice(product.price)}
        ${discountPercent(product) ? `<span class="quick-view-old-price">${formatPrice(product.oldPrice)}</span>${discountBadge(product)}` : ""}
      </div>
      <div class="quick-view-rating">
        <div class="stars">${generateRatingStars(product.rating)}</div>
        <span class="reviews">(${Number(product.reviews) || 0})</span>
      </div>
      <p class="quick-view-description">${description}</p>
      <div class="quick-view-actions">
        <div class="quantity-selector">
          <button class="quantity-btn minus" aria-label="Decrease quantity">-</button>
          <input type="number" class="quantity-input" value="1" min="1" max="99">
          <button class="quantity-btn plus" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn btn-primary quick-add-to-cart" data-id="${escapeHtml(product.id)}" ${product.inStock ? "" : "disabled"}>${product.inStock ? "Add to Cart" : "Out of Stock"}</button>
      </div>
      <div class="quick-view-meta">
        <span><strong>Category:</strong> ${category}</span>
        <span><strong>Availability:</strong> ${product.inStock ? "In Stock" : "Out of Stock"}</span>
        <span><strong>Delivery:</strong> Free delivery in Kasana Luwero</span>
        <span><a href="/products/product-detail.html?id=${escapeHtml(product.id)}">View full details <i class="fas fa-arrow-right"></i></a></span>
      </div>
    </div>`;

  openModal(modal);
}

/** Quantity buttons + add-to-cart inside the quick view (bound once). */
function initQuickView() {
  const modal = $("quickViewModal");
  if (!modal) return;

  modal.addEventListener("click", async (e) => {
    const qtyInput = modal.querySelector(".quantity-input");

    const qtyBtn = e.target.closest(".quantity-btn");
    if (qtyBtn && qtyInput) {
      const delta = qtyBtn.classList.contains("plus") ? 1 : -1;
      qtyInput.value = Math.min(99, Math.max(1, (parseInt(qtyInput.value, 10) || 1) + delta));
      return;
    }

    const addBtn = e.target.closest(".quick-add-to-cart");
    if (addBtn) {
      const product = productCache.get(addBtn.dataset.id);
      if (!product) return;
      const quantity = Math.min(99, Math.max(1, parseInt(qtyInput?.value, 10) || 1));
      if (await addToCartWithFeedback(product, quantity)) closeModal(modal);
    }
  });
}

/* ==========================================================================
   9. BOOTSTRAP
   ========================================================================== */

function init() {
  // Shared
  updateAuthUI();
  setCartBadge(countItems(getCart())); // instant badge for guests
  initModals();
  initAuthModal();
  initMobileNav();
  initUserDropdown();
  initNewsletter();
  initStickyHeader();
  setActiveMobileNav();

  // Homepage (each function exits quietly if its elements are missing)
  initHeroSlider();
  initTestimonialsSlider();
  initQuickView();
  initPopularProducts();

  // Confirm the saved login with the server (fresh role), then load the right cart badge
  refreshSession().finally(updateCartCount);

  // Other scripts may fire this after changing the guest cart directly
  window.addEventListener("cartUpdated", () => {
    if (!isLoggedIn()) setCartBadge(countItems(getCart()));
  });

  // Keep the badge and login state in sync across tabs
  window.addEventListener("storage", (e) => {
    if (e.key === CART_STORAGE_KEY || e.key === AUTH_TOKEN_KEY) {
      updateAuthUI();
      updateCartCount();
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
