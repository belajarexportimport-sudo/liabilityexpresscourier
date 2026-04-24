/**
 * Insurance / Liability Calculator — UPS & FedEx
 * ================================================
 * Referensi:
 *  - UPS Rate & Service Guide 2025
 *  - FedEx Standard List Rates 2026 (eff. Jan 5, 2026)
 *
 * ===== FORMULA UPS =====
 * - Nilai ≤ $100           → Fee = $0 (termasuk dalam layanan)
 * - $100 < Nilai ≤ $300   → Fee = $2.70 (minimum flat)
 * - Nilai > $300           → Fee = CEILING((Nilai − $100) / 100) × $2.10
 *
 * ===== FORMULA FEDEX =====
 * - Nilai ≤ $100           → Fee = $0 (termasuk dalam layanan)
 * - $100 < Nilai ≤ $300   → Fee = $3.50 (minimum flat)
 * - Nilai > $300           → Fee = CEILING(Nilai / 100) × $1.25
 */

'use strict';

// ─────────────────────────────────────────────
//  CONFIG
// ─────────────────────────────────────────────
const CONFIG = {
  UPS: {
    freeCoverage: 100,
    minChargeTier: { max: 300, fee: 2.70 },      // flat fee untuk $100-$300
    ratePerHundred: 2.10,                          // per $100 di atas $100
    maxDeclared: 50000,
  },
  FEDEX: {
    freeCoverage: 100,
    minChargeTier: { max: 300, fee: 3.50 },      // flat fee untuk $100-$300
    ratePerHundred: 1.25,                          // per $100 dari total nilai
    maxDeclared: 50000,
  },
  RANGE_TABLE_VALUES: [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000],
};

// Default kurs USD → IDR
let usdToIdr = 16300;

// ─────────────────────────────────────────────
//  CALCULATION FUNCTIONS
// ─────────────────────────────────────────────

/**
 * Hitung biaya UPS Declared Value
 * @param {number} declaredValueUSD - Nilai barang dalam USD
 * @returns {{ fee: number, note: string }}
 */
function calcUPS(declaredValueUSD) {
  const v = declaredValueUSD;
  if (v <= 0) return { fee: 0, note: '' };

  if (v <= CONFIG.UPS.freeCoverage) {
    return { fee: 0, note: 'Nilai ≤ $100 — termasuk dalam biaya pengiriman.' };
  }

  if (v <= CONFIG.UPS.minChargeTier.max) {
    return {
      fee: CONFIG.UPS.minChargeTier.fee,
      note: `Nilai $100–$300 — flat minimum fee $${CONFIG.UPS.minChargeTier.fee.toFixed(2)}.`,
    };
  }

  // Nilai > $300: CEILING((Nilai − 100) / 100) × $2.10
  const excessOver100 = v - CONFIG.UPS.freeCoverage;
  const units = Math.ceil(excessOver100 / 100);
  const fee = units * CONFIG.UPS.ratePerHundred;
  return {
    fee: roundCents(fee),
    note: `⌈(${fmt(v)} − $100) ÷ 100⌉ = ${units} units × $${CONFIG.UPS.ratePerHundred}`,
  };
}

/**
 * Hitung biaya FedEx Declared Value
 * @param {number} declaredValueUSD - Nilai barang dalam USD
 * @returns {{ fee: number, note: string }}
 */
function calcFedEx(declaredValueUSD) {
  const v = declaredValueUSD;
  if (v <= 0) return { fee: 0, note: '' };

  if (v <= CONFIG.FEDEX.freeCoverage) {
    return { fee: 0, note: 'Nilai ≤ $100 — termasuk dalam biaya pengiriman.' };
  }

  if (v <= CONFIG.FEDEX.minChargeTier.max) {
    return {
      fee: CONFIG.FEDEX.minChargeTier.fee,
      note: `Nilai $100–$300 — flat minimum fee $${CONFIG.FEDEX.minChargeTier.fee.toFixed(2)}.`,
    };
  }

  // Nilai > $300: CEILING(Nilai / 100) × $1.25
  const units = Math.ceil(v / 100);
  const fee = units * CONFIG.FEDEX.ratePerHundred;
  return {
    fee: roundCents(fee),
    note: `⌈${fmt(v)} ÷ 100⌉ = ${units} units × $${CONFIG.FEDEX.ratePerHundred}`,
  };
}

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function roundCents(n) { return Math.round(n * 100) / 100; }
function fmt(n) { return '$' + n.toFixed(2); }
function fmtIdr(n) {
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}
function toIdr(usd) { return usd * usdToIdr; }

// ─────────────────────────────────────────────
//  UI HELPERS
// ─────────────────────────────────────────────
function showResult(containerId) {
  const el = document.getElementById(containerId);
  el.style.display = 'block';
  el.style.animation = 'none'; el.offsetHeight; // reflow
  el.style.animation = '';
}

function renderResult({ carrier, valor, feeUSD, note }) {
  const prefix = carrier.toLowerCase();
  const idr = toIdr(feeUSD);

  document.getElementById(`${prefix}-res-value`).textContent = fmt(valor) + ` (${fmtIdr(toIdr(valor))})`;
  document.getElementById(`${prefix}-res-fee`).textContent = feeUSD === 0 ? 'Gratis' : fmt(feeUSD);
  document.getElementById(`${prefix}-res-fee-idr`).textContent = feeUSD === 0 ? '—' : fmtIdr(idr);
  document.getElementById(`${prefix}-res-note`).textContent = note;

  document.getElementById(`${prefix}-res-fee`).parentElement.classList.toggle('highlight', feeUSD > 0);
  showResult(`${prefix}-result`);
}

// ─────────────────────────────────────────────
//  KURS EDITOR
// ─────────────────────────────────────────────
const rateDisplay = document.getElementById('rate-value-display');
const rateEditor = document.getElementById('rate-editor');
const rateEditBtn = document.getElementById('rate-edit-btn');
const applyRateBtn = document.getElementById('apply-rate-btn');
const customRateInput = document.getElementById('custom-rate');

rateEditBtn.addEventListener('click', () => {
  const open = rateEditor.style.display !== 'none';
  rateEditor.style.display = open ? 'none' : 'block';
  rateEditor.style.animation = open ? '' : 'fadeSlide 0.3s ease';
});

applyRateBtn.addEventListener('click', () => {
  const val = parseFloat(customRateInput.value);
  if (val && val > 0) {
    usdToIdr = val;
    rateDisplay.textContent = fmtIdr(usdToIdr).replace('Rp ', 'Rp ');
    rateEditor.style.display = 'none';
  }
});

// ─────────────────────────────────────────────
//  CARRIER TABS
// ─────────────────────────────────────────────
const tabs = document.querySelectorAll('.carrier-tab');
const panels = { ups: 'panel-ups', fedex: 'panel-fedex', compare: 'panel-compare' };

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const carrier = tab.dataset.carrier;
    Object.values(panels).forEach(id => {
      document.getElementById(id).style.display = 'none';
    });
    document.getElementById(panels[carrier]).style.display = carrier === 'compare' ? 'block' : 'grid';
  });
});

// ─────────────────────────────────────────────
//  IDR ↔ USD SYNC
// ─────────────────────────────────────────────
function setupIdrSync(usdInputId, idrInputId) {
  const usdInput = document.getElementById(usdInputId);
  const idrInput = document.getElementById(idrInputId);
  let updating = false;

  usdInput.addEventListener('input', () => {
    if (updating) return; updating = true;
    const val = parseFloat(usdInput.value);
    idrInput.value = val > 0 ? Math.round(val * usdToIdr) : '';
    updating = false;
  });

  idrInput.addEventListener('input', () => {
    if (updating) return; updating = true;
    const val = parseFloat(idrInput.value);
    usdInput.value = val > 0 ? (val / usdToIdr).toFixed(2) : '';
    updating = false;
  });
}

setupIdrSync('ups-valor', 'ups-valor-idr');
setupIdrSync('fedex-valor', 'fedex-valor-idr');
setupIdrSync('cmp-valor', 'cmp-valor-idr');

// ─────────────────────────────────────────────
//  UPS CALC
// ─────────────────────────────────────────────
document.getElementById('calc-ups-btn').addEventListener('click', () => {
  const raw = parseFloat(document.getElementById('ups-valor').value);
  if (isNaN(raw) || raw < 0) { alert('Masukkan nilai barang yang valid.'); return; }
  const { fee, note } = calcUPS(raw);
  renderResult({ carrier: 'ups', valor: raw, feeUSD: fee, note });
});

// ─────────────────────────────────────────────
//  FEDEX CALC
// ─────────────────────────────────────────────
document.getElementById('calc-fedex-btn').addEventListener('click', () => {
  const raw = parseFloat(document.getElementById('fedex-valor').value);
  if (isNaN(raw) || raw < 0) { alert('Masukkan nilai barang yang valid.'); return; }
  const { fee, note } = calcFedEx(raw);
  renderResult({ carrier: 'fedex', valor: raw, feeUSD: fee, note });
});

// ─────────────────────────────────────────────
//  COMPARE CALC
// ─────────────────────────────────────────────
document.getElementById('calc-cmp-btn').addEventListener('click', () => {
  const raw = parseFloat(document.getElementById('cmp-valor').value);
  if (isNaN(raw) || raw < 0) { alert('Masukkan nilai barang yang valid.'); return; }

  const ups = calcUPS(raw);
  const fedex = calcFedEx(raw);

  // Update columns
  document.getElementById('cmp-ups-fee').textContent = ups.fee === 0 ? 'Gratis' : fmt(ups.fee);
  document.getElementById('cmp-ups-fee-idr').textContent = ups.fee === 0 ? '—' : fmtIdr(toIdr(ups.fee));
  document.getElementById('cmp-ups-note').textContent = ups.note;

  document.getElementById('cmp-fedex-fee').textContent = fedex.fee === 0 ? 'Gratis' : fmt(fedex.fee);
  document.getElementById('cmp-fedex-fee-idr').textContent = fedex.fee === 0 ? '—' : fmtIdr(toIdr(fedex.fee));
  document.getElementById('cmp-fedex-note').textContent = fedex.note;

  // Winner highlight
  const upsCol = document.getElementById('cmp-ups-col');
  const fedexCol = document.getElementById('cmp-fedex-col');
  upsCol.classList.remove('winner'); fedexCol.classList.remove('winner');
  // Remove old badges
  upsCol.querySelectorAll('.winner-badge').forEach(el => el.remove());
  fedexCol.querySelectorAll('.winner-badge').forEach(el => el.remove());

  if (ups.fee < fedex.fee) {
    upsCol.classList.add('winner');
    upsCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else if (fedex.fee < ups.fee) {
    fedexCol.classList.add('winner');
    fedexCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else {
    // Same price
    upsCol.insertAdjacentHTML('beforeend', '<span class="winner-badge" style="color:#a1a1c1;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1)">= Sama</span>');
    fedexCol.insertAdjacentHTML('beforeend', '<span class="winner-badge" style="color:#a1a1c1;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1)">= Sama</span>');
  }

  document.getElementById('compare-result').style.display = 'flex';

  // Build range table
  buildRangeTable(raw);
  document.getElementById('range-table-wrap').style.display = 'block';
});

// ─────────────────────────────────────────────
//  RANGE TABLE
// ─────────────────────────────────────────────
function buildRangeTable(focusValue) {
  // Build a sorted list of values including the user's value
  const values = [...new Set([...CONFIG.RANGE_TABLE_VALUES, Math.round(focusValue)])].sort((a, b) => a - b);
  const tbody = document.getElementById('comp-table-body');
  tbody.innerHTML = '';

  values.forEach(v => {
    const ups = calcUPS(v);
    const fedex = calcFedEx(v);
    const diff = roundCents(Math.abs(ups.fee - fedex.fee));
    let winner = '—';
    let upsClass = 'td-ups', fedexClass = 'td-fedex';
    if (ups.fee < fedex.fee) { winner = '<span class="td-winner-ups">UPS</span>'; }
    else if (fedex.fee < ups.fee) { winner = '<span class="td-winner-fedex">FedEx</span>'; }
    else { winner = '<span class="td-same">Sama</span>'; }

    const isFocus = v === Math.round(focusValue);
    const rowStyle = isFocus ? ' style="background:rgba(99,102,241,0.1);"' : '';

    tbody.insertAdjacentHTML('beforeend', `
      <tr${rowStyle}>
        <td>${isFocus ? '<strong>' : ''}${fmt(v)}${isFocus ? '</strong>' : ''}</td>
        <td class="${upsClass}">${ups.fee === 0 ? 'Gratis' : fmt(ups.fee)}</td>
        <td class="${fedexClass}">${fedex.fee === 0 ? 'Gratis' : fmt(fedex.fee)}</td>
        <td>${diff > 0 ? fmt(diff) : '—'}</td>
        <td>${winner}</td>
      </tr>
    `);
  });
}

// ─────────────────────────────────────────────
//  ENTER KEY SUPPORT
// ─────────────────────────────────────────────
document.getElementById('ups-valor').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-ups-btn').click();
});
document.getElementById('ups-valor-idr').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-ups-btn').click();
});
document.getElementById('fedex-valor').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-fedex-btn').click();
});
document.getElementById('fedex-valor-idr').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-fedex-btn').click();
});
document.getElementById('cmp-valor').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-cmp-btn').click();
});
document.getElementById('cmp-valor-idr').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-cmp-btn').click();
});
