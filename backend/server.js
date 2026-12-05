const cors = require("cors");
require("dotenv").config();

const express = require("express");
const crypto = require("crypto");
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(cors());
app.use(express.json());

const makeId = () => crypto.randomUUID();

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const toNumber = (value) => Number(value || 0);

const validQuantity = (value) =>
  Number.isFinite(Number(value)) && Number(value) > 0;

// =====================================================
// DATA MAPPING
// =====================================================

const mapProduct = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  category: row.category,
  unit: row.unit,
  untrackedStock: toNumber(row.untracked_stock),
  createdAt: row.created_at
});

const mapSupplier = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  contact: row.contact_person,
  phone: row.phone,
  email: row.email,
  address: row.address,
  createdAt: row.created_at
});

const mapBatch = (row) => ({
  id: row.id,
  productId: row.product_id,
  supplierId: row.supplier_id,
  batchCode: row.batch_code,
  quantity: toNumber(row.quantity),
  expirationDate: row.expiration_date,
  receivedDate: row.received_date,
  productName: row.product_name,
  supplierName: row.supplier_name,
  createdAt: row.created_at
});

// =====================================================
// HOME
// =====================================================

app.get("/", (req, res) => {
  res.json({
    message: "Stockwise Backend API is running!",
    status: "success"
  });
});

// =====================================================
// PRODUCTS
// =====================================================

app.get("/api/products", asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    "SELECT * FROM products ORDER BY created_at DESC"
  );

  res.json(rows.map(mapProduct));
}));

app.post("/api/products", asyncHandler(async (req, res) => {
  const { id, code, name, category, unit, untrackedStock } = req.body;

  if (!code || !name) {
    return res.status(400).json({
      message: "Kode dan nama produk wajib diisi."
    });
  }

  const productId = id || makeId();

  await db.query(
    `INSERT INTO products
      (id, code, name, category, unit, untracked_stock)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      productId,
      code,
      name,
      category || null,
      unit || null,
      toNumber(untrackedStock)
    ]
  );

  const [rows] = await db.query(
    "SELECT * FROM products WHERE id = ?",
    [productId]
  );

  res.status(201).json(mapProduct(rows[0]));
}));

app.put("/api/products/:id", asyncHandler(async (req, res) => {
  const { code, name, category, unit } = req.body;

  if (!code || !name) {
    return res.status(400).json({
      message: "Kode dan nama produk wajib diisi."
    });
  }

  const [result] = await db.query(
    `UPDATE products
     SET code = ?, name = ?, category = ?, unit = ?
     WHERE id = ?`,
    [code, name, category || null, unit || null, req.params.id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: "Produk tidak ditemukan."
    });
  }

  const [rows] = await db.query(
    "SELECT * FROM products WHERE id = ?",
    [req.params.id]
  );

  res.json(mapProduct(rows[0]));
}));

app.delete("/api/products/:id", asyncHandler(async (req, res) => {
  const [result] = await db.query(
    "DELETE FROM products WHERE id = ?",
    [req.params.id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: "Produk tidak ditemukan."
    });
  }

  res.json({ message: "Produk berhasil dihapus." });
}));

// =====================================================
// SUPPLIERS
// =====================================================

app.get("/api/suppliers", asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    "SELECT * FROM suppliers ORDER BY created_at DESC"
  );

  res.json(rows.map(mapSupplier));
}));

app.post("/api/suppliers", asyncHandler(async (req, res) => {
  const {
    id,
    code,
    name,
    contact,
    phone,
    email,
    address
  } = req.body;

  if (!code || !name) {
    return res.status(400).json({
      message: "Kode dan nama supplier wajib diisi."
    });
  }

  const supplierId = id || makeId();

  await db.query(
    `INSERT INTO suppliers
      (id, code, name, contact_person, phone, email, address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      supplierId,
      code,
      name,
      contact || null,
      phone || null,
      email || null,
      address || null
    ]
  );

  const [rows] = await db.query(
    "SELECT * FROM suppliers WHERE id = ?",
    [supplierId]
  );

  res.status(201).json(mapSupplier(rows[0]));
}));

app.put("/api/suppliers/:id", asyncHandler(async (req, res) => {
  const {
    code,
    name,
    contact,
    phone,
    email,
    address
  } = req.body;

  if (!code || !name) {
    return res.status(400).json({
      message: "Kode dan nama supplier wajib diisi."
    });
  }

  const [result] = await db.query(
    `UPDATE suppliers
     SET code = ?, name = ?, contact_person = ?,
         phone = ?, email = ?, address = ?
     WHERE id = ?`,
    [
      code,
      name,
      contact || null,
      phone || null,
      email || null,
      address || null,
      req.params.id
    ]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: "Supplier tidak ditemukan."
    });
  }

  const [rows] = await db.query(
    "SELECT * FROM suppliers WHERE id = ?",
    [req.params.id]
  );

  res.json(mapSupplier(rows[0]));
}));

app.delete("/api/suppliers/:id", asyncHandler(async (req, res) => {
  const [result] = await db.query(
    "DELETE FROM suppliers WHERE id = ?",
    [req.params.id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: "Supplier tidak ditemukan."
    });
  }

  res.json({ message: "Supplier berhasil dihapus." });
}));

// =====================================================
// BATCHES
// =====================================================

app.get("/api/batches", asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT
       b.*,
       p.name AS product_name,
       s.name AS supplier_name
     FROM batches b
     LEFT JOIN products p ON p.id = b.product_id
     LEFT JOIN suppliers s ON s.id = b.supplier_id
     ORDER BY b.received_date DESC, b.created_at DESC`
  );

  res.json(rows.map(mapBatch));
}));

// =====================================================
// TRANSACTIONS
// =====================================================

app.get("/api/transactions", asyncHandler(async (req, res) => {
  const [headers] = await db.query(
    `SELECT *
     FROM transactions
     ORDER BY transaction_date DESC, created_at DESC`
  );

  const [details] = await db.query(
    `SELECT
       td.*,
       p.name AS product_name,
       p.code AS product_code,
       b.batch_code
     FROM transaction_details td
     LEFT JOIN products p ON p.id = td.product_id
     LEFT JOIN batches b ON b.id = td.batch_id
     ORDER BY td.created_at ASC`
  );

  const result = headers.map((transaction) => ({
    id: transaction.id,
    type: transaction.transaction_type,
    date: transaction.transaction_date,
    reference: transaction.reference_number,
    notes: transaction.notes,
    details: details
      .filter((detail) => detail.transaction_id === transaction.id)
      .map((detail) => ({
        id: detail.id,
        productId: detail.product_id,
        productName: detail.product_name,
        productCode: detail.product_code,
        batchId: detail.batch_id,
        batchCode: detail.batch_code,
        quantity: toNumber(detail.quantity)
      }))
  }));

  res.json(result);
}));

// =====================================================
// STOCK IN
// =====================================================

app.post("/api/stock-in", asyncHandler(async (req, res) => {
  const {
    productId,
    supplierId,
    quantity,
    batchCode,
    expirationDate,
    receivedDate,
    date,
    reference,
    notes
  } = req.body;

  if (!productId || !validQuantity(quantity)) {
    return res.status(400).json({
      message: "Produk dan jumlah stok masuk wajib valid."
    });
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [products] = await connection.query(
      "SELECT * FROM products WHERE id = ? FOR UPDATE",
      [productId]
    );

    if (!products.length) {
      throw new Error("Produk tidak ditemukan.");
    }

    if (supplierId) {
      const [suppliers] = await connection.query(
        "SELECT id FROM suppliers WHERE id = ?",
        [supplierId]
      );

      if (!suppliers.length) {
        throw new Error("Supplier tidak ditemukan.");
      }
    }

    const transactionId = makeId();
    const quantityValue = Number(quantity);

    await connection.query(
      `INSERT INTO transactions
        (id, transaction_type, transaction_date, reference_number, notes)
       VALUES (?, 'IN', ?, ?, ?)`,
      [
        transactionId,
        date || new Date(),
        reference || null,
        notes || null
      ]
    );

    let batchId = null;

    if (batchCode || expirationDate) {
      batchId = makeId();

      await connection.query(
        `INSERT INTO batches
          (id, product_id, supplier_id, batch_code, quantity,
           expiration_date, received_date)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          batchId,
          productId,
          supplierId || null,
          batchCode || null,
          quantityValue,
          expirationDate || null,
          receivedDate || date || new Date()
        ]
      );
    } else {
      await connection.query(
        `UPDATE products
         SET untracked_stock = COALESCE(untracked_stock, 0) + ?
         WHERE id = ?`,
        [quantityValue, productId]
      );
    }

    await connection.query(
      `INSERT INTO transaction_details
        (id, transaction_id, product_id, batch_id, quantity)
       VALUES (?, ?, ?, ?, ?)`,
      [makeId(), transactionId, productId, batchId, quantityValue]
    );

    await connection.commit();

    res.status(201).json({
      message: "Stok masuk berhasil disimpan.",
      transactionId
    });

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

// =====================================================
// STOCK OUT
// =====================================================

app.post("/api/stock-out", asyncHandler(async (req, res) => {
  const {
    productId,
    quantity,
    date,
    method,
    reference,
    notes
  } = req.body;

  if (!productId || !validQuantity(quantity)) {
    return res.status(400).json({
      message: "Produk dan jumlah stok keluar wajib valid."
    });
  }

  const quantityValue = Number(quantity);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [products] = await connection.query(
      "SELECT * FROM products WHERE id = ? FOR UPDATE",
      [productId]
    );

    if (!products.length) {
      throw new Error("Produk tidak ditemukan.");
    }

    const product = products[0];

    const orderBy = method === "FEFO"
      ? "expiration_date IS NULL, expiration_date ASC, received_date ASC"
      : "received_date ASC, created_at ASC";

    const [batches] = await connection.query(
      `SELECT *
       FROM batches
       WHERE product_id = ? AND quantity > 0
       ORDER BY ${orderBy}
       FOR UPDATE`,
      [productId]
    );

    const batchStock = batches.reduce(
      (total, batch) => total + toNumber(batch.quantity),
      0
    );

    const untrackedStock = toNumber(product.untracked_stock);
    const availableStock = batchStock + untrackedStock;

    if (availableStock < quantityValue) {
      throw new Error(
        `Stok tidak mencukupi. Stok tersedia: ${availableStock}.`
      );
    }

    const transactionId = makeId();
    let remaining = quantityValue;
    const consumed = [];

    for (const batch of batches) {
      if (remaining <= 0) break;

      const available = toNumber(batch.quantity);
      const used = Math.min(available, remaining);

      if (used <= 0) continue;

      await connection.query(
        "UPDATE batches SET quantity = quantity - ? WHERE id = ?",
        [used, batch.id]
      );

      consumed.push({
        batchId: batch.id,
        quantity: used
      });

      remaining -= used;
    }

    if (remaining > 0) {
      await connection.query(
        `UPDATE products
         SET untracked_stock = untracked_stock - ?
         WHERE id = ?`,
        [remaining, productId]
      );

      consumed.push({
        batchId: null,
        quantity: remaining
      });
    }

    await connection.query(
      `INSERT INTO transactions
        (id, transaction_type, transaction_date, reference_number, notes)
       VALUES (?, 'OUT', ?, ?, ?)`,
      [
        transactionId,
        date || new Date(),
        reference || null,
        notes || null
      ]
    );

    for (const item of consumed) {
      await connection.query(
        `INSERT INTO transaction_details
          (id, transaction_id, product_id, batch_id, quantity)
         VALUES (?, ?, ?, ?, ?)`,
        [
          makeId(),
          transactionId,
          productId,
          item.batchId,
          item.quantity
        ]
      );
    }

    await connection.commit();

    res.status(201).json({
      message: "Stok keluar berhasil disimpan.",
      transactionId,
      consumed
    });

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}));

// =====================================================
// ERROR HANDLER
// =====================================================

app.use((error, req, res, next) => {
  console.error("API Error:", error);

  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      message: "Kode sudah digunakan. Gunakan kode yang berbeda."
    });
  }

  if (error.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({
      message: "Data terkait tidak ditemukan."
    });
  }

  res.status(500).json({
    message: error.message || "Terjadi kesalahan pada server."
  });
});

// =====================================================
// START SERVER
// =====================================================

app.listen(PORT, () => {
  console.log(`Stockwise server berjalan di http://localhost:${PORT}`);
  console.log("API siap digunakan.");
});
