// One place that decides what the API sends to the browser.
// Public field names (camelCase): id, name, description, price, oldPrice, image,
// category, brand, rating, reviews, inStock, badge, createdAt

export const toProduct = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  price: row.price,
  oldPrice: row.old_price ?? null,
  image: row.image,
  category: row.category,
  brand: row.brand,
  rating: row.rating ?? 0,
  reviews: row.reviews_count ?? 0,
  inStock: row.in_stock,
  badge: row.badge ?? null,
  createdAt: row.created_at,
});

/** Cart row: `id` is the cart-row id, `product_id` is the product. */
export const toCartItem = (row) => ({
  id: row.id,
  product_id: row.product_id,
  quantity: row.quantity,
  name: row.name,
  price: row.price,
  image: row.image,
  category: row.category,
  inStock: row.in_stock,
});

export const toWishlistItem = (row) => ({
  id: row.id,
  product_id: row.product_id,
  name: row.name,
  price: row.price,
  oldPrice: row.old_price ?? null,
  image: row.image,
  category: row.category,
  inStock: row.in_stock,
});

export const toUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  phone: row.phone ?? null,
  address: row.address ?? null,
  role: row.role,
  createdAt: row.created_at,
});

export const PRODUCT_COLUMNS =
  'id, name, description, price, old_price, image, category, brand, rating, reviews_count, in_stock, badge, created_at';

/** Parses ":id" style params. Returns null when it is not a positive integer. */
export const toId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 2147483647 ? n : null;
};
