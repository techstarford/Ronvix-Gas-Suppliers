/**
 * RonVick Gas - Admin area (dashboard, products, orders, users)
 * One module for all four pages; <body data-page="..."> picks the screen.
 * Every request carries the login token, and the server re-checks the admin
 * role on each call, so this guard is only about showing the right screen.
 */
import { apiFetch, login, logout, getToken, escapeHtml, formatPrice, showToast } from "../main.js";

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;
const PLACEHOLDER = "/assets/images/placeholder.svg";
const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "-");
const options = (list, current) =>
  list.map((v) => `<option value="${v}" ${v === current ? "selected" : ""}>${v}</option>`).join("");

/* ---------------- access guard ---------------- */

function showGate(message) {
  $("adminApp").style.display = "none";
  $("adminGate").style.display = "flex";
  $("gateMessage").textContent = message || "";
}

async function checkAdmin() {
  if (!getToken()) return showGate("Please log in with an administrator account.");
  try {
    const me = await apiFetch("/auth/me");
    const user = me.user || me;
    if (user.role !== "admin") return showGate("This account does not have administrator access.");
    $("adminName").textContent = user.name;
    $("adminGate").style.display = "none";
    $("adminApp").style.display = "";
    start();
  } catch (error) {
    showGate(error.network ? error.message : "Your session has ended. Please log in again.");
  }
}

$("gateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const result = await login($("gateEmail").value.trim(), $("gatePassword").value);
  if (result.success) checkAdmin();
  else $("gateMessage").textContent = result.error;
});

$("adminLogout").addEventListener("click", (e) => {
  e.preventDefault();
  logout();
  location.href = "/";
});

/* ---------------- small helpers ---------------- */

const fail = (error) => showToast(error.message, "error");
const statusBadge = (s) => `<span class="status-badge ${escapeHtml(s)}">${escapeHtml(s)}</span>`;
const emptyRow = (cols, text) => `<tr><td colspan="${cols}" style="text-align:center;color:#888;padding:30px">${text}</td></tr>`;

function itemsText(order) {
  return order.items.map((i) => `${i.quantity} × ${escapeHtml(i.name)}`).join(", ");
}

/* ---------------- dashboard ---------------- */

async function dashboard() {
  const stats = await apiFetch("/admin/stats");
  $("totalProducts").textContent = stats.totalProducts;
  $("totalOrders").textContent = stats.totalOrders;
  $("totalCustomers").textContent = stats.totalCustomers;
  $("totalRevenue").textContent = formatPrice(stats.totalRevenue);
  if ($("pendingOrders")) $("pendingOrders").textContent = stats.pendingOrders;
  if ($("outOfStock")) $("outOfStock").textContent = stats.outOfStock;

  $("recentOrdersTable").innerHTML = stats.recentOrders.length
    ? stats.recentOrders
        .map(
          (o) => `<tr>
            <td>#${o.id}</td><td>${escapeHtml(o.customerName || "Guest")}</td>
            <td>${fmtDate(o.createdAt)}</td><td>${formatPrice(o.total)}</td>
            <td>${statusBadge(o.status)}</td>
            <td><a class="btn btn-sm btn-outline" href="/admin/orders.html">Manage</a></td></tr>`,
        )
        .join("")
    : emptyRow(6, "No orders yet.");
}

/* ---------------- products ---------------- */

let products = [];

function renderProducts() {
  const q = $("productSearch").value.trim().toLowerCase();
  const list = products.filter((p) => !q || `${p.name} ${p.category} ${p.brand || ""}`.toLowerCase().includes(q));
  $("productsTable").innerHTML = list.length
    ? list
        .map(
          (p) => `<tr data-id="${p.id}">
            <td><img src="${escapeHtml(p.image || PLACEHOLDER)}" alt="" width="48" height="48" style="object-fit:cover;border-radius:6px" onerror="this.onerror=null;this.src='${PLACEHOLDER}'"></td>
            <td><strong>${escapeHtml(p.name)}</strong><br><small>${escapeHtml(p.brand || "")}</small></td>
            <td>${escapeHtml(p.category)}</td>
            <td>${formatPrice(p.price)}</td>
            <td><label class="switch-label"><input type="checkbox" class="stock-toggle" ${p.inStock ? "checked" : ""}> ${p.inStock ? "In stock" : "Out"}</label></td>
            <td class="row-actions">
              <button class="btn btn-sm btn-outline edit-product">Edit</button>
              <button class="btn btn-sm btn-danger delete-product">Delete</button>
            </td></tr>`,
        )
        .join("")
    : emptyRow(6, "No products found.");
}

async function loadProducts() {
  products = await apiFetch("/admin/products");
  renderProducts();
}

function openProductForm(product) {
  $("productFormTitle").textContent = product ? "Edit product" : "Add product";
  $("pId").value = product?.id || "";
  $("pName").value = product?.name || "";
  $("pCategory").value = product?.category || "";
  $("pBrand").value = product?.brand || "";
  $("pPrice").value = product?.price ?? "";
  $("pOldPrice").value = product?.oldPrice ?? "";
  $("pImage").value = product?.image || "";
  $("pBadge").value = product?.badge || "";
  $("pDescription").value = product?.description || "";
  $("pInStock").checked = product ? product.inStock : true;
  $("productModal").classList.add("open");
}

async function productsPage() {
  await loadProducts();
  $("productSearch").addEventListener("input", renderProducts);
  $("addProductBtn").addEventListener("click", () => openProductForm(null));
  $("closeProductModal").addEventListener("click", () => $("productModal").classList.remove("open"));

  $("productsTable").addEventListener("click", async (e) => {
    const row = e.target.closest("tr[data-id]");
    if (!row) return;
    const product = products.find((p) => p.id === Number(row.dataset.id));
    try {
      if (e.target.closest(".edit-product")) openProductForm(product);
      if (e.target.closest(".delete-product") && confirm(`Delete "${product.name}"? This cannot be undone.`)) {
        await apiFetch(`/admin/products/${product.id}`, { method: "DELETE" });
        showToast("Product deleted");
        await loadProducts();
      }
    } catch (error) {
      fail(error);
    }
  });

  $("productsTable").addEventListener("change", async (e) => {
    if (!e.target.matches(".stock-toggle")) return;
    const id = Number(e.target.closest("tr").dataset.id);
    try {
      await apiFetch(`/admin/products/${id}/stock`, { method: "PATCH", body: { inStock: e.target.checked } });
      await loadProducts();
    } catch (error) {
      fail(error);
      loadProducts();
    }
  });

  $("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("pId").value;
    const body = {
      name: $("pName").value.trim(),
      category: $("pCategory").value.trim(),
      brand: $("pBrand").value.trim(),
      price: $("pPrice").value,
      oldPrice: $("pOldPrice").value,
      image: $("pImage").value.trim(),
      badge: $("pBadge").value,
      description: $("pDescription").value.trim(),
      inStock: $("pInStock").checked,
    };
    try {
      await apiFetch(id ? `/admin/products/${id}` : "/admin/products", { method: id ? "PUT" : "POST", body });
      $("productModal").classList.remove("open");
      showToast(id ? "Product updated" : "Product added");
      await loadProducts();
    } catch (error) {
      fail(error);
    }
  });
}

/* ---------------- orders ---------------- */

let orders = [];

function renderOrders() {
  const filter = $("orderFilter").value;
  const list = orders.filter((o) => !filter || o.status === filter);
  $("ordersTable").innerHTML = list.length
    ? list
        .map(
          (o) => `<tr data-id="${o.id}">
            <td>#${o.id}</td>
            <td>${escapeHtml(o.customerName || "Guest")}<br><small>${escapeHtml(o.contactPhone || o.customerEmail || "")}</small></td>
            <td><small>${itemsText(o)}</small><br><small style="color:#888">${escapeHtml(o.shippingAddress || "")}</small></td>
            <td>${formatPrice(o.total)}<br><small>${escapeHtml((o.paymentMethod || "").replace(/_/g, " "))}</small></td>
            <td>${fmtDate(o.createdAt)}</td>
            <td><select class="order-status">${options(ORDER_STATUSES, o.status)}</select></td>
            <td><select class="order-payment">${options(PAYMENT_STATUSES, o.paymentStatus)}</select></td></tr>`,
        )
        .join("")
    : emptyRow(7, "No orders found.");
}

async function ordersPage() {
  orders = await apiFetch("/admin/orders");
  renderOrders();
  $("orderFilter").addEventListener("change", renderOrders);
  $("ordersTable").addEventListener("change", async (e) => {
    const row = e.target.closest("tr[data-id]");
    if (!row) return;
    const body = e.target.matches(".order-status") ? { status: e.target.value } : { payment_status: e.target.value };
    try {
      await apiFetch(`/admin/orders/${row.dataset.id}`, { method: "PUT", body });
      showToast("Order updated");
      orders = await apiFetch("/admin/orders");
      renderOrders();
    } catch (error) {
      fail(error);
      orders = await apiFetch("/admin/orders");
      renderOrders();
    }
  });
}

/* ---------------- users ---------------- */

let users = [];

function renderUsers() {
  const q = $("userSearch").value.trim().toLowerCase();
  const list = users.filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q));
  $("usersTable").innerHTML = list.length
    ? list
        .map(
          (u) => `<tr data-id="${u.id}">
            <td>${escapeHtml(u.name)}</td><td>${escapeHtml(u.email)}</td>
            <td>${escapeHtml(u.phone || "-")}</td><td>${u.ordersCount}</td><td>${fmtDate(u.createdAt)}</td>
            <td><select class="user-role">${options(["user", "admin"], u.role)}</select></td>
            <td><button class="btn btn-sm btn-danger delete-user">Delete</button></td></tr>`,
        )
        .join("")
    : emptyRow(7, "No users found.");
}

async function usersPage() {
  users = await apiFetch("/admin/users");
  renderUsers();
  $("userSearch").addEventListener("input", renderUsers);

  $("usersTable").addEventListener("change", async (e) => {
    if (!e.target.matches(".user-role")) return;
    const id = e.target.closest("tr").dataset.id;
    try {
      await apiFetch(`/admin/users/${id}`, { method: "PUT", body: { role: e.target.value } });
      showToast("Role updated");
    } catch (error) {
      fail(error);
    }
    users = await apiFetch("/admin/users");
    renderUsers();
  });

  $("usersTable").addEventListener("click", async (e) => {
    if (!e.target.closest(".delete-user")) return;
    const row = e.target.closest("tr");
    const user = users.find((u) => u.id === Number(row.dataset.id));
    if (!confirm(`Delete ${user.email}? Their cart and wishlist go with them.`)) return;
    try {
      await apiFetch(`/admin/users/${user.id}`, { method: "DELETE" });
      showToast("User deleted");
      users = await apiFetch("/admin/users");
      renderUsers();
    } catch (error) {
      fail(error);
    }
  });
}

/* ---------------- start ---------------- */

function start() {
  const runners = { dashboard, products: productsPage, orders: ordersPage, users: usersPage };
  runners[page]?.().catch(fail);
}

checkAdmin();
