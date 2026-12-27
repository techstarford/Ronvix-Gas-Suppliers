/**
 * RonVick Gas - Product detail page
 * Loads one product from the database using ?id=123 in the address.
 */
import {
  apiFetch,
  escapeHtml,
  formatPrice,
  generateRatingStars,
  discountPercent,
  discountBadge,
  addToCartWithFeedback,
  toggleWishlist,
  setWishlistIcon,
  getWishlist,
  isLoggedIn,
  showToast,
} from "../main.js";

const wrapper = document.getElementById("productDetailWrapper");
const PLACEHOLDER = "/assets/images/placeholder.svg";

const showMessage = (msg) => {
  wrapper.innerHTML = `<p class="error-message">${escapeHtml(msg)} <a href="/products/">Back to products</a></p>`;
};

async function loadProduct() {
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) return showMessage("No product was selected.");

  try {
    const product = await apiFetch(`/products/${encodeURIComponent(id)}`, { auth: false });
    document.title = `${product.name} | RonVick Gas`;
    render(product);
    loadRelated(product);
  } catch (error) {
    showMessage(error.status === 404 ? "Sorry, we could not find that product." : error.message);
  }
}

const WHATSAPP = "256788971271";

/** Safety advice shown for gas products; generic and widely accepted practice. */
const SAFETY_TIPS = [
  "Store and use cylinders upright, in a well-ventilated place away from direct heat.",
  "Check hoses and connections for leaks with soapy water, never with a flame.",
  "Close the cylinder valve after cooking and when the cylinder is not in use.",
  "Replace cracked or worn hoses and regulators straight away.",
  "If you smell gas: close the valve, open windows and doors, and avoid switches and flames.",
];

function specRows(product) {
  const size = /(\d+(?:\.\d+)?)\s?kg/i.exec(product.name);
  const rows = [
    ["Category", product.category],
    product.brand && ["Brand", product.brand],
    size && ["Cylinder size", `${size[1]} kg`],
    ["Product code", `RV-${String(product.id).padStart(4, "0")}`],
    ["Availability", product.inStock ? "In stock" : "Out of stock"],
    ["Customer rating", `${Number(product.rating || 0).toFixed(1)} / 5 (${Number(product.reviews) || 0} reviews)`],
  ];
  return rows
    .filter(Boolean)
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join("");
}

function render(product) {
  const name = escapeHtml(product.name);
  const pct = discountPercent(product);
  const saving = pct ? Number(product.oldPrice) - Number(product.price) : 0;
  const description = escapeHtml(
    product.description ||
      "This premium gas product is designed for both home and industrial use, featuring the highest safety standards and durability.",
  );
  const whatsappText = encodeURIComponent(`Hello RonVick Gas, I would like to order: ${product.name}`);

  wrapper.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Home</a> <span>/</span>
      <a href="/products/">Products</a> <span>/</span>
      <a href="/products/?category=${encodeURIComponent(product.category)}">${escapeHtml(product.category)}</a> <span>/</span>
      <strong>${name}</strong>
    </nav>

    <div class="product-detail-content">
      <div class="product-detail-images">
        <img src="${escapeHtml(product.image || PLACEHOLDER)}" alt="${name}" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
      </div>
      <div class="product-detail-info">
        <span class="stock-pill ${product.inStock ? "in" : "out"}">${product.inStock ? "In stock" : "Out of stock"}</span>
        <h1>${name}</h1>
        <div class="product-detail-rating">
          <div class="stars">${generateRatingStars(product.rating)}</div>
          <span>(${Number(product.reviews) || 0} reviews)</span>
        </div>
        <div class="product-detail-price">
          ${formatPrice(product.price)}
          ${pct ? `<span class="product-detail-old-price">${formatPrice(product.oldPrice)}</span>${discountBadge(product)}` : ""}
        </div>
        ${pct ? `<p class="you-save">You save ${formatPrice(saving)}</p>` : ""}
        <div class="product-detail-description">${description}</div>

        <div class="product-detail-actions">
          <div class="quantity-selector">
            <button class="quantity-btn dec" aria-label="Decrease quantity">-</button>
            <input type="number" class="quantity-input" value="1" min="1" max="99" id="productQty">
            <button class="quantity-btn inc" aria-label="Increase quantity">+</button>
          </div>
          <button class="btn btn-primary" id="addToCartBtn" ${product.inStock ? "" : "disabled"}>${product.inStock ? '<i class="fas fa-cart-plus"></i> Add to Cart' : "Out of Stock"}</button>
          <button class="btn btn-outline" id="wishlistBtn" aria-label="Add to wishlist"><i class="far fa-heart"></i></button>
        </div>
        <a class="whatsapp-order" href="https://wa.me/${WHATSAPP}?text=${whatsappText}" target="_blank" rel="noopener">
          <i class="fab fa-whatsapp"></i> Order or ask a question on WhatsApp
        </a>

        <ul class="trust-points">
          <li><i class="fas fa-truck"></i> Free delivery in Kasana Luwero</li>
          <li><i class="fas fa-hand-holding-usd"></i> Pay on delivery (cash or Mobile Money)</li>
          <li><i class="fas fa-shield-alt"></i> Safety-checked, genuine products</li>
          <li><i class="fas fa-headset"></i> Call us: 0788971271</li>
        </ul>
      </div>
    </div>

    <div class="detail-tabs">
      <div class="tab-buttons" role="tablist">
        <button class="tab-btn active" data-tab="tabDescription" role="tab">Description</button>
        <button class="tab-btn" data-tab="tabSpecs" role="tab">Specifications</button>
        <button class="tab-btn" data-tab="tabDelivery" role="tab">Delivery &amp; Payment</button>
        <button class="tab-btn" data-tab="tabSafety" role="tab">Safety Tips</button>
      </div>
      <div class="tab-panel active" id="tabDescription">
        <p>${description}</p>
        <p>Buy online and we will confirm your order by phone before delivery. Questions about refills, regulators or the right accessories? Call 0788971271, 0776511012 or 0707461309.</p>
      </div>
      <div class="tab-panel" id="tabSpecs"><table class="spec-table">${specRows(product)}</table></div>
      <div class="tab-panel" id="tabDelivery">
        <ul>
          <li><strong>Delivery:</strong> free within Kasana Luwero. For other areas, call us to agree on delivery.</li>
          <li><strong>Payment:</strong> cash on delivery or Mobile Money on delivery.</li>
          <li><strong>Order confirmation:</strong> we call the phone number you give at checkout.</li>
          <li><strong>Cancelling:</strong> you can cancel a pending order from My Account, under Order History.</li>
        </ul>
      </div>
      <div class="tab-panel" id="tabSafety"><ul>${SAFETY_TIPS.map((t) => `<li>${t}</li>`).join("")}</ul></div>
    </div>

    <div id="relatedProducts"></div>`;

  wrapper.querySelectorAll(".tab-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      wrapper.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
      wrapper.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === btn.dataset.tab));
    }),
  );

  const qty = wrapper.querySelector("#productQty");
  const clamp = (n) => Math.min(99, Math.max(1, n || 1));
  wrapper.querySelector(".dec").addEventListener("click", () => (qty.value = clamp(parseInt(qty.value, 10) - 1)));
  wrapper.querySelector(".inc").addEventListener("click", () => (qty.value = clamp(parseInt(qty.value, 10) + 1)));

  wrapper.querySelector("#addToCartBtn").addEventListener("click", () =>
    addToCartWithFeedback(product, clamp(parseInt(qty.value, 10))),
  );

  const heart = wrapper.querySelector("#wishlistBtn");
  heart.addEventListener("click", async () => {
    const result = await toggleWishlist(product.id);
    if (result.success) {
      setWishlistIcon(heart, result.action === "add");
      showToast(result.action === "add" ? "Added to wishlist!" : "Removed from wishlist");
    }
  });
  if (isLoggedIn()) {
    getWishlist().then((list) => setWishlistIcon(heart, list.some((i) => i.product_id === product.id)));
  }
}

async function loadRelated(product) {
  try {
    const items = await apiFetch(`/products?category=${encodeURIComponent(product.category)}&limit=5`, { auth: false });
    const related = items.filter((p) => p.id !== product.id).slice(0, 4);
    if (!related.length) return;
    document.getElementById("relatedProducts").innerHTML = `
      <h2 style="margin:40px 0 16px">More in ${escapeHtml(product.category)}</h2>
      <div class="products-grid">
        ${related.map((p) => `
          <a class="product-card" href="/products/product-detail.html?id=${p.id}" style="display:block">
            <div class="product-img"><img src="${escapeHtml(p.image || PLACEHOLDER)}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER}'"></div>
            <div class="product-info"><h3 class="product-title">${escapeHtml(p.name)}</h3>
              <div class="product-price"><span class="current-price">${formatPrice(p.price)}</span>${discountBadge(p)}</div></div>
          </a>`).join("")}
      </div>`;
  } catch { /* related products are optional */ }
}

loadProduct();
