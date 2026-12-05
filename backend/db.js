
require("dotenv").config();

const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");

// =====================================================
// KONFIGURASI SSL/TLS TIDB CLOUD
// =====================================================

const caPath = path.join(__dirname, "isrgrootx1.pem");

let sslConfig;

try {
  sslConfig = {
    ca: fs.readFileSync(caPath, "utf8"),
    minVersion: "TLSv1.2",
    rejectUnauthorized: true
  };

  console.log("Sertifikat CA berhasil dibaca.");
} catch (error) {
  console.error("Gagal membaca sertifikat CA:", error.message);
  throw error;
}

// =====================================================
// KONFIGURASI DATABASE
// =====================================================

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT || 4000),

  ssl: sslConfig,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// =====================================================
// TEST KONEKSI DATABASE
// =====================================================

async function testConnection() {
  let connection;

  try {
    connection = await db.getConnection();

    console.log("Stockwise berhasil terhubung ke database!");

  } catch (error) {
    console.error("Detail kegagalan koneksi:", {
      message: error.message,
      code: error.code,
      errno: error.errno,
      sqlState: error.sqlState,
      opensslErrorStack: error.opensslErrorStack
    });

  } finally {
    if (connection) {
      connection.release();
    }
  }
}

testConnection();

// =====================================================
// EXPORT DATABASE
// =====================================================

module.exports = db;
