/* =====================================================
   STOCKWISE - WAREHOUSE MANAGEMENT
   Frontend prototype
===================================================== */

(() => {
  "use strict";

  /* =====================================================
     1. STORAGE & HELPERS
  ===================================================== */

  const STORAGE = {
    products: "stockwise_data",
    suppliers: "stockwise_suppliers",
    batches: "stockwise_batches",
    transactions: "stockwise_transactions",
    accounts: "stockwise_accounts",
    settings: "stockwise_settings",
    reminders: "stockwise_reminders",
    theme: "stockwise_theme",
    profile: "stockwise_admin_profile"
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  function read(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function today() {
    const date = new Date();
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
      .toISOString()
      .slice(0, 10);
  }

  function formatDate(date) {
    if (!date) return "-";

    const parsed = new Date(date + "T00:00:00");

    if (Number.isNaN(parsed.getTime())) return date;

    return parsed.toLocaleDateString(
      settings.language === "en" ? "en-US" : "id-ID",
      {
        day: "2-digit",
        month: "short",
        year: "numeric"
      }
    );
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function loadArray(key) {
    const value = read(key, []);
    return Array.isArray(value) ? value : [];
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3200);
  }

  function getDaysUntil(date) {
    if (!date) return null;

    const target = new Date(date + "T00:00:00");
    const current = new Date(today() + "T00:00:00");

    return Math.round((target - current) / 86400000);
  }

  function emptyRow(columns, message = t("no_data")) {
    return `<tr><td colspan="${columns}" class="empty-state">${escapeHTML(message)}</td></tr>`;
  }

  /* =====================================================
     2. APPLICATION DATA
  ===================================================== */

  const API_BASE_URL = "http://localhost:3000/api";
  let products = [];
  let suppliers = [];
  let batches = [];
  let transactions = [];
  let accounts = loadArray(STORAGE.accounts);
  let reminders = loadArray(STORAGE.reminders);

  let settings = {
    method: "FIFO",
    expirationThreshold: 30,
    language: "id",
    notifications: true,
    ...read(STORAGE.settings, {})
  };

  let currentUser = null;
  let authMode = "signin";
  let editingProductId = null;
  let editingSupplierId = null;
  let profilePhoto = "";

  function persistData() {
    save(STORAGE.accounts, accounts);
    save(STORAGE.settings, settings);
    save(STORAGE.reminders, reminders);
  }

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || `API error (${response.status})`);
    return payload;
  }

  function normalizeDate(value) {
    if (!value) return "";
    if (typeof value === "string") return value.slice(0, 10);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
  }

  function getApiErrorMessage(error) {
    const message = error?.message || "";
    if (/failed to fetch|networkerror/i.test(message)) {
      return settings.language === "en"
        ? "Cannot connect to the server. Make sure the backend is running."
        : "Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.";
    }
    return message || (settings.language === "en" ? "An unexpected error occurred." : "Terjadi kesalahan.");
  }

  async function loadInventoryData() {
    const [productRows, supplierRows, batchRows, headerRows] = await Promise.all([
      apiRequest("/products"), apiRequest("/suppliers"),
      apiRequest("/batches"), apiRequest("/transactions")
    ]);
    products = (Array.isArray(productRows) ? productRows : []).map(item => ({
      ...item, untrackedStock: Number(item.untrackedStock || 0)
    }));
    suppliers = Array.isArray(supplierRows) ? supplierRows : [];
    batches = (Array.isArray(batchRows) ? batchRows : []).map(item => ({
      ...item, quantity: Number(item.quantity || 0),
      expirationDate: normalizeDate(item.expirationDate),
      receivedDate: normalizeDate(item.receivedDate)
    }));
    transactions = [];
    for (const header of (Array.isArray(headerRows) ? headerRows : [])) {
      const type = String(header.type || "").toUpperCase() === "IN" ? "Stock In" : "Stock Out";
      const dateISO = normalizeDate(header.date);
      for (const detail of (Array.isArray(header.details) ? header.details : [])) {
        const batch = batches.find(item => item.id === detail.batchId);
        transactions.push({
          id: `${header.id}-${detail.id || detail.batchId || detail.productId}`,
          dateISO, date: dateISO ? formatDate(dateISO) : "-",
          type,
          productId: detail.productId,
          quantity: Number(detail.quantity || 0),
          method: header.method || (type === "Stock In" ? "IN" : "-"),
          reference: header.reference || "-",
          supplierId: batch?.supplierId || "",
          batch: detail.batchCode || batch?.batchCode || "-",
          expirationDate: normalizeDate(batch?.expirationDate),
          notes: header.notes || ""
        });
      }
    }
    transactions.sort((a, b) => (b.dateISO || "").localeCompare(a.dateISO || ""));
  }

  /* =====================================================
     3. LANGUAGE
  ===================================================== */

  const translations = {
    id: {
      warehouse_management: "Sistem Manajemen Gudang",
      warehouse_overview: "RINGKASAN GUDANG",
      dashboard: "Dashboard",
      inventory: "Inventaris",
      suppliers: "Supplier",
      stock_in: "Stok Masuk",
      stock_out: "Stok Keluar",
      expiration: "Kedaluwarsa",
      transactions: "Riwayat Transaksi",
      reports: "Laporan",
      settings: "Pengaturan",
      logout: "Keluar",

      transactions: "Riwayat Transaksi",
      reports: "Laporan",
      settings: "Pengaturan",
      logout: "Keluar",

      sign_in: "Masuk",
      create_account: "Buat Akun",
      email_phone_username: "Email / Nomor Telepon / Username",
      enter_email_phone: "Masukkan email atau nomor telepon",
      enter_password: "Masukkan password",
      password: "Password",
      auth_hint: "Belum punya akun? Pilih Buat Akun untuk mendaftar.",
      demo_account: "Demo: admin / admin123",

      welcome: "Selamat datang kembali!",
      dashboard_subtitle: "Berikut ringkasan gudang kamu hari ini.",
      total_products: "Total Produk",
      total_stock: "Total Stok",
      expiring_soon: "Segera Kedaluwarsa",
      expired_items: "Produk Kedaluwarsa",
      product_code_name: "Kode produk dan nama produk",
      recent_activity: "Aktivitas Terbaru",
      recent_activity_subtitle: "Pergerakan stok terakhir di gudang.",
      view_all: "Lihat semua",

      product_inventory: "Inventaris Produk",
      inventory_subtitle: "Kelola semua produk di gudang kamu.",
      add_product: "Tambah Produk",
      search_product: "Cari kode atau nama produk",
      all_categories: "Semua Kategori",
      product_code: "Kode Produk",
      product_name: "Nama Produk",
      category: "Kategori",
      unit: "Satuan",
      action: "Aksi",
      category_placeholder: "contoh: Makanan, Elektronik",
      unit_placeholder: "pcs, box, kg",
      save_product: "Simpan Produk",

      supplier_management: "Manajemen Supplier",
      supplier_subtitle: "Kelola kontak supplier kamu.",
      add_supplier: "Tambah Supplier",
      search_supplier: "Cari supplier",
      supplier_code: "Kode Supplier",
      supplier_name: "Nama Supplier",
      contact_person: "Nama Kontak",
      phone: "Telepon",
      email: "Email",
      email_optional: "Email (opsional)",
      address: "Alamat",
      save_supplier: "Simpan Supplier",

      record_stock_in: "Catat Stok Masuk",
      stock_in_subtitle: "Tambahkan stok masuk ke inventaris.",
      record_stock_out: "Catat Stok Keluar",
      stock_out_subtitle: "Catat stok keluar dari inventaris.",
      product: "Produk",
      supplier: "Supplier",
      select_supplier_optional: "Pilih supplier (opsional)",
      quantity: "Jumlah",
      batch_number: "Nomor Batch",
      batch_placeholder: "contoh: BATCH-001",
      expiration_date: "Tanggal Kedaluwarsa",
      received_date: "Tanggal Masuk",
      issue_date: "Tanggal Keluar",
      method: "Metode",
      reference: "Referensi",
      notes: "Catatan",

      priority_7_days: "Prioritas (≤ 7 hari)",
      search_product_batch: "Cari produk atau batch",
      all_status: "Semua Status",
      priority: "Prioritas",
      remaining_stock: "Sisa Stok",
      days_remaining: "Sisa Hari",
      status: "Status",
      expired: "Kedaluwarsa",
      urgent: "Mendesak",
      safe: "Aman",

      all_transactions: "Semua Transaksi",
      date_time: "Tanggal & Waktu",
      type: "Tipe",
      batch: "Batch",

      inventory_report: "Laporan Inventaris",
      start_date: "Tanggal Mulai",
      end_date: "Tanggal Akhir",
      total_stock_in: "Total Stok Masuk",
      total_stock_out: "Total Stok Keluar",
      generate_report: "Buat Laporan",

      profile: "Profil",
      profile_subtitle: "Informasi akun kamu.",
      profile_picture: "Foto Profil",
      full_name: "Nama Lengkap",
      username: "Username",
      phone_number: "Nomor Telepon",
      change_password: "Ubah Password",
      password_keep_current: "Kosongkan jika tidak ingin mengubah password",
      save_profile: "Simpan Profil",

      preferences: "Preferensi",
      appearance: "Tampilan",
      appearance_subtitle: "Ubah antara mode terang dan gelap.",
      default_stock_method: "Metode Pengeluaran Stok Default",
      expiration_threshold: "Batas Segera Kedaluwarsa (hari)",
      display_language: "Bahasa Tampilan",
      save_settings: "Simpan Pengaturan",

      notifications: "Notifikasi",
      notifications_subtitle: "Pengingat kedaluwarsa akan muncul saat Stockwise sedang dibuka.",
      enable_notifications: "Aktifkan Notifikasi Browser",
      notifications_enabled: "Notifikasi browser aktif.",
      notifications_disabled: "Notifikasi browser belum aktif.",

      cancel: "Batal",
      save: "Simpan",
      no_data: "Belum ada data",
      stock_in_success: "Stok berhasil ditambahkan.",
      stock_out_success: "Stok berhasil dikeluarkan.",
      insufficient_stock: "Stok tidak mencukupi.",
      saved_success: "Data berhasil disimpan.",
      login_error: "Username atau password salah.",
      account_exists: "Akun sudah terdaftar.",
      register_success: "Akun berhasil dibuat. Silakan masuk.",
      complete_fields: "Lengkapi semua kolom yang wajib diisi.",
      product_code_exists: "Kode produk sudah digunakan.",
      supplier_code_exists: "Kode supplier sudah digunakan.",
      product_deleted: "Produk berhasil dihapus.",
      supplier_deleted: "Supplier berhasil dihapus.",
      confirm_delete_product: "Yakin ingin menghapus produk ini?",
      confirm_delete_supplier: "Yakin ingin menghapus supplier ini?",
      profile_saved: "Profil berhasil diperbarui.",
      settings_saved: "Pengaturan berhasil disimpan.",
      password_updated: "Password berhasil diperbarui.",
      password_demo_warning: "Password akun demo tidak dapat diubah dari sini.",
      select_image: "Pilih file gambar yang valid.",
      days_left: "hari lagi",
      days_overdue: "hari lewat",
      stock_added: "Stok masuk",
      stock_removed: "Stok keluar",
      report_generated: "Laporan berhasil diperbarui.",
      invalid_date_range: "Tanggal mulai tidak boleh melewati tanggal akhir.",
      no_product: "Belum ada produk. Tambahkan produk terlebih dahulu.",
      no_supplier: "Belum ada supplier.",
      language_changed: "Bahasa berhasil diubah."
    },

    en: {
      warehouse_management: "Warehouse Management System",
      warehouse_overview: "WAREHOUSE OVERVIEW",
      dashboard: "Dashboard",
      inventory: "Inventory",
      suppliers: "Suppliers",
      stock_in: "Stock In",
      stock_out: "Stock Out",
      expiration: "Expiration",
      transactions: "Transaction History",
      reports: "Reports",
      settings: "Settings",
      logout: "Log Out",

      sign_in: "Sign In",
      create_account: "Create Account",
      email_phone_username: "Email / Phone Number / Username",
      enter_email_phone: "Enter email or phone number",
      enter_password: "Enter password",
      password: "Password",
      auth_hint: "Don't have an account? Choose Create Account to register.",
      demo_account: "Demo: admin / admin123",

      welcome: "Welcome back!",
      dashboard_subtitle: "Here is your warehouse summary today.",
      total_products: "Total Products",
      total_stock: "Total Stock",
      expiring_soon: "Expiring Soon",
      expired_items: "Expired Items",
      product_code_name: "Product code and product name",
      recent_activity: "Recent Activity",
      recent_activity_subtitle: "Your latest warehouse stock movements.",
      view_all: "View all",

      product_inventory: "Product Inventory",
      inventory_subtitle: "Manage all products in your warehouse.",
      add_product: "Add Product",
      search_product: "Search product code or name",
      all_categories: "All Categories",
      product_code: "Product Code",
      product_name: "Product Name",
      category: "Category",
      unit: "Unit",
      action: "Action",
      category_placeholder: "e.g. Food, Electronic",
      unit_placeholder: "pcs, box, kg",
      save_product: "Save Product",

      supplier_management: "Supplier Management",
      supplier_subtitle: "Manage your supplier contacts.",
      add_supplier: "Add Supplier",
      search_supplier: "Search supplier",
      supplier_code: "Supplier Code",
      supplier_name: "Supplier Name",
      contact_person: "Contact Person",
      phone: "Phone",
      email: "Email",
      email_optional: "Email (optional)",
      address: "Address",
      save_supplier: "Save Supplier",

      record_stock_in: "Record Stock In",
      stock_in_subtitle: "Add incoming stock to inventory.",
      record_stock_out: "Record Stock Out",
      stock_out_subtitle: "Record outgoing stock from inventory.",
      product: "Product",
      supplier: "Supplier",
      select_supplier_optional: "Select supplier (optional)",
      quantity: "Quantity",
      batch_number: "Batch Number",
      batch_placeholder: "e.g. BATCH-001",
      expiration_date: "Expiration Date",
      received_date: "Received Date",
      issue_date: "Issue Date",
      method: "Method",
      reference: "Reference",
      notes: "Notes",

      sign_in: "Masuk",
      create_account: "Buat Akun",
      email_phone_username: "Email / Nomor Telepon / Username",
      enter_email_phone: "Masukkan email atau nomor telepon",
      enter_password: "Masukkan password",
      password: "Password",
      auth_hint: "Belum punya akun? Pilih Buat Akun untuk mendaftar.",
      demo_account: "Demo: admin / admin123",

      welcome: "Selamat datang kembali!",
      dashboard_subtitle: "Berikut ringkasan gudang kamu hari ini.",
      total_products: "Total Produk",
      total_stock: "Total Stok",
      expiring_soon: "Segera Kedaluwarsa",
      expired_items: "Produk Kedaluwarsa",
      product_code_name: "Kode produk dan nama produk",
      recent_activity: "Aktivitas Terbaru",
      recent_activity_subtitle: "Pergerakan stok terakhir di gudang.",
      view_all: "Lihat semua",

      product_inventory: "Inventaris Produk",
      inventory_subtitle: "Kelola semua produk di gudang kamu.",
      add_product: "Tambah Produk",
      search_product: "Cari kode atau nama produk",
      all_categories: "Semua Kategori",
      product_code: "Kode Produk",
      product_name: "Nama Produk",
      category: "Kategori",
      unit: "Satuan",
      action: "Aksi",
      category_placeholder: "contoh: Makanan, Elektronik",
      unit_placeholder: "pcs, box, kg",
      save_product: "Simpan Produk",

      supplier_management: "Manajemen Supplier",
      supplier_subtitle: "Kelola kontak supplier kamu.",
      add_supplier: "Tambah Supplier",
      search_supplier: "Cari supplier",
      supplier_code: "Kode Supplier",
      supplier_name: "Nama Supplier",
      contact_person: "Nama Kontak",
      phone: "Telepon",
      email: "Email",
      email_optional: "Email (opsional)",
      address: "Alamat",
      save_supplier: "Simpan Supplier",

      record_stock_in: "Catat Stok Masuk",
      stock_in_subtitle: "Tambahkan stok masuk ke inventaris.",
      record_stock_out: "Catat Stok Keluar",
      stock_out_subtitle: "Catat stok keluar dari inventaris.",
      product: "Produk",
      supplier: "Supplier",
      select_supplier_optional: "Pilih supplier (opsional)",
      quantity: "Jumlah",
      batch_number: "Nomor Batch",
      batch_placeholder: "contoh: BATCH-001",
      expiration_date: "Tanggal Kedaluwarsa",
      received_date: "Tanggal Masuk",
      issue_date: "Tanggal Keluar",
      method: "Metode",
      reference: "Referensi",
      notes: "Catatan",

      priority_7_days: "Prioritas (≤ 7 hari)",
      search_product_batch: "Cari produk atau batch",
      all_status: "Semua Status",
      priority: "Prioritas",
      remaining_stock: "Sisa Stok",
      days_remaining: "Sisa Hari",
      status: "Status",
      expired: "Kedaluwarsa",
      urgent: "Mendesak",
      safe: "Aman",

      all_transactions: "Semua Transaksi",
      date_time: "Tanggal & Waktu",
      type: "Tipe",
      batch: "Batch",

      inventory_report: "Laporan Inventaris",
      start_date: "Tanggal Mulai",
      end_date: "Tanggal Akhir",
      total_stock_in: "Total Stok Masuk",
      total_stock_out: "Total Stok Keluar",
      generate_report: "Buat Laporan",

      profile: "Profil",
      profile_subtitle: "Informasi akun kamu.",
      profile_picture: "Foto Profil",
      full_name: "Nama Lengkap",
      username: "Username",
      phone_number: "Nomor Telepon",
      change_password: "Ubah Password",
      password_keep_current: "Kosongkan jika tidak ingin mengubah password",
      save_profile: "Simpan Profil",

      preferences: "Preferensi",
      appearance: "Tampilan",
      appearance_subtitle: "Ubah antara mode terang dan gelap.",
      default_stock_method: "Metode Pengeluaran Stok Default",
      expiration_threshold: "Batas Segera Kedaluwarsa (hari)",
      display_language: "Bahasa Tampilan",
      save_settings: "Simpan Pengaturan",

      notifications: "Notifikasi",
      notifications_subtitle: "Pengingat kedaluwarsa akan muncul saat Stockwise sedang dibuka.",
      enable_notifications: "Aktifkan Notifikasi Browser",
      notifications_enabled: "Notifikasi browser aktif.",
      notifications_disabled: "Notifikasi browser belum aktif.",

      cancel: "Batal",
      save: "Simpan",
      no_data: "Belum ada data",
      stock_in_success: "Stok berhasil ditambahkan.",
      stock_out_success: "Stok berhasil dikeluarkan.",
      insufficient_stock: "Stok tidak mencukupi.",
      saved_success: "Data berhasil disimpan.",
      login_error: "Username atau password salah.",
      account_exists: "Akun sudah terdaftar.",
      register_success: "Akun berhasil dibuat. Silakan masuk.",
      complete_fields: "Lengkapi semua kolom yang wajib diisi.",
      product_code_exists: "Kode produk sudah digunakan.",
      supplier_code_exists: "Kode supplier sudah digunakan.",
      product_deleted: "Produk berhasil dihapus.",
      supplier_deleted: "Supplier berhasil dihapus.",
      confirm_delete_product: "Yakin ingin menghapus produk ini?",
      confirm_delete_supplier: "Yakin ingin menghapus supplier ini?",
      profile_saved: "Profil berhasil diperbarui.",
      settings_saved: "Pengaturan berhasil disimpan.",
      password_updated: "Password berhasil diperbarui.",
      password_demo_warning: "Password akun demo tidak dapat diubah dari sini.",
      select_image: "Pilih file gambar yang valid.",
      days_left: "hari lagi",
      days_overdue: "hari lewat",
      stock_added: "Stok masuk",
      stock_removed: "Stok keluar",
      report_generated: "Laporan berhasil diperbarui.",
      invalid_date_range: "Tanggal mulai tidak boleh melewati tanggal akhir.",
      no_product: "Belum ada produk. Tambahkan produk terlebih dahulu.",
      no_supplier: "Belum ada supplier.",
      language_changed: "Bahasa berhasil diubah."
    },

    en: {
      warehouse_management: "Warehouse Management System",
      warehouse_overview: "WAREHOUSE OVERVIEW",
      dashboard: "Dashboard",
      inventory: "Inventory",
      suppliers: "Suppliers",
      stock_in: "Stock In",
      stock_out: "Stock Out",
      expiration: "Expiration",
      transactions: "Transaction History",
      reports: "Reports",
      settings: "Settings",
      logout: "Log Out",

      sign_in: "Sign In",
      create_account: "Create Account",
      email_phone_username: "Email / Phone Number / Username",
      enter_email_phone: "Enter email or phone number",
      enter_password: "Enter password",
      password: "Password",
      auth_hint: "Don't have an account? Choose Create Account to register.",
      demo_account: "Demo: admin / admin123",

      welcome: "Welcome back!",
      dashboard_subtitle: "Here is your warehouse summary today.",
      total_products: "Total Products",
      total_stock: "Total Stock",
      expiring_soon: "Expiring Soon",
      expired_items: "Expired Items",
      product_code_name: "Product code and product name",
      recent_activity: "Recent Activity",
      recent_activity_subtitle: "Your latest warehouse stock movements.",
      view_all: "View all",

      product_inventory: "Product Inventory",
      inventory_subtitle: "Manage all products in your warehouse.",
      add_product: "Add Product",
      search_product: "Search product code or name",
      all_categories: "All Categories",
      product_code: "Product Code",
      product_name: "Product Name",
      category: "Category",
      unit: "Unit",
      action: "Action",
      category_placeholder: "e.g. Food, Electronic",
      unit_placeholder: "pcs, box, kg",
      save_product: "Save Product",

      supplier_management: "Supplier Management",
      supplier_subtitle: "Manage your supplier contacts.",
      add_supplier: "Add Supplier",
      search_supplier: "Search supplier",
      supplier_code: "Supplier Code",
      supplier_name: "Supplier Name",
      contact_person: "Contact Person",
      phone: "Phone",
      email: "Email",
      email_optional: "Email (optional)",
      address: "Address",
      save_supplier: "Save Supplier",

      record_stock_in: "Record Stock In",
      stock_in_subtitle: "Add incoming stock to inventory.",
      record_stock_out: "Record Stock Out",
      stock_out_subtitle: "Record outgoing stock from inventory.",
      product: "Product",
      supplier: "Supplier",
      select_supplier_optional: "Select supplier (optional)",
      quantity: "Quantity",
      batch_number: "Batch Number",
      batch_placeholder: "e.g. BATCH-001",
      expiration_date: "Expiration Date",
      received_date: "Received Date",
      issue_date: "Issue Date",
      method: "Method",
      reference: "Reference",
      notes: "Notes",

            expiration_date: "Expiration Date",
      received_date: "Received Date",
      issue_date: "Stock Out Date",
      method: "Method",
      reference: "Reference",
      notes: "Notes",

      priority_7_days: "Priority (≤ 7 days)",
      search_product_batch: "Search product or batch",
      all_status: "All Status",
      priority: "Priority",
      remaining_stock: "Remaining Stock",
      days_remaining: "Days Remaining",
      status: "Status",
      expired: "Expired",
      urgent: "Urgent",
      safe: "Safe",

      all_transactions: "All Transactions",
      date_time: "Date & Time",
      type: "Type",
      batch: "Batch",

      inventory_report: "Inventory Report",
      start_date: "Start Date",
      end_date: "End Date",
      total_stock_in: "Total Stock In",
      total_stock_out: "Total Stock Out",
      generate_report: "Generate Report",

      profile: "Profile",
      profile_subtitle: "Your account information.",
      profile_picture: "Profile Picture",
      full_name: "Full Name",
      username: "Username",
      phone_number: "Phone Number",
      change_password: "Change Password",
      password_keep_current: "Leave blank to keep current password",
      save_profile: "Save Profile",

      preferences: "Preferences",
      appearance: "Appearance",
      appearance_subtitle: "Switch between light and dark mode.",
      default_stock_method: "Default Stock Out Method",
      expiration_threshold: "Expiring Soon Threshold (days)",
      display_language: "Display Language",
      save_settings: "Save Settings",

      notifications: "Notifications",
      notifications_subtitle: "Expiration reminders will appear while Stockwise is open.",
      enable_notifications: "Enable Browser Notifications",
      notifications_enabled: "Browser notifications are enabled.",
      notifications_disabled: "Browser notifications are not enabled.",

      cancel: "Cancel",
      save: "Save",
      no_data: "No data available",
      stock_in_success: "Stock added successfully.",
      stock_out_success: "Stock removed successfully.",
      insufficient_stock: "Insufficient stock.",
      saved_success: "Data saved successfully.",
      login_error: "Incorrect username or password.",
      account_exists: "Account already exists.",
      register_success: "Account created. Please sign in.",
      complete_fields: "Please complete all required fields.",
      product_code_exists: "Product code is already in use.",
      supplier_code_exists: "Supplier code is already in use.",
      product_deleted: "Product deleted successfully.",
      supplier_deleted: "Supplier deleted successfully.",
      confirm_delete_product: "Are you sure you want to delete this product?",
      confirm_delete_supplier: "Are you sure you want to delete this supplier?",
      profile_saved: "Profile updated successfully.",
      settings_saved: "Settings saved successfully.",
      password_updated: "Password updated successfully.",
      password_demo_warning: "The demo account password cannot be changed here.",
      select_image: "Please select a valid image file.",
      days_left: "days left",
      days_overdue: "days overdue",
      stock_added: "Stock In",
      stock_removed: "Stock Out",
      report_generated: "Report updated successfully.",
      invalid_date_range: "Start date cannot be after end date.",
      no_product: "No products yet. Add a product first.",
      no_supplier: "No suppliers yet.",
      language_changed: "Language changed successfully."
    }
  };

  function t(key) {
    return translations[settings.language]?.[key] ||
      translations.id[key] ||
      key;
  }

  const pageTitleKeys = {
    dashboard: "dashboard",
    inventory: "inventory",
    suppliers: "suppliers",
    "stock-in": "stock_in",
    "stock-out": "stock_out",
    expiration: "expiration",
    transactions: "transactions",
    reports: "reports",
    settings: "settings"
  };

  function applyLanguage() {
    document.documentElement.lang = settings.language;

    $$("[data-i18n]").forEach((element) => {
      const key = element.dataset.i18n;
      const translated = translations[settings.language]?.[key];

      if (translated) {
        element.textContent = translated;
      }
    });

    $$("[data-i18n-placeholder]").forEach((element) => {
      const key = element.dataset.i18nPlaceholder;
      const translated = translations[settings.language]?.[key];

      if (translated) {
        element.placeholder = translated;
      }
    });

    const languageSelect = $("#display-language");
    if (languageSelect) languageSelect.value = settings.language;

    const activePage = $(".nav-link.active")?.dataset.page;
    if (activePage) {
      $("#page-title").textContent = t(pageTitleKeys[activePage] || activePage);
    }

    updateNotificationState();
    renderAll();
  }

  /* =====================================================
     4. AUTHENTICATION
  ===================================================== */

  function showLogin() {
    $("#login-page").style.display = "grid";
    $(".app").classList.remove("logged-in");
  }

  function updateTopUser() {
    if (!currentUser) return;

    const profile = getCurrentProfile();
    const name = profile.fullName || profile.username || currentUser.username;

    $("#top-username").textContent = name;

    const avatar = $("#top-avatar");

    if (avatar) {
      if (profilePhoto) {
        avatar.innerHTML = "";
        avatar.style.backgroundImage = `url("${profilePhoto}")`;
        avatar.style.backgroundSize = "cover";
        avatar.style.backgroundPosition = "center";
        avatar.textContent = "";
      } else {
        avatar.style.backgroundImage = "none";
        avatar.textContent = name.charAt(0).toUpperCase();
      }
    }
  }

  function enterApp(user) {
    currentUser = user;

    $("#login-page").style.display = "none";
    $(".app").classList.add("logged-in");

    const profile = getCurrentProfile();
    profilePhoto = profile.profilePhoto || "";

    renderProfile();
    updateTopUser();
    renderAll();
    checkReminders();

    openPage("dashboard");
  }

  function switchAuthMode(mode) {
    authMode = mode;

    $$("[data-auth-tab]").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.authTab === mode);
    });

    $("#auth-submit").textContent =
      mode === "signin" ? t("sign_in") : t("create_account");

    $("#auth-hint").textContent = mode === "signin"
      ? t("auth_hint")
      : settings.language === "en"
        ? "Create an account using your email or phone number and password."
        : "Daftar menggunakan email atau nomor telepon dan password.";

    $("#login-error").textContent = "";
    $("#login-error").style.color = "";
  }

  $$("[data-auth-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      switchAuthMode(tab.dataset.authTab);
    });
  });

  $("#login-form").addEventListener("submit", (event) => {
    event.preventDefault();

    const username = $("#login-username").value.trim().toLowerCase();
    const password = $("#login-password").value;

    const error = $("#login-error");

    error.textContent = "";
    error.style.color = "";

    if (!username || !password) {
      error.textContent = t("complete_fields");
      return;
    }

    if (authMode === "signup") {
      const exists = accounts.some((account) =>
        [account.username, account.email, account.phone]
          .filter(Boolean)
          .some((value) => value.toLowerCase() === username)
      );

      if (exists || username === "admin") {
        error.textContent = t("account_exists");
        return;
      }

      const account = {
        id: uid(),
        username,
        fullName: username.includes("@")
          ? username.split("@")[0]
          : username,
        email: username.includes("@") ? username : "",
        phone: username.includes("@") ? "" : username,
        password,
        profilePhoto: ""
      };

      accounts.push(account);
      save(STORAGE.accounts, accounts);

      error.style.color = "green";
      error.textContent = t("register_success");

      $("#login-password").value = "";
      switchAuthMode("signin");
      return;
    }

    const account = accounts.find((item) =>
      [item.username, item.email, item.phone]
        .filter(Boolean)
        .some((value) => value.toLowerCase() === username) &&
      item.password === password
    );

    const isDemoAdmin =
      username === "admin" && password === "admin123";

    if (!account && !isDemoAdmin) {
      error.textContent = t("login_error");
      return;
    }

    $("#login-form").reset();

    enterApp(account || {
      id: "demo-admin",
      username: "admin",
      fullName: "Stockwise Admin",
      email: "admin@stockwise.local",
      phone: "",
      profilePhoto: ""
    });
  });

  $("#logout-button").addEventListener("click", () => {
    currentUser = null;
    profilePhoto = "";

    showLogin();
    $("#login-form").reset();
    switchAuthMode("signin");
  });

  /* =====================================================
     5. NAVIGATION
  ===================================================== */

  function openPage(page) {
    $$(".page-section").forEach((section) => {
      section.classList.toggle(
        "active",
        section.id === `page-${page}`
      );
    });

    $$(".nav-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.page === page);
    });

    $("#page-title").textContent = t(pageTitleKeys[page] || page);

    if (page === "stock-in" || page === "stock-out") {
      populateProductSelects();
    }

    if (page === "stock-in") populateSupplierSelect();

    if (page === "stock-out") {
      $("#stock-out-method").value = settings.method;
    }

    if (page === "settings") {
      renderProfile();
      renderSettings();
    }

    if (page === "reports") renderReports();
  }

  $$(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      openPage(link.dataset.page);
    });
  });

  $$("[data-goto]").forEach((button) => {
    button.addEventListener("click", () => {
      openPage(button.dataset.goto);
    });
  });

  /* =====================================================
     6. THEME
  ===================================================== */

  function applyTheme(theme) {
    document.body.dataset.theme = theme;
    localStorage.setItem(STORAGE.theme, theme);

    const toggle = $("#dark-mode-toggle");
    if (toggle) toggle.checked = theme === "dark";

    const topToggle = $("#theme-toggle");
    if (topToggle) {
      topToggle.textContent = theme === "dark" ? "☀️" : "🌙";
      topToggle.title = theme === "dark" ? "Light Mode" : "Dark Mode";
    }
  }

  const savedTheme = localStorage.getItem(STORAGE.theme) || "light";
  applyTheme(savedTheme);

  $("#dark-mode-toggle").addEventListener("change", (event) => {
    applyTheme(event.target.checked ? "dark" : "light");
  });

  $("#theme-toggle").addEventListener("click", () => {
    const nextTheme =
      document.body.dataset.theme === "dark" ? "light" : "dark";

    applyTheme(nextTheme);
  });

  /* =====================================================
     7. LANGUAGE BUTTON
  ===================================================== */

  $("#language-button").addEventListener("click", () => {
    settings.language = settings.language === "id" ? "en" : "id";

    save(STORAGE.settings, settings);
    applyLanguage();

    showToast(t("language_changed"));
  });

  /* =====================================================
     8. INVENTORY HELPERS
  ===================================================== */

  function getProduct(productId) {
    return products.find((product) => product.id === productId);
  }

  function getProductName(productId) {
    return getProduct(productId)?.name || "-";
  }

  function getProductCode(productId) {
    return getProduct(productId)?.code || "-";
  }

  function getSupplierName(supplierId) {
    return suppliers.find((supplier) => supplier.id === supplierId)?.name || "-";
  }

  function stockOf(productId) {
    const product = getProduct(productId);
    if (!product) return 0;

    const trackedBatches = batches
      .filter((batch) => batch.productId === productId)
      .reduce((sum, batch) => sum + Number(batch.quantity || 0), 0);

    const untracked = Number(product.untrackedStock || 0);

    // Kompatibilitas dengan data produk versi sebelumnya.
    if (
      trackedBatches === 0 &&
      untracked === 0 &&
      Number(product.stock || product.quantity || 0) > 0
    ) {
      return Number(product.stock || product.quantity);
    }

    return trackedBatches + untracked;
  }

  function getCategories() {
    return [...new Set(
      products.map((product) => product.category).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));

  }

  function refreshCategoryOptions() {
    const categories = getCategories();
    const datalist = $("#category-options");

    if (datalist) {
      datalist.innerHTML = categories.map((category) =>
        `<option value="${escapeHTML(category)}"></option>`
      ).join("");
    }

    const filter = $("#inventory-category-filter");

    if (filter) {
      const selected = filter.value;

      filter.innerHTML = `
        <option value="">${escapeHTML(t("all_categories"))}</option>
        ${categories.map((category) => `
          <option value="${escapeHTML(category)}">${escapeHTML(category)}</option>
        `).join("")}
      `;

      filter.value = selected;
    }
  }

  /* =====================================================
     9. INVENTORY CRUD
  ===================================================== */

  function openProductModal(product = null) {
    editingProductId = product?.id || null;
    $("#product-form").reset();

    $("#product-modal-title").textContent = product
      ? (settings.language === "en" ? "Edit Product" : "Edit Produk")
      : t("add_product");

    if (product) {
      $("#product-code").value = product.code || "";
      $("#product-name").value = product.name || "";
      $("#product-category").value = product.category || "";
      $("#product-unit").value = product.unit || "";
    }

    $("#product-modal").classList.add("open");
  }

  function closeProductModal() {
    $("#product-modal").classList.remove("open");
    editingProductId = null;
  }

  $("#open-product-modal").addEventListener("click", () => openProductModal());
  $("#close-product-modal").addEventListener("click", closeProductModal);
  $("#cancel-product").addEventListener("click", closeProductModal);

  $("#product-modal").addEventListener("click", (event) => {
    if (event.target.id === "product-modal") closeProductModal();
  });

  $("#product-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = {
      code: $("#product-code").value.trim(), name: $("#product-name").value.trim(),
      category: $("#product-category").value.trim(), unit: $("#product-unit").value.trim()
    };
    if (!data.code || !data.name || !data.category || !data.unit) {
      showToast(t("complete_fields")); return;
    }
    if (products.some(p => String(p.code).toLowerCase() === data.code.toLowerCase() && p.id !== editingProductId)) {
      showToast(t("product_code_exists")); return;
    }
    try {
      if (editingProductId) {
        await apiRequest(`/products/${encodeURIComponent(editingProductId)}`, {
          method: "PUT", body: JSON.stringify(data)
        });
      } else {
        await apiRequest("/products", {
          method: "POST", body: JSON.stringify({ ...data, untrackedStock: 0 })
        });
      }
      await loadInventoryData();
      closeProductModal(); renderAll(); showToast(t("saved_success"));
    } catch (error) { showToast(getApiErrorMessage(error)); }
  });

  function renderInventory() {
    refreshCategoryOptions();

    const search = ($("#inventory-search").value || "").toLowerCase();
    const category = $("#inventory-category-filter").value;

    const filtered = products.filter((product) => {
      const matchesSearch =
        (product.name || "").toLowerCase().includes(search) ||
        (product.code || "").toLowerCase().includes(search);

      const matchesCategory =
        !category || product.category === category;

      return matchesSearch && matchesCategory;
    });

    const table = $("#inventory-table");

    table.innerHTML = filtered.length
      ? filtered.map((product) => `
        <tr>
          <td>${escapeHTML(product.code)}</td>
          <td>${escapeHTML(product.name)}</td>
          <td>${escapeHTML(product.category || "-")}</td>
          <td>${escapeHTML(product.unit || "-")}</td>
          <td>${stockOf(product.id)}</td>
          <td>
            <button class="action-btn" data-edit-product="${product.id}">
              ${settings.language === "en" ? "Edit" : "Edit"}
            </button>
            <button class="action-btn delete" data-delete-product="${product.id}">
              ${settings.language === "en" ? "Delete" : "Hapus"}
            </button>
          </td>
        </tr>
      `).join("")
      : emptyRow(6);
  }

  $("#inventory-search").addEventListener("input", renderInventory);
  $("#inventory-category-filter").addEventListener("change", renderInventory);

  $("#inventory-table").addEventListener("click", (event) => {
    const editId = event.target.dataset.editProduct;
    const deleteId = event.target.dataset.deleteProduct;
    if (editId) openProductModal(getProduct(editId));
    if (deleteId && confirm(t("confirm_delete_product"))) {
      (async () => {
        try {
          await apiRequest(`/products/${encodeURIComponent(deleteId)}`, { method: "DELETE" });
          await loadInventoryData(); renderAll(); showToast(t("product_deleted"));
        } catch (error) { showToast(getApiErrorMessage(error)); }
      })();
    }
  });

  /* =====================================================
     10. SUPPLIER CRUD
  ===================================================== */

  function openSupplierModal(supplier = null) {
    editingSupplierId = supplier?.id || null;
    $("#supplier-form").reset();

    $("#supplier-modal-title").textContent = supplier
      ? (settings.language === "en" ? "Edit Supplier" : "Edit Supplier")
      : t("add_supplier");

    if (supplier) {
      $("#supplier-code").value = supplier.code || "";
      $("#supplier-name").value = supplier.name || "";
      $("#supplier-contact").value = supplier.contact || "";
      $("#supplier-email").value = supplier.email || "";
      $("#supplier-phone").value = supplier.phone || "";
      $("#supplier-address").value = supplier.address || "";
    }

    $("#supplier-modal").classList.add("open");
  }

  function closeSupplierModal() {
    $("#supplier-modal").classList.remove("open");
    editingSupplierId = null;
  }

  $("#open-supplier-modal").addEventListener("click", () => openSupplierModal());
  $("#close-supplier-modal").addEventListener("click", closeSupplierModal);
  $("#cancel-supplier").addEventListener("click", closeSupplierModal);

  $("#supplier-modal").addEventListener("click", (event) => {
    if (event.target.id === "supplier-modal") closeSupplierModal();
  });

  $("#supplier-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = {
      code: $("#supplier-code").value.trim(), name: $("#supplier-name").value.trim(),
      contact: $("#supplier-contact").value.trim(), phone: $("#supplier-phone").value.trim(),
      email: $("#supplier-email").value.trim(), address: $("#supplier-address").value.trim()
    };
    if (!data.code || !data.name) { showToast(t("complete_fields")); return; }
    if (suppliers.some(s => s.code && s.code.toLowerCase() === data.code.toLowerCase() && s.id !== editingSupplierId)) {
      showToast(t("supplier_code_exists")); return;
    }
    try {
      if (editingSupplierId) {
        await apiRequest(`/suppliers/${encodeURIComponent(editingSupplierId)}`, {
          method: "PUT", body: JSON.stringify(data)
        });
      } else {
        await apiRequest("/suppliers", { method: "POST", body: JSON.stringify(data) });
      }
      await loadInventoryData();
      closeSupplierModal(); renderAll(); showToast(t("saved_success"));
    } catch (error) { showToast(getApiErrorMessage(error)); }
  });

  function renderSuppliers() {
    const search = ($("#supplier-search").value || "").toLowerCase();

    const filtered = suppliers.filter((supplier) => {
      return [
        supplier.code,
        supplier.name,
        supplier.contact,
        supplier.email,
        supplier.phone,
        supplier.address
      ].some((value) => String(value || "").toLowerCase().includes(search));

    });

    const table = $("#supplier-table");

    table.innerHTML = filtered.length
      ? filtered.map((supplier) => `
        <tr>
          <td>${escapeHTML(supplier.code || "-")}</td>
          <td>${escapeHTML(supplier.name || "-")}</td>
          <td>${escapeHTML(supplier.contact || "-")}</td>
          <td>${escapeHTML(supplier.phone || "-")}</td>
          <td>${escapeHTML(supplier.email || "-")}</td>
          <td>${escapeHTML(supplier.address || "-")}</td>
          <td>
            <button class="action-btn" data-edit-supplier="${supplier.id}">Edit</button>
            <button class="action-btn delete" data-delete-supplier="${supplier.id}">
              ${settings.language === "en" ? "Delete" : "Hapus"}
            </button>
          </td>
        </tr>
      `).join("")
      : emptyRow(7);
  }

  $("#supplier-search").addEventListener("input", renderSuppliers);

  $("#supplier-table").addEventListener("click", (event) => {
    const editId = event.target.dataset.editSupplier;
    const deleteId = event.target.dataset.deleteSupplier;
    if (editId) openSupplierModal(suppliers.find(item => item.id === editId));
    if (deleteId && confirm(t("confirm_delete_supplier"))) {
      (async () => {
        try {
          await apiRequest(`/suppliers/${encodeURIComponent(deleteId)}`, { method: "DELETE" });
          await loadInventoryData(); renderAll(); showToast(t("supplier_deleted"));
        } catch (error) { showToast(getApiErrorMessage(error)); }
      })();
    }
  });

  /* =====================================================
     11. SELECT OPTIONS
  ===================================================== */

  function populateProductSelects() {
    const options = products.map((product) => `
      <option value="${product.id}">
        ${escapeHTML(product.code)} - ${escapeHTML(product.name)}
      </option>
    `).join("");

    ["#stock-in-product", "#stock-out-product"].forEach((selector) => {
      const select = $(selector);
      const selected = select.value;

      select.innerHTML = `
        <option value="">${escapeHTML(
          settings.language === "en" ? "Select product" : "Pilih produk"
        )}</option>
        ${options}
      `;

      if (products.some((product) => product.id === selected)) {
        select.value = selected;
      }
    });
  }

  function populateSupplierSelect() {
    const select = $("#stock-in-supplier");
    const selected = select.value;

    select.innerHTML = `
      <option value="">${escapeHTML(t("select_supplier_optional"))}</option>
      ${suppliers.map((supplier) => `
        <option value="${supplier.id}">${escapeHTML(supplier.name)}</option>
      `).join("")}
    `;

    if (suppliers.some((supplier) => supplier.id === selected)) {
      select.value = selected;
    }
  }

  /* =====================================================
     12. TRANSACTION HELPERS
  ===================================================== */

  function recordTransaction(data) {
    const now = new Date();

    transactions.unshift({
      id: uid(),
      dateISO: data.date || today(),
      date: now.toLocaleString(
        settings.language === "en" ? "en-US" : "id-ID"
      ),
      type: data.type,
      productId: data.productId,
      quantity: Number(data.quantity),
      method: data.method || "-",
      reference: data.reference || "-",
      supplierId: data.supplierId || "",
      batch: data.batch || "-",
      expirationDate: data.expirationDate || "",
      notes: data.notes || ""
    });

    persistData();
  }

  /* =====================================================
     13. STOCK IN
  ===================================================== */

  $("#stock-in-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      productId: $("#stock-in-product").value,
      supplierId: $("#stock-in-supplier").value || null,
      quantity: Number($("#stock-in-quantity").value),
      batchCode: $("#stock-in-batch").value.trim() || null,
      expirationDate: $("#stock-in-expiration").value || null,
      receivedDate: $("#stock-in-date").value || today(),
      date: $("#stock-in-date").value || today(),
      reference: $("#stock-in-reference").value.trim(),
      notes: $("#stock-in-notes").value.trim()
    };
    if (!payload.productId || !Number.isInteger(payload.quantity) || payload.quantity <= 0) {
      showToast(t("complete_fields")); return;
    }
    try {
      await apiRequest("/stock-in", { method: "POST", body: JSON.stringify(payload) });
      await loadInventoryData();
      $("#stock-in-form").reset(); $("#stock-in-date").value = today();
      renderAll(); showToast(t("stock_in_success"));
    } catch (error) { showToast(getApiErrorMessage(error)); }
  });

  /* =====================================================
     14. STOCK OUT  /* =====================================================
     14. STOCK OUT: FIFO & FEFO
  ===================================================== */

  function consumeStock(productId, quantity, method) {
    const product = getProduct(productId);

    if (!product || stockOf(productId) < quantity) {
      return null;
    }

    let remaining = quantity;
    const consumedBatches = [];

    const productBatches = batches
      .filter((batch) =>
        batch.productId === productId &&
        Number(batch.quantity) > 0
      )
      .sort((a, b) => {
        if (method === "FEFO") {
          const expirationA = a.expirationDate || "9999-12-31";
          const expirationB = b.expirationDate || "9999-12-31";

          const expirationCompare = expirationA.localeCompare(expirationB);
          if (expirationCompare !== 0) return expirationCompare;
        }

        const receivedA = a.receivedDate || "9999-12-31";
        const receivedB = b.receivedDate || "9999-12-31";

        return receivedA.localeCompare(receivedB);
      });

    for (const batch of productBatches) {
      if (remaining <= 0) break;

      const available = Number(batch.quantity);
      const used = Math.min(available, remaining);

      batch.quantity = available - used;
      remaining -= used;

      consumedBatches.push({
        batchCode: batch.batchCode || "-",
        quantity: used,
        expirationDate: batch.expirationDate || ""
      });
    }

    if (remaining > 0) {
      const available = Number(product.untrackedStock || 0);
      const used = Math.min(available, remaining);

      product.untrackedStock = available - used;
      remaining -= used;
    }

    if (remaining > 0) return null;

    return consumedBatches;
  }

  $("#stock-out-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      productId: $("#stock-out-product").value,
      quantity: Number($("#stock-out-quantity").value),
      date: $("#stock-out-date").value || today(),
      method: $("#stock-out-method").value || settings.method,
      reference: $("#stock-out-reference").value.trim(),
      notes: $("#stock-out-notes").value.trim()
    };
    if (!payload.productId || !Number.isInteger(payload.quantity) || payload.quantity <= 0) {
      showToast(t("complete_fields")); return;
    }
    try {
      await apiRequest("/stock-out", { method: "POST", body: JSON.stringify(payload) });
      await loadInventoryData();
      $("#stock-out-form").reset();
      
            $("#stock-out-date").value = today();
      $("#stock-out-method").value = settings.method;
      renderAll(); showToast(t("stock_out_success"));
    } catch (error) { showToast(getApiErrorMessage(error)); }
  });

  /* =====================================================
     15. EXPIRATION MONITORING  /* =====================================================
     15. EXPIRATION MONITORING
  ===================================================== */

  function getExpirationItems() {
    return batches
      .filter((batch) =>
        Number(batch.quantity) > 0 && batch.expirationDate
      )
      .map((batch) => ({
        ...batch,
        product: getProduct(batch.productId),
        daysLeft: getDaysUntil(batch.expirationDate)
      }))
      .filter((item) => item.product)
      .sort((a, b) => {
        // Kedaluwarsa terdekat selalu ditampilkan paling atas.
        return a.daysLeft - b.daysLeft;
      });
  }

  function expirationStatus(days) {
    if (days < 0) {
      return `<span class="status expired">${escapeHTML(t("expired"))}</span>`;
    }

    if (days <= 3) {
      return `<span class="status priority">${escapeHTML(t("urgent"))}</span>`;
    }

    if (days <= 7) {
      return `<span class="status priority">${escapeHTML(t("priority"))}</span>`;
    }

    if (days <= Number(settings.expirationThreshold)) {
      return `<span class="status expiring">${escapeHTML(t("expiring_soon"))}</span>`;
    }

    return `<span class="status safe">${escapeHTML(t("safe"))}</span>`;
  }

  function renderExpiration() {
    const items = getExpirationItems();

    const expired = items.filter((item) => item.daysLeft < 0);

    const priority = items.filter(
      (item) => item.daysLeft >= 0 && item.daysLeft <= 7
    );

    const expiring = items.filter(
      (item) =>
        item.daysLeft >= 0 &&
        item.daysLeft <= Number(settings.expirationThreshold)
    );

    $("#expiration-expiring-count").textContent = expiring.length;
    $("#expiration-priority-count").textContent = priority.length;
    $("#expiration-expired-count").textContent = expired.length;

    const search = ($("#expiration-search").value || "").toLowerCase();
    const filter = $("#expiration-status-filter").value || "all";

    const filtered = items.filter((item) => {
      const matchesSearch =
        item.product.name.toLowerCase().includes(search) ||
        item.product.code.toLowerCase().includes(search) ||
        (item.batchCode || "").toLowerCase().includes(search);

      let matchesStatus = true;

      if (filter === "expired") {
        matchesStatus = item.daysLeft < 0;
      } else if (filter === "priority") {
        matchesStatus = item.daysLeft >= 0 && item.daysLeft <= 7;
      } else if (filter === "expiring") {
        matchesStatus =
          item.daysLeft >= 0 &&
          item.daysLeft <= Number(settings.expirationThreshold);
      }

      return matchesSearch && matchesStatus;
    });

    $("#expiration-table").innerHTML = filtered.length
      ? filtered.map((item) => `
        <tr>
          <td>${escapeHTML(item.product.code)}</td>
          <td>${escapeHTML(item.product.name)}</td>
          <td>${escapeHTML(item.batchCode || "-")}</td>
          <td>${Number(item.quantity)}</td>
          <td>${formatDate(item.expirationDate)}</td>
          <td>
            ${item.daysLeft < 0
              ? `${Math.abs(item.daysLeft)} ${escapeHTML(t("days_overdue"))}`
              : `${item.daysLeft} ${escapeHTML(t("days_left"))}`
            }
          </td>
          <td>${expirationStatus(item.daysLeft)}</td>
        </tr>
      `).join("")
      : emptyRow(7);
  }

  $("#expiration-search").addEventListener("input", renderExpiration);
  $("#expiration-status-filter").addEventListener("change", renderExpiration);

  /* =====================================================
     16. EXPIRATION REMINDERS
  ===================================================== */

  function checkReminders() {
    if (!settings.notifications) return;

    const reminderDays = [7, 5, 3];

    batches.forEach((batch) => {
      if (!batch.expirationDate || Number(batch.quantity) <= 0) return;

      const days = getDaysUntil(batch.expirationDate);

      if (days < 0 || days > 7) return;

      // Jika aplikasi tidak dibuka tepat pada hari reminder,
      // reminder terdekat yang terlewati tetap dapat ditampilkan.
      const reminderDay = reminderDays.find((day) => days <= day);

      if (!reminderDay) return;

      const key = `${batch.id}-${reminderDay}`;

      if (reminders.includes(key)) return;

      const product = getProduct(batch.productId);
      if (!product) return;

      reminders.push(key);

      const message = settings.language === "en"
        ? `${product.name} (${product.code}) will expire in ${days} day(s).`
        : `${product.name} (${product.code}) akan kedaluwarsa dalam ${days} hari.`;

      showToast(message);

      if (
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification("Stockwise Expiration Reminder", {
          body: message
        });
      }
    });

    save(STORAGE.reminders, reminders);
  }

  function updateNotificationState() {
    const state = $("#notification-state");
    const button = $("#enable-notifications");

    if (!state || !button) return;

    const granted =
      "Notification" in window &&
      Notification.permission === "granted";

    state.textContent = granted
      ? t("notifications_enabled")
      : t("notifications_disabled");

    button.textContent = granted
      ? (settings.language === "en" ? "Browser Notifications Enabled" : "Notifikasi Browser Aktif")
      : t("enable_notifications");
  }

  $("#enable-notifications").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      showToast(
        settings.language === "en"
          ? "This browser does not support notifications."
          : "Browser ini tidak mendukung notifikasi."
      );
      return;
    }

    const permission = await Notification.requestPermission();

    settings.notifications = permission === "granted";
    persistData();

    updateNotificationState();

    if (settings.notifications) {
      showToast(
        settings.language === "en"
          ? "Browser notifications enabled."
          : "Notifikasi browser berhasil diaktifkan."
      );
      checkReminders();
    } else {
      showToast(
        settings.language === "en"
          ? "Notification permission was not granted."
          : "Izin notifikasi belum diberikan."
      );
    }
  });

  /* =====================================================
     17. DASHBOARD
  ===================================================== */

  function renderDashboard() {
    const totalProducts = products.length;

    const totalStock = products.reduce(
      (sum, product) => sum + stockOf(product.id),
      0
    );

    const expirationItems = getExpirationItems();

    const expired = expirationItems.filter(
      (item) => item.daysLeft < 0
    );

    const expiringSoon = expirationItems.filter(
      (item) =>
        item.daysLeft >= 0 &&
        item.daysLeft <= Number(settings.expirationThreshold)
    );

    $("#dashboard-total-products").textContent = totalProducts;
    $("#dashboard-total-stock").textContent = totalStock;
    $("#dashboard-expiring-soon").textContent = expiringSoon.length;
    $("#dashboard-expired-items").textContent = expired.length;

    const expiringList = $("#dashboard-expiring-list");
    const expiredList = $("#dashboard-expired-list");

    expiringList.innerHTML = expiringSoon.length
      ? expiringSoon.map((item) => `
        <div class="compact-item">
          <div>
            <strong>${escapeHTML(item.product.code)}</strong>
            <small>${escapeHTML(item.product.name)}</small>
          </div>
          <span>${item.daysLeft} ${escapeHTML(t("days_left"))}</span>
        </div>
      `).join("")
      : `<p class="empty-state">${escapeHTML(t("no_data"))}</p>`;

    expiredList.innerHTML = expired.length
      ? expired.map((item) => `
        <div class="compact-item">
          <div>
            <strong>${escapeHTML(item.product.code)}</strong>
            <small>${escapeHTML(item.product.name)}</small>
          </div>
          <span class="status expired">${escapeHTML(t("expired"))}</span>
        </div>
      `).join("")
      : `<p class="empty-state">${escapeHTML(t("no_data"))}</p>`;

    const activity = $("#dashboard-recent-activity");

    activity.innerHTML = transactions.length
      ? transactions.slice(0, 6).map((transaction) => {
        const isStockIn = transaction.type === "Stock In";
        const quantityPrefix = isStockIn ? "+" : "-";

        return `
          <div class="activity-item">
            <div class="activity-icon ${isStockIn ? "in" : "out"}">
              ${isStockIn ? "↓" : "↑"}
            </div>

            <div class="activity-info">
              <strong>${escapeHTML(getProductName(transaction.productId))}</strong>
              <small>
                ${escapeHTML(isStockIn ? t("stock_added") : t("stock_removed"))}
                · ${escapeHTML(transaction.date || formatDate(transaction.dateISO))}
              </small>
            </div>

            <span class="activity-quantity ${isStockIn ? "in" : "out"}">
              ${quantityPrefix}${Number(transaction.quantity || 0)}
            </span>
          </div>
        `;
      }).join("")
      : `<p class="empty-state">${escapeHTML(t("no_data"))}</p>`;

    $("#today-label").textContent = new Date().toLocaleDateString(
      settings.language === "en" ? "en-US" : "id-ID",
      {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      }
    );
  }

  /* =====================================================
     18. TRANSACTION HISTORY
  ===================================================== */

  function renderTransactions() {
    const filter = $("#transaction-filter").value || "all";

    const filtered = transactions.filter((transaction) =>
      filter === "all" || transaction.type === filter
    );

    $("#transaction-table").innerHTML = filtered.length
      ? filtered.map((transaction) => `
        <tr>
          <td>${escapeHTML(transaction.date || formatDate(transaction.dateISO))}</td>
          <td>
            <span class="status ${transaction.type === "Stock In" ? "safe" : "priority"}">
              ${escapeHTML(
                transaction.type === "Stock In"
                  ? t("stock_in")
                  : t("stock_out")
              )}
            </span>
          </td>
          <td>${escapeHTML(getProductCode(transaction.productId))}</td>
          <td>${escapeHTML(getProductName(transaction.productId))}</td>
          <td>${Number(transaction.quantity || 0)}</td>
          <td>${escapeHTML(transaction.method || "-")}</td>
          <td>${escapeHTML(transaction.reference || "-")}</td>
          <td>${escapeHTML(getSupplierName(transaction.supplierId))}</td>
          <td>${escapeHTML(transaction.batch || "-")}</td>
          <td>${escapeHTML(transaction.expirationDate ? transaction.expirationDate.split(", ").map(formatDate).join(", ") : "-")}</td>
          <td>${escapeHTML(transaction.notes || "-")}</td>
        </tr>
      `).join("")
      : emptyRow(11);
  }

  $("#transaction-filter").addEventListener("change", renderTransactions);

  /* =====================================================
     19. REPORTS
  ===================================================== */

  function getFilteredReportTransactions() {
    const startDate = $("#report-start-date").value;
    const endDate = $("#report-end-date").value;
    const type = $("#report-type").value || "all";

    if (startDate && endDate && startDate > endDate) {
      showToast(t("invalid_date_range"));
      return null;
    }

    return transactions.filter((transaction) => {
      const date = transaction.dateISO || "";

      const matchesStart = !startDate || date >= startDate;
      const matchesEnd = !endDate || date <= endDate;
      const matchesType = type === "all" || transaction.type === type;

      return matchesStart && matchesEnd && matchesType;
    });
  }

  function getReportInventoryRows() {
    return products.map((product) => ({
      "Kode Produk": product.code || "-",
      "Nama Produk": product.name || "-",
      "Kategori": product.category || "-",
      "Stok Saat Ini": stockOf(product.id),
      "Satuan": product.unit || "-"
    }));
  }

  function getReportTransactionRows(filteredTransactions) {
    return filteredTransactions.map((transaction) => ({
      "Tanggal": transaction.dateISO || "-",
      "Tipe": transaction.type || "-",
      "Kode Produk": getProductCode(transaction.productId),
      "Nama Produk": getProductName(transaction.productId),
      "Jumlah": Number(transaction.quantity || 0),
      "Metode": transaction.method || "-",
      "Referensi": transaction.reference || "-",
      "Supplier": getSupplierName(transaction.supplierId),
      "Batch": transaction.batch || "-",
      "Tanggal Kedaluwarsa": transaction.expirationDate || "-",
      "Catatan": transaction.notes || "-"
    }));
  }

  function renderReports() {
    const filtered = getFilteredReportTransactions();

    if (filtered === null) return;

    const stockIn = filtered
      .filter((item) => item.type === "Stock In")
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const stockOut = filtered
      .filter((item) => item.type === "Stock Out")
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    $("#report-total-stock-in").textContent = stockIn;
    $("#report-total-stock-out").textContent = stockOut;
    $("#report-total-products").textContent = products.length;

    $("#report-table").innerHTML = products.length
      ? products.map((product) => `
        <tr>
          <td>${escapeHTML(product.code)}</td>
          <td>${escapeHTML(product.name)}</td>
          <td>${escapeHTML(product.category || "-")}</td>
          <td>${stockOf(product.id)}</td>
          <td>${escapeHTML(product.unit || "-")}</td>
        </tr>
      `).join("")
      : emptyRow(5);
  }

  $("#generate-report").addEventListener("click", () => {
    renderReports();
    showToast(t("report_generated"));
  });

  function exportReportExcel() {
    if (typeof XLSX === "undefined") {

      showToast(
        settings.language === "en"
          ? "Excel library could not be loaded."
          : "Library Excel belum berhasil dimuat."
      );
      return;
    }

    const filteredTransactions = getFilteredReportTransactions();

    if (filteredTransactions === null) return;

    const stockIn = filteredTransactions
      .filter((item) => item.type === "Stock In")
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const stockOut = filteredTransactions
      .filter((item) => item.type === "Stock Out")
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const summaryRows = [
      {
        "Informasi": "Tanggal Mulai",
        "Nilai": $("#report-start-date").value || "Semua tanggal"
      },
      {
        "Informasi": "Tanggal Akhir",
        "Nilai": $("#report-end-date").value || "Semua tanggal"
      },
      {
        "Informasi": "Tipe Transaksi",
        "Nilai": $("#report-type").value || "all"
      },
      {
        "Informasi": "Total Produk",
        "Nilai": products.length
      },
      {
        "Informasi": "Total Stok Masuk",
        "Nilai": stockIn
      },
      {
        "Informasi": "Total Stok Keluar",
        "Nilai": stockOut
      }
    ];

    const inventoryRows = getReportInventoryRows();
    const transactionRows = getReportTransactionRows(filteredTransactions);

    const workbook = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    const inventorySheet = XLSX.utils.json_to_sheet(inventoryRows);
    const transactionSheet = XLSX.utils.json_to_sheet(transactionRows);

    XLSX.utils.book_append_sheet(workbook, summarySheet, "Ringkasan");
    XLSX.utils.book_append_sheet(workbook, inventorySheet, "Inventaris");
    XLSX.utils.book_append_sheet(workbook, transactionSheet, "Transaksi");

    XLSX.writeFile(workbook, `stockwise-report-${today()}.xlsx`);

    showToast(
      settings.language === "en"
        ? "Excel report exported successfully."
        : "Laporan Excel berhasil diekspor."
    );
  }

  $("#export-report-excel")?.addEventListener("click", exportReportExcel);

  /* =====================================================
     20. PROFILE
  ===================================================== */

  function getCurrentProfile() {
    if (!currentUser) return {};

    if (currentUser.id === "demo-admin") {
      return read(STORAGE.profile, {
        fullName: currentUser.fullName,
        username: currentUser.username,
        email: currentUser.email,
        phone: "",
        profilePhoto: ""
      });
    }

    return currentUser;
  }

  function renderProfile() {
    if (!currentUser) return;

    const profile = getCurrentProfile();

    $("#profile-fullname").value = profile.fullName || "";
    $("#profile-username").value = profile.username || "";
    $("#profile-email").value = profile.email || "";
    $("#profile-phone").value = profile.phone || "";
    $("#profile-new-password").value = "";

    profilePhoto = profile.profilePhoto || "";

    $("#profile-preview").src =
      profilePhoto || "https://placehold.co/88x88?text=User";

    updateTopUser();
  }

  $("#profile-picture").addEventListener("change", (event) => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast(t("select_image"));
      event.target.value = "";
      return;
    }

    // Batasi ukuran foto agar localStorage tidak cepat penuh.
    if (file.size > 2 * 1024 * 1024) {
      showToast(
        settings.language === "en"
          ? "Image size must be under 2 MB."
          : "Ukuran foto maksimal 2 MB."
      );
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      profilePhoto = reader.result;
      $("#profile-preview").src = profilePhoto;
    };

    reader.readAsDataURL(file);
  });

  $("#profile-form").addEventListener("submit", (event) => {
    event.preventDefault();

    if (!currentUser) return;

    const updated = {
      fullName: $("#profile-fullname").value.trim(),
      username: $("#profile-username").value.trim(),
      email: $("#profile-email").value.trim(),
      phone: $("#profile-phone").value.trim(),
      profilePhoto
    };

    const newPassword = $("#profile-new-password").value;

    if (!updated.fullName || !updated.username) {
      showToast(t("complete_fields"));
      return;
    }

    const duplicate = accounts.some((account) =>
      account.id !== currentUser.id &&
      account.username.toLowerCase() === updated.username.toLowerCase()
    );

    if (duplicate) {
      showToast(t("account_exists"));
      return;
    }

    if (currentUser.id === "demo-admin") {
      save(STORAGE.profile, updated);

      if (newPassword) {
        showToast(t("password_demo_warning"));
      }
    } else {
      const account = accounts.find(
        (item) => item.id === currentUser.id
      );

      if (!account) return;

      Object.assign(account, updated);

      if (newPassword) {
        account.password = newPassword;
      }

      currentUser = account;
      persistData();

      if (newPassword) {
        showToast(t("password_updated"));
      }
    }

    updateTopUser();
    showToast(t("profile_saved"));
  });

  /* =====================================================
     21. SETTINGS
  ===================================================== */

  function renderSettings() {
    $("#default-stock-method").value = settings.method;
    $("#expiration-threshold").value = settings.expirationThreshold;
    $("#display-language").value = settings.language;
    $("#dark-mode-toggle").checked =
      document.body.dataset.theme === "dark";

    updateNotificationState();
  }

  $("#save-settings").addEventListener("click", () => {
    settings.method = $("#default-stock-method").value;

    settings.expirationThreshold = Math.max(
      1,
      Number($("#expiration-threshold").value) || 30
    );

    settings.language = $("#display-language").value;

    persistData();
    applyLanguage();
    renderSettings();
    showToast(t("settings_saved"));
  });

  /* =====================================================
     22. GLOBAL RENDER
  ===================================================== */

  function renderAll() {
    renderDashboard();
    renderInventory();
    renderSuppliers();
    renderExpiration();
    renderTransactions();
    renderReports();
    renderSettings();

    populateProductSelects();
    populateSupplierSelect();
  }

  /* =====================================================
     23. KEYBOARD & INITIALIZATION
  ===================================================== */

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeProductModal();
      closeSupplierModal();
    }
  });

  async function initialize() {
    showLogin();
    switchAuthMode("signin");
    $("#stock-in-date").value = today();
    $("#stock-out-date").value = today();
    applyTheme(savedTheme);
    applyLanguage();
    try {
      await loadInventoryData();
      renderAll();
    } catch (error) {
      console.error("Gagal memuat data Stockwise:", error);
      showToast(getApiErrorMessage(error));
    }
    renderSettings();
  }

  initialize();

})();

