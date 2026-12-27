// Adds sample products (only the ones that do not exist yet). Usage:  npm run db:seed
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool, { config } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMG = '/assets/images/';

const products = [
  // ---- Full set LPG cylinders ----
  { name: 'Total 13kg Gas Cylinder (Full Set)', category: 'LPG Cylinders', brand: 'Total', price: 285000, old_price: 310000, image: 'gas-cylinders/total gas cylinder 13kg.jpeg', rating: 4.8, reviews: 54, badge: 'best-seller', description: 'Brand new 13kg Total LPG cylinder, delivered full with regulator and hose pipe. Free delivery within Kasana Luwero.' },
  { name: 'Shell 6kg Gas Cylinder Full Kit', category: 'LPG Cylinders', brand: 'Shell', price: 195000, image: 'gas-cylinders/Shell 6kg gas cylinder full kit.jpeg', rating: 4.6, reviews: 38, badge: 'new', description: '6kg Shell cylinder complete kit, ideal for small households and rentals. Includes regulator and hose.' },
  { name: 'Oryx 12kg Gas Cylinder', category: 'LPG Cylinders', brand: 'Oryx', price: 270000, image: 'gas-cylinders/12kg oryx gas cylinder.webp', rating: 4.5, reviews: 29, description: 'Durable 12kg Oryx LPG cylinder, certified and leak tested before delivery.' },
  { name: 'Stabex 13kg Gas Cylinder', category: 'LPG Cylinders', brand: 'Stabex', price: 265000, image: 'gas-cylinders/stabex 13kg gas cylinder.webp', rating: 4.4, reviews: 21, description: 'Stabex 13kg cylinder, a reliable choice for home and restaurant cooking.' },
  { name: 'Hass 13kg Gas Cylinder', category: 'LPG Cylinders', brand: 'Hass', price: 275000, image: 'gas-cylinders/Hass 13kg gas cylinder.jpeg', rating: 4.3, reviews: 17, description: 'Hass Petroleum 13kg LPG cylinder with full safety certification.' },
  { name: 'Hashi 6kg Gas Cylinder Full Kit', category: 'LPG Cylinders', brand: 'Hashi', price: 185000, old_price: 200000, image: 'gas-cylinders/Hashi 6kgs gas cylinder full kit.jpeg', rating: 4.2, reviews: 12, badge: 'discount', description: 'Compact 6kg Hashi cylinder kit with regulator, perfect for small kitchens.' },
  { name: 'Taifa 13kg Gas Cylinder', category: 'LPG Cylinders', brand: 'Taifa', price: 262000, image: 'gas-cylinders/Taifa gas cylinder 13kg.jpeg', rating: 4.1, reviews: 9, description: 'Taifa 13kg cylinder, strong steel body and quality valve.' },
  { name: 'Rubis 25kg Gas Cylinder', category: 'LPG Cylinders', brand: 'Rubis', price: 520000, image: 'gas-cylinders/25kg Rubis gas cylinder.jpeg', rating: 4.7, reviews: 15, description: '25kg commercial cylinder for restaurants, hotels and small industries.' },
  // ---- Refills ----
  { name: '6kg Gas Refill', category: 'Refill', brand: 'RonVick', price: 32000, image: '6kg Gas Cylinder.jpg', rating: 4.9, reviews: 88, badge: 'best-seller', description: 'Bring your empty 6kg cylinder (any brand) or have us collect it. Refilled and delivered free in Kasana Luwero.' },
  { name: '13kg Gas Refill', category: 'Refill', brand: 'RonVick', price: 68000, image: 'gas-cylinders/total 13kg refill gas.jpeg', rating: 4.8, reviews: 71, description: 'Refill for any 13kg cylinder. Fast, safe and delivered to your door.' },
  { name: '11kg Motor Gas Steel Bottle Refill', category: 'Refill', brand: 'RonVick', price: 60000, image: '11kg motor gas steel bottle refill.jpg', rating: 4.4, reviews: 11, description: 'Refill for 11kg steel gas bottles.' },
  // ---- Accessories ----
  { name: 'Propane Gas Regulator', category: 'Accessories', brand: 'RonVick', price: 35000, image: 'accessories/Propane gas regulator.jpg', rating: 4.5, reviews: 33, description: 'High quality low-pressure regulator that fits all standard LPG cylinders.' },
  { name: 'Pigtail Hose Pipe', category: 'Accessories', brand: 'RonVick', price: 18000, image: 'accessories/Pigtail Hose Pipe.jpg', rating: 4.3, reviews: 19, description: 'Flexible reinforced gas hose pipe, safe and durable.' },
  { name: 'Gas Cylinder Trolley', category: 'Accessories', brand: 'RonVick', price: 95000, image: 'accessories/Gas Cylinder Trolley.jpg', rating: 4.6, reviews: 8, badge: 'new', description: 'Heavy duty trolley that makes moving 13kg and 25kg cylinders easy.' },
  { name: '4 Burner Gas Cooker (Stainless Steel)', category: 'Accessories', brand: 'RonVick', price: 480000, old_price: 520000, image: 'accessories/Stove 4 Burner Gas Cooker Inox Stainless Steel Bulit In Hobs.jpg', rating: 4.7, reviews: 14, badge: 'discount', description: 'Stainless steel built-in 4 burner gas cooker with auto ignition.' },
  { name: 'Gas Cooker Burner', category: 'Accessories', brand: 'RonVick', price: 45000, image: 'accessories/cooker gas burner.jpg', rating: 4.2, reviews: 10, description: 'Single burner gas cooker, compact and efficient.' },
  // ---- Safety ----
  { name: 'Digital Gas Leak Detector', category: 'Safety Equipment', brand: 'RonVick', price: 59999, image: 'accessories/gas leak detector.jpg', rating: 4.8, reviews: 26, badge: 'best-seller', description: 'Detects LPG leaks early and sounds an alarm. Essential for every kitchen.' },
  { name: 'Gas Safety Kit', category: 'Safety Equipment', brand: 'RonVick', price: 75000, image: 'accessories/safety kit.jpg', rating: 4.5, reviews: 13, description: 'Complete safety kit for home and workshop gas installations.' },
  { name: 'Industrial Face Mask', category: 'Safety Equipment', brand: 'RonVick', price: 25000, image: 'gas-safety-gear/industrial face mask.jpg', rating: 4.1, reviews: 6, description: 'Protective industrial face mask for handling gas and chemicals.' },
];

let added = 0;
let missingImages = 0;

try {
  for (const p of products) {
    const imagePath = IMG + p.image;
    if (!fs.existsSync(path.join(config.frontendDir, imagePath))) {
      console.warn(`  (image not found on disk: ${imagePath})`);
      missingImages++;
    }
    const { rowCount } = await pool.query(
      `INSERT INTO products (name, description, price, old_price, image, category, brand, rating, reviews_count, in_stock, badge)
       SELECT $1::varchar,$2::text,$3::numeric,$4::numeric,$5::text,$6::varchar,$7::varchar,$8::numeric,$9::int,TRUE,$10::varchar
       WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = $1::varchar)`,
      [p.name, p.description, p.price, p.old_price ?? null, imagePath, p.category, p.brand, p.rating, p.reviews, p.badge ?? null],
    );
    added += rowCount;
  }
  console.log(`Seed finished: ${added} product(s) added, ${products.length - added} already existed.`);
  if (missingImages) console.log(`${missingImages} image path(s) do not exist, fix them in the admin panel.`);
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
