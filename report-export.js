<script src="script.js"></script>
<script src="report-export.js"></script>
/* =====================================================
   STOCKWISE - REPORT EXPORT
   Menambahkan pilihan format simpan pada menu Reports:
   PDF, Excel, Word, CSV, JSON, HTML.
   Tidak mengubah script.js (data dibaca dari localStorage).
===================================================== */

(() => {
  "use strict";

  const KEY = {
    products: "stockwise_data",
    suppliers: "stockwise_suppliers",
    batches: "stockwise_batches",
    transactions: "stockwise_transactions",
    settings: "stockwise_settings"
  };

  const $ = (s) => document.querySelector(s);

  const readArr = (k) => {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  };

  const lang = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY.settings))?.language === "en" ? "en" : "id";
    } catch { return "id"; }
  };

  /* ---------- Teks dua bahasa ---------- */
  const TXT = {
    id: {
      export_format: "Format Simpan",
      export_report: "Simpan Laporan",
      pdf: "PDF (.pdf)",
      xlsx: "Excel (.xls)",
      docx: "Word (.doc)",
      csv: "CSV (.csv)",
      json: "JSON (.json)",
      html: "Web Page (.html)",
      title: "Laporan Inventaris",
      generated: "Dibuat pada",
      period: "Periode",
      all_dates: "Semua tanggal",
      type: "Jenis transaksi",
      all_tx: "Semua Transaksi",
      stock_in: "Stok Masuk",
      stock_out: "Stok Keluar",
      summary: "Ringkasan",
      total_in: "Total Stok Masuk",
      total_out: "Total Stok Keluar",
      total_products: "Total Produk",
      stock_section: "Stok per Produk",
      tx_section: "Detail Transaksi",
      code: "Kode Produk",
      name: "Nama Produk",
      category: "Kategori",
      unit: "Satuan",
      stock: "Stok Saat Ini",
      in_period: "Masuk (Periode)",
      out_period: "Keluar (Periode)",
      date: "Tanggal",
      tx_type: "Tipe",
      qty: "Jumlah",
      method: "Metode",
      ref: "Referensi",
      supplier: "Supplier",
      batch: "Batch",
      exp: "Kedaluwarsa",
      notes: "Catatan",
      no_tx: "Tidak ada transaksi pada filter ini.",
      no_prod: "Belum ada produk.",
      ok: "Laporan berhasil disimpan.",
      pdf_hint: "Pilih \"Save as PDF\" pada dialog cetak.",
      bad_range: "Tanggal mulai tidak boleh melewati tanggal akhir.",
      empty: "Belum ada data untuk dilaporkan."
    },
    en: {
      export_format: "Save Format",
      export_report: "Save Report",
      pdf: "PDF (.pdf)",
      xlsx: "Excel (.xls)",
      docx: "Word (.doc)",
      csv: "CSV (.csv)",
      json: "JSON (.json)",
      html: "Web Page (.html)",
      title: "Inventory Report",
      generated: "Generated at",
      period: "Period",
      all_dates: "All dates",
      type: "Transaction type",
      all_tx: "All Transactions",
      stock_in: "Stock In",
      stock_out: "Stock Out",
      summary: "Summary",
      total_in: "Total Stock In",
      total_out: "Total Stock Out",
      total_products: "Total Products",
      stock_section: "Stock per Product",
      tx_section: "Transaction Details",
      code: "Product Code",
      name: "Product Name",
      category: "Category",
      unit: "Unit",
      stock: "Current Stock",
      in_period: "In (Period)",
      out_period: "Out (Period)",
      date: "Date",
      tx_type: "Type",
      qty: "Quantity",
      method: "Method",
      ref: "Reference",
      supplier: "Supplier",
      batch: "Batch",
      exp: "Expiration",
      notes: "Notes",
      no_tx: "No transactions for this filter.",
      no_prod: "No products yet.",
      ok: "Report saved successfully.",
      pdf_hint: "Choose \"Save as PDF\" in the print dialog.",
      bad_range: "Start date cannot be after end date.",
      empty: "There is no data to report yet."
    }
  };

  const L = (k) => TXT[lang()][k] || k;

  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[c]);

  /* ---------- Kumpulkan data laporan ---------- */
  function stockOf(product, batches) {
    const tracked = batches
      .filter((b) => b.productId === product.id)
      .reduce((s, b) => s + Number(b.quantity || 0), 0);
    const untracked = Number(product.untrackedStock || 0);

    if (tracked === 0 && untracked === 0 &&
        Number(product.stock || product.quantity || 0) > 0) {
      return Number(product.stock || product.quantity);
    }
    return tracked + untracked;
  }

  function collect() {
    const start = $("#report-start-date").value;
    const end = $("#report-end-date").value;
    const type = $("#report-type").value || "all";

    if (start && end && start > end) {
      return { error: L("bad_range") };
    }

    const products = readArr(KEY.products);
    const suppliers = readArr(KEY.suppliers);
    const batches = readArr(KEY.batches);
    const all = readArr(KEY.transactions);

    const pname = (id) => products.find((p) => p.id === id);
    const sname = (id) => suppliers.find((s) => s.id === id)?.name || "-";

    const txs = all
      .filter((t) => {
        const d = t.dateISO || "";
        return (!start || d >= start) &&
               (!end || d <= end) &&
               (type === "all" || t.type === type);
      })
      .map((t) => ({
        date: t.dateISO || "-",
        type: t.type === "Stock In" ? L("stock_in") : L("stock_out"),
        rawType: t.type,
        code: pname(t.productId)?.code || "-",
        name: pname(t.productId)?.name || "-",
        qty: Number(t.quantity || 0),
        method: t.method || "-",
        ref: t.reference || "-",
        supplier: sname(t.supplierId),
        batch: t.batch || "-",
        exp: t.expirationDate || "-",
        notes: t.notes || "-"
      }));

    // Total masuk/keluar mengikuti filter tanggal (bukan filter jenis),
    // supaya kolom per produk selalu lengkap.
    const inRange = all.filter((t) => {
      const d = t.dateISO || "";
      return (!start || d >= start) && (!end || d <= end);
    });

    const sumBy = (list, kind, pid) => list
      .filter((t) => t.type === kind && (!pid || t.productId === pid))
      .reduce((s, t) => s + Number(t.quantity || 0), 0);

    const stockRows = products.map((p) => ({
      code: p.code || "-",
      name: p.name || "-",
      category: p.category || "-",
      unit: p.unit || "-",
      stock: stockOf(p, batches),
      inP: sumBy(inRange, "Stock In", p.id),
      outP: sumBy(inRange, "Stock Out", p.id)
    }));

    return {
      filters: {
        start, end, type,
        period: (start || end)
          ? `${start || "…"} → ${end || "…"}`
          : L("all_dates"),
        typeLabel: type === "all" ? L("all_tx")
          : type === "Stock In" ? L("stock_in") : L("stock_out")
      },
      generated: new Date().toLocaleString(lang() === "en" ? "en-US" : "id-ID"),
      summary: {
        totalIn: sumBy(txs, "Stock In"),
        totalOut: sumBy(txs, "Stock Out"),
        totalProducts: products.length
      },
      stockRows,
      txs
    };
  }

  /* ---------- Builder per format ---------- */
  const STOCK_COLS = () => [
    ["code", L("code")], ["name", L("name")], ["category", L("category")],
    ["unit", L("unit")], ["stock", L("stock")],
    ["inP", L("in_period")], ["outP", L("out_period")]
  ];

  const TX_COLS = () => [
    ["date", L("date")], ["type", L("tx_type")], ["code", L("code")],
    ["name", L("name")], ["qty", L("qty")], ["method", L("method")],
    ["ref", L("ref")], ["supplier", L("supplier")], ["batch", L("batch")],
    ["exp", L("exp")], ["notes", L("notes")]
  ];

  function tableHTML(cols, rows, emptyMsg) {
    if (!rows.length) return `<p class="empty">${esc(emptyMsg)}</p>`;
    return `<table><thead><tr>${cols.map(([, h]) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) =>
        `<tr>${cols.map(([k]) => `<td>${esc(r[k])}</td>`).join("")}</tr>`
      ).join("")}</tbody></table>`;
  }

  function buildHTML(d, { office = "" } = {}) {
    const ns = office === "excel"
      ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"'
      : office === "word"
      ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
      : "";

    return `<!DOCTYPE html>
<html lang="${lang()}"${ns}>
<head>
<meta charset="UTF-8">
<title>${esc(L("title"))} - Stockwise</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; font-size: 12px; margin: 24px; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #1d4ed8; }
  h2 { font-size: 15px; margin: 24px 0 8px; }
  .meta { color: #64748b; margin: 2px 0; }
  table { border-collapse: collapse; width: 100%; margin-top: 6px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 11px; }
  th { background: #eff6ff; color: #1e3a8a; }
  tr:nth-child(even) td { background: #f8fafc; }
  .sum td:first-child { font-weight: bold; width: 220px; }
  .empty { color: #64748b; font-style: italic; }
  @media print { body { margin: 10mm; } h2 { page-break-after: avoid; } tr { page-break-inside: avoid; } }
</style>
</head>
<body>
  <h1>Stockwise — ${esc(L("title"))}</h1>
  <p class="meta">${esc(L("generated"))}: ${esc(d.generated)}</p>
  <p class="meta">${esc(L("period"))}: ${esc(d.filters.period)}</p>
  <p class="meta">${esc(L("type"))}: ${esc(d.filters.typeLabel)}</p>

  <h2>${esc(L("summary"))}</h2>
  <table class="sum">
    <tr><td>${esc(L("total_in"))}</td><td>${d.summary.totalIn}</td></tr>
    <tr><td>${esc(L("total_out"))}</td><td>${d.summary.totalOut}</td></tr>
    <tr><td>${esc(L("total_products"))}</td><td>${d.summary.totalProducts}</td></tr>
  </table>

  <h2>${esc(L("stock_section"))}</h2>
  ${tableHTML(STOCK_COLS(), d.stockRows, L("no_prod"))}

  <h2>${esc(L("tx_section"))}</h2>
  ${tableHTML(TX_COLS(), d.txs, L("no_tx"))}
</body>
</html>`;
  }

  function csvCell(v) {
    const s = String(v ?? "");
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function buildCSV(d) {
    const line = (arr) => arr.map(csvCell).join(",");
    const out = [];

    out.push(line(["Stockwise - " + L("title")]));
    out.push(line([L("generated"), d.generated]));
    out.push(line([L("period"), d.filters.period]));
    out.push(line([L("type"), d.filters.typeLabel]));
    out.push("");
    out.push(line([L("summary")]));
    out.push(line([L("total_in"), d.summary.totalIn]));
    out.push(line([L("total_out"), d.summary.totalOut]));
    out.push(line([L("total_products"), d.summary.totalProducts]));
    out.push("");
    out.push(line([L("stock_section")]));
    out.push(line(STOCK_COLS().map(([, h]) => h)));
    d.stockRows.forEach((r) => out.push(line(STOCK_COLS().map(([k]) => r[k]))));
    out.push("");
    out.push(line([L("tx_section")]));
    out.push(line(TX_COLS().map(([, h]) => h)));
    d.txs.forEach((r) => out.push(line(TX_COLS().map(([k]) => r[k]))));

    // BOM agar Excel membaca UTF-8 dengan benar.
    return "\uFEFF" + out.join("\r\n");
  }

  function buildJSON(d) {
    return JSON.stringify({
      app: "Stockwise",
      report: L("title"),
      generatedAt: new Date().toISOString(),
      filters: { startDate: d.filters.start || null, endDate: d.filters.end || null, type: d.filters.type },
      summary: d.summary,
      stock: d.stockRows,
      transactions: d.txs.map(({ rawType, ...rest }) => ({ ...rest, rawType }))
    }, null, 2);
  }

  /* ---------- Simpan / unduh ---------- */
  function download(content, mime, filename) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function printPDF(html) {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);

    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 2000);
    }, 350);
  }

  function exportReport() {
    const d = collect();

    if (d.error) { toast(d.error); return; }

    if (!d.stockRows.length && !d.txs.length) {
      toast(L("empty"));
      return;
    }

    const format = $("#report-export-format").value;
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `stockwise-report-${stamp}`;

    switch (format) {
      case "pdf":
        printPDF(buildHTML(d));
        toast(L("pdf_hint"));
        return;
      case "xlsx":
        download(buildHTML(d, { office: "excel" }), "application/vnd.ms-excel;charset=utf-8", `${base}.xls`);
        break;
      case "docx":
        download(buildHTML(d, { office: "word" }), "application/msword;charset=utf-8", `${base}.doc`);
        break;
      case "csv":
        download(buildCSV(d), "text/csv;charset=utf-8", `${base}.csv`);
        break;
      case "json":
        download(buildJSON(d), "application/json;charset=utf-8", `${base}.json`);
        break;
      case "html":
        download(buildHTML(d), "text/html;charset=utf-8", `${base}.html`);
        break;
    }

    toast(L("ok"));
  }

  /* ---------- Sisipkan UI ke halaman Reports ---------- */
  const FORMATS = ["pdf", "xlsx", "docx", "csv", "json", "html"];

  function injectStyle() {
    const style = document.createElement("style");
    style.textContent = `
      .export-box { display:flex; gap:10px; align-items:end; flex-wrap:wrap; margin:14px 0 4px; padding:14px; border:1px dashed var(--line); border-radius:11px; background:var(--surface-2); }
      .export-box > div { min-width:200px; flex:0 1 260px; }
      .export-box select { width:100%; }
      @media (max-width:700px){ .export-box > div { flex:1 1 100%; } .export-box .btn { width:100%; } }
    `;
    document.head.appendChild(style);
  }

  function injectUI() {
    const generate = $("#generate-report");
    if (!generate || $("#report-export-format")) return;

    const box = document.createElement("div");
    box.className = "export-box";
    box.innerHTML = `
      <div>
        <label for="report-export-format" id="export-format-label"></label>
        <select id="report-export-format">
          ${FORMATS.map((f) => `<option value="${f}"></option>`).join("")}
        </select>
      </div>
      <button class="btn primary" id="export-report" type="button">⬇ <span id="export-btn-text"></span></button>
    `;

    generate.insertAdjacentElement("afterend", box);
    $("#export-report").addEventListener("click", exportReport);
    applyLabels();
  }

  function applyLabels() {
    const label = $("#export-format-label");
    const btn = $("#export-btn-text");
    const select = $("#report-export-format");
    if (!label || !btn || !select) return;

    label.textContent = L("export_format");
    btn.textContent = L("export_report");
    [...select.options].forEach((o) => { o.textContent = L(o.value); });
  }

  // Ikuti perubahan bahasa dari script.js (listener ini terdaftar setelahnya).
  ["#language-button", "#save-settings"].forEach((sel) => {
    $(sel)?.addEventListener("click", () => setTimeout(applyLabels, 0));
  });

  injectStyle();
  injectUI();
})();
