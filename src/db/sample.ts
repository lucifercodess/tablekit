import type { Database } from 'sql.js'

/**
 * Creates a small fake store database. Every name and email is generated
 * ("Customer 001", "customer001@example.com"); none of it is real data.
 */
export function seedSample(db: Database) {
  db.run(`
    CREATE TABLE customers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      city TEXT,
      joined_at TEXT NOT NULL
    );
    CREATE TABLE products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL CHECK (price >= 0),
      stock INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );
    CREATE TABLE order_items (
      id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL
    );
  `)

  // A tiny seeded random generator keeps the sample identical on every load.
  let seed = 42
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]

  const cities = ['Northfield', 'Lakeside', 'Hillview', 'Riverton', 'Oakdale', 'Westbrook']
  const customers = db.prepare('INSERT INTO customers (name, email, city, joined_at) VALUES (?, ?, ?, ?)')
  for (let i = 1; i <= 120; i++) {
    const n = String(i).padStart(3, '0')
    const day = String(1 + Math.floor(rand() * 28)).padStart(2, '0')
    const month = String(1 + Math.floor(rand() * 12)).padStart(2, '0')
    customers.run([`Customer ${n}`, `customer${n}@example.com`, pick(cities), `2025-${month}-${day}`])
  }
  customers.free()

  const catalog: [string, string, number][] = [
    ['Desk lamp', 'Home', 24.5],
    ['Notebook', 'Office', 3.2],
    ['Water bottle', 'Outdoor', 12],
    ['Backpack', 'Outdoor', 48],
    ['Mug', 'Home', 8.75],
    ['Pen set', 'Office', 6.4],
    ['Headphones', 'Electronics', 79],
    ['USB cable', 'Electronics', 9.99],
    ['Plant pot', 'Home', 14],
    ['Sticky notes', 'Office', 2.5],
  ]
  const products = db.prepare('INSERT INTO products (name, category, price, stock) VALUES (?, ?, ?, ?)')
  for (const [name, category, price] of catalog) products.run([name, category, price, Math.floor(rand() * 200)])
  products.free()

  const statuses = ['pending', 'paid', 'shipped', 'delivered', 'cancelled']
  const orders = db.prepare('INSERT INTO orders (customer_id, status, created_at) VALUES (?, ?, ?)')
  const items = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)')
  for (let i = 1; i <= 400; i++) {
    const month = String(1 + Math.floor(rand() * 12)).padStart(2, '0')
    const day = String(1 + Math.floor(rand() * 28)).padStart(2, '0')
    orders.run([1 + Math.floor(rand() * 120), pick(statuses), `2026-${month}-${day}`])
    const lines = 1 + Math.floor(rand() * 3)
    for (let k = 0; k < lines; k++) {
      const p = 1 + Math.floor(rand() * catalog.length)
      items.run([i, p, 1 + Math.floor(rand() * 4), catalog[p - 1][2]])
    }
  }
  orders.free()
  items.free()
}

export const EXAMPLE_QUERY = `-- Revenue by category for delivered orders
SELECT p.category,
       COUNT(DISTINCT o.id) AS orders,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
JOIN products p ON p.id = oi.product_id
WHERE o.status = 'delivered'
GROUP BY p.category
ORDER BY revenue DESC;`
