/**
 * RonVick Gas - Cart page
 * Guests: the cart lives in this browser (localStorage).
 * Logged-in customers: the cart lives in the database (GET/PUT/DELETE /api/cart).
 */
import {
  getCartItems,
  updateCartItemQuantity,
  removeFromCart,
  isLoggedIn,
  openAuthModal,
  escapeHtml,
  formatPrice,
  showToast,
} from "../main.js";

const wrapper = document.querySelector(".cart-wrapper");
const summary = document.querySelector(".cart-summary");
const emptyBox = document.querySelector(".empty-cart");
const PLACEHOLDER = "/assets/images/placeholder.svg";

/** Server rows and guest rows look different; make them look the same. */
const normalize = (item) => ({
  productId: item.product_id ?? item.id,
  name: item.name,
  price: Number(item.price) || 0,
  image: item.image,
  quantity: Number(item.quantity) || 1,
  inStock: item.inStock !== false,
});

function show(state) {
  wrapper.style.display = state === "items" ? "" : "none";
  summary.style.display = state === "items" ? "block" : "none";
  emptyBox.style.display = state === "empty" ? "block" : "none";
}

function render(items) {
  if (!items.length) return show("empty");

  wrapper.innerHTML = `<div class="cart-items">${items
    .map(
      (i) => `
      <div class="cart-item" data-product-id="${escapeHtml(i.productId)}">
        <div class="cart-item-image">
          <a href="/products/product-detail.html?id=${escapeHtml(i.productId)}">
            <img src="${escapeHtml(i.image || PLACEHOLDER)}" alt="${escapeHtml(i.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
          </a>
        </div>
        <div class="cart-item-details">
          <h4>${escapeHtml(i.name)}</h4>
          <div class="cart-item-price">${formatPrice(i.price)}</div>
          ${i.inStock ? "" : '<small style="color:#e74c3c">Currently out of stock. Remove it to check out.</small>'}
        </div>
        <div class="cart-item-quantity">
          <button class="quantity-btn minus" aria-label="Decrease quantity">-</button>
          <input type="number" class="quantity-input" value="${i.quantity}" min="1" max="99" aria-label="Quantity">
          <button class="quantity-btn plus" aria-label="Increase quantity">+</button>
        </div>
        <div class="cart-item-total">${formatPrice(i.price * i.quantity)}</div>
        <button class="cart-item-remove" aria-label="Remove ${escapeHtml(i.name)}"><i class="fas fa-trash"></i></button>
      </div>`,
    )
    .join("")}</div>`;

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  summary.querySelector(".subtotal-amount").textContent = formatPrice(subtotal);
  summary.querySelector(".total-amount").textContent = formatPrice(subtotal);
  summary.querySelector(".checkout-btn").disabled = items.some((i) => !i.inStock);
  show("items");
}

async function load() {
  try {
    render((await getCartItems()).map(normalize));
  } catch (error) {
    wrapper.style.display = "";
    wrapper.innerHTML = `<p class="error-message">${escapeHtml(error.message)}</p>`;
    summary.style.display = "none";
  }
}

async function change(productId, quantity) {
  try {
    // main.js saves the change and fires "cartUpdated", which reloads this page's list
    if (quantity <= 0) await removeFromCart(productId);
    else await updateCartItemQuantity(productId, Math.min(99, quantity));
  } catch (error) {
    showToast(error.message, "error");
    load();
  }
}

wrapper.addEventListener("click", (e) => {
  const row = e.target.closest(".cart-item");
  if (!row) return;
  const id = row.dataset.productId;
  const input = row.querySelector(".quantity-input");
  const current = parseInt(input.value, 10) || 1;

  if (e.target.closest(".plus")) change(id, current + 1);
  else if (e.target.closest(".minus")) change(id, current - 1);
  else if (e.target.closest(".cart-item-remove")) change(id, 0);
});

wrapper.addEventListener("change", (e) => {
  if (!e.target.matches(".quantity-input")) return;
  const row = e.target.closest(".cart-item");
  change(row.dataset.productId, parseInt(e.target.value, 10) || 1);
});

document.getElementById("checkoutBtn").addEventListener("click", () => {
  if (!isLoggedIn()) {
    showToast("Please log in or create an account to check out. Your cart will be kept.");
    sessionStorage.setItem("ronvick_after_login", "/checkout/");
    openAuthModal();
    return;
  }
  window.location.href = "/checkout/";
});

window.addEventListener("cartUpdated", load);
window.addEventListener("authChanged", () => {
  // Just logged in from this page: carry on to checkout if that is what they wanted
  const next = sessionStorage.getItem("ronvick_after_login");
  sessionStorage.removeItem("ronvick_after_login");
  if (next) window.location.href = next;
  else load();
});

load();
