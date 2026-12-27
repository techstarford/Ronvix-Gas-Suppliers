/**
 * RonVick Gas - Checkout page
 * Sends the delivery details to POST /api/orders. The server builds the order
 * from the saved cart and calculates the prices itself.
 */
import {
  apiFetch,
  getCartItems,
  updateCartCount,
  isLoggedIn,
  openAuthModal,
  escapeHtml,
  formatPrice,
  showToast,
} from "../main.js";

const $ = (id) => document.getElementById(id);
const PLACEHOLDER = "/assets/images/placeholder.svg";

function showOnly(id) {
  ["checkoutGuest", "checkoutGrid", "checkoutEmpty", "orderSuccess"].forEach((x) => {
    $(x).style.display = x === id ? "" : "none";
  });
}

async function init() {
  if (!isLoggedIn()) {
    showOnly("checkoutGuest");
    return;
  }

  try {
    const [items, profile] = await Promise.all([getCartItems(), apiFetch("/user/profile")]);
    if (!items.length) return showOnly("checkoutEmpty");

    $("coName").value = profile.name || "";
    if (!$("coPhone").value) $("coPhone").value = profile.phone || "";
    if (!$("coAddress").value) $("coAddress").value = profile.address || "";

    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    $("coItems").innerHTML = items
      .map(
        (i) => `
        <div class="checkout-line">
          <img src="${escapeHtml(i.image || PLACEHOLDER)}" alt="" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
          <div><strong>${escapeHtml(i.name)}</strong><br><small>${i.quantity} × ${formatPrice(i.price)}</small></div>
          <span>${formatPrice(i.price * i.quantity)}</span>
        </div>`,
      )
      .join("");
    $("coSubtotal").textContent = formatPrice(total);
    $("coTotal").textContent = formatPrice(total);
    $("placeOrderBtn").disabled = items.some((i) => i.inStock === false);
    if (items.some((i) => i.inStock === false)) {
      showToast("An item in your cart is out of stock. Please remove it first.", "error");
    }
    showOnly("checkoutGrid");
  } catch (error) {
    showToast(error.message, "error");
  }
}

$("checkoutForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("placeOrderBtn");
  btn.disabled = true;
  btn.textContent = "Placing order...";

  try {
    const order = await apiFetch("/orders", {
      method: "POST",
      body: {
        shipping_address: $("coAddress").value.trim(),
        contact_phone: $("coPhone").value.trim(),
        payment_method: document.querySelector('input[name="payment"]:checked').value,
        notes: $("coNotes").value.trim() || undefined,
      },
    });
    await updateCartCount();
    $("orderNumber").textContent = `#${order.id}`;
    $("orderTotal").textContent = formatPrice(order.total);
    showOnly("orderSuccess");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    showToast(error.message, "error");
    btn.disabled = false;
    btn.textContent = "Place Order";
  }
});

$("checkoutLoginBtn").addEventListener("click", openAuthModal);
window.addEventListener("authChanged", init);
init();
