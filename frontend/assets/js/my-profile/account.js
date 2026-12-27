/**
 * RonVick Gas - My Account page
 * Everything on this page comes from the API: profile, orders, wishlist.
 */
import {
  apiFetch,
  getUser,
  isLoggedIn,
  openAuthModal,
  addToCart,
  getWishlist,
  removeFromWishlist,
  updateCartCount,
  escapeHtml,
  formatPrice,
  showToast,
  refreshSession,
} from "../main.js";

const $ = (id) => document.getElementById(id);
const PLACEHOLDER = "/assets/images/placeholder.svg";
const SECTIONS = ["dashboard", "profile", "orders", "wishlist", "settings"];

const state = { profile: null, orders: [], wishlist: [] };

const fmtDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "-";

const setText = (id, value) => {
  const el = $(id);
  if (el) el.textContent = value;
};

/* ---------- navigation between sections ---------- */

function showSection(name) {
  if (!SECTIONS.includes(name)) name = "dashboard";
  document.querySelectorAll(".account-section-content").forEach((s) => s.classList.toggle("active", s.id === name));
  document.querySelectorAll(".sidebar-link").forEach((l) => l.classList.toggle("active", l.dataset.section === name));
  if (location.hash.slice(1) !== name) history.replaceState(null, "", `#${name}`);
}

document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-section]");
  if (!link) return;
  e.preventDefault();
  showSection(link.dataset.section);
});

window.addEventListener("hashchange", () => showSection(location.hash.slice(1)));

/* ---------- rendering ---------- */

function orderCard(order) {
  const first = order.items[0];
  const summary = order.items.map((i) => `${i.quantity} × ${escapeHtml(i.name)}`).join(", ");
  const canCancel = order.status === "pending";
  return `
    <div class="order-card" data-order-id="${order.id}">
      <div class="order-img"><img src="${escapeHtml(first?.image || PLACEHOLDER)}" alt="" onerror="this.onerror=null;this.src='${PLACEHOLDER}'"></div>
      <div class="order-details">
        <h4>Order #${order.id}</h4>
        <p>${fmtDate(order.createdAt)} · ${formatPrice(order.total)}</p>
      </div>
      <span class="order-status status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
      ${canCancel ? '<div class="order-actions"><button class="btn btn-outline btn-sm cancel-order">Cancel</button></div>' : ""}
      <div class="order-lines">${summary}<br>Deliver to: ${escapeHtml(order.shippingAddress || "-")}</div>
    </div>`;
}

function render() {
  const { profile, orders, wishlist } = state;
  if (!profile) return;

  setText("accountUserName", profile.name);
  setText("sidebarUserName", profile.name);
  setText("sidebarUserEmail", profile.email);
  setText("profileName", profile.name);
  setText("profileEmail", profile.email);
  setText("profilePhone", profile.phone || "Not provided");
  setText("profileAddress", profile.address || "Not provided");
  setText("profileMemberSince", fmtDate(profile.createdAt));
  setText("memberSince", profile.createdAt ? new Date(profile.createdAt).getFullYear() : "-");
  setText("orderCount", orders.length);
  setText("wishlistCount", wishlist.length);

  $("recentOrdersList").innerHTML = orders.length
    ? orders.slice(0, 3).map(orderCard).join("")
    : '<p class="no-data">No recent orders.</p>';
  $("ordersList").innerHTML = orders.length
    ? orders.map(orderCard).join("")
    : '<p class="no-data">No orders yet. <a href="/products/">Start shopping</a></p>';

  $("wishlistItems").innerHTML = wishlist.length
    ? wishlist
        .map(
          (w) => `
      <div class="wishlist-item" data-product-id="${w.product_id}">
        <div class="wishlist-img"><img src="${escapeHtml(w.image || PLACEHOLDER)}" alt="${escapeHtml(w.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER}'"></div>
        <div class="wishlist-info">
          <h4><a href="/products/product-detail.html?id=${w.product_id}">${escapeHtml(w.name)}</a></h4>
          <div class="wishlist-price">${formatPrice(w.price)}</div>
          <div class="wishlist-actions">
            <button class="btn btn-primary btn-sm wishlist-add" ${w.inStock === false ? "disabled" : ""}>${w.inStock === false ? "Out of stock" : "Add to Cart"}</button>
            <button class="btn btn-outline btn-sm wishlist-remove" aria-label="Remove from wishlist"><i class="fas fa-trash"></i></button>
          </div>
        </div>
      </div>`,
        )
        .join("")
    : '<p class="no-data">Your wishlist is empty. Tap the heart on any product to save it here.</p>';

  fillSettings();
}

function fillSettings() {
  const p = state.profile;
  $("settingsName").value = p.name || "";
  $("settingsEmail").value = p.email || "";
  $("settingsEmail").readOnly = true;
  $("settingsPhone").value = p.phone || "";
  $("settingsAddress").value = p.address || "";
}

/* ---------- loading ---------- */

async function load() {
  if (!isLoggedIn()) {
    document.querySelector(".account-content").innerHTML =
      '<div class="empty-cart" style="text-align:center;padding:40px"><h3>Please log in to see your account</h3><button class="btn btn-primary" id="profileLoginBtn">Log in / Sign up</button></div>';
    $("profileLoginBtn").addEventListener("click", openAuthModal);
    return;
  }

  try {
    const [profile, orders, wishlist] = await Promise.all([
      apiFetch("/user/profile"),
      apiFetch("/user/orders"),
      getWishlist(),
    ]);
    Object.assign(state, { profile, orders, wishlist });
    render();
    showSection(location.hash.slice(1) || "dashboard");
  } catch (error) {
    showToast(error.message, "error");
  }
}

/* ---------- actions ---------- */

$("ordersList").addEventListener("click", cancelHandler);
$("recentOrdersList").addEventListener("click", cancelHandler);

async function cancelHandler(e) {
  const btn = e.target.closest(".cancel-order");
  if (!btn) return;
  const id = btn.closest(".order-card").dataset.orderId;
  if (!confirm(`Cancel order #${id}?`)) return;
  try {
    await apiFetch(`/orders/${id}/cancel`, { method: "PUT" });
    showToast("Order cancelled");
    state.orders = await apiFetch("/user/orders");
    render();
  } catch (error) {
    showToast(error.message, "error");
  }
}

$("wishlistItems").addEventListener("click", async (e) => {
  const item = e.target.closest(".wishlist-item");
  if (!item) return;
  const productId = Number(item.dataset.productId);
  const entry = state.wishlist.find((w) => w.product_id === productId);

  try {
    if (e.target.closest(".wishlist-remove")) {
      await removeFromWishlist(productId);
      state.wishlist = await getWishlist();
      render();
    } else if (e.target.closest(".wishlist-add") && entry) {
      await addToCart({ id: productId, name: entry.name, price: entry.price, image: entry.image, quantity: 1 });
      showToast("Added to cart");
    }
  } catch (error) {
    showToast(error.message, "error");
  }
});

$("editProfileBtn").addEventListener("click", () => showSection("settings"));
$("cancelSettings").addEventListener("click", () => {
  $("settingsForm").reset();
  fillSettings();
  showSection("profile");
});

$("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const current = $("currentPassword").value;
  const next = $("newPassword").value;
  const confirmPw = $("confirmPassword").value;

  try {
    const updated = await apiFetch("/user/profile", {
      method: "PUT",
      body: { name: $("settingsName").value.trim(), phone: $("settingsPhone").value.trim(), address: $("settingsAddress").value.trim() },
    });
    state.profile = updated.user || updated;

    if (current || next || confirmPw) {
      if (next !== confirmPw) throw new Error("The new passwords do not match.");
      await apiFetch("/user/password", { method: "PUT", body: { currentPassword: current, newPassword: next } });
      ["currentPassword", "newPassword", "confirmPassword"].forEach((id) => ($(id).value = ""));
    }

    await refreshSession();
    render();
    showToast("Your account has been updated");
    showSection("profile");
  } catch (error) {
    showToast(error.message, "error");
  }
});

window.addEventListener("authChanged", () => location.reload());

updateCartCount();
load();
