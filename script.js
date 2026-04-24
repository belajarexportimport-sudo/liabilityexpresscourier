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
 * - UPS tidak pakai berat; free coverage selalu $100 flat
 *
 * ===== FORMULA FEDEX (INTERNASIONAL) =====
 * Free Liability = MAX($100 , berat_kg × $20.00)   [= $9.07/lbs]
 * - Nilai ≤ freeLiability  → Fee = $0 (termasuk dalam layanan)
 * - freeLiab < Nilai ≤ freeLiab+$200 → Fee = $3.50 (minimum flat)
 * - Nilai > freeLiab+$200  → Fee = CEILING((Nilai − freeLiability) / 100) × $1.25
 *
 * Catatan: Karena batas minimum tier dilekatkan ke freeLiability,
 *   tier $3.50 berlaku untuk selisih ≤ $200 di atas freeLiability.
 */

'use strict';

// ─────────────────────────────────────────────
//  CONFIG
// ─────────────────────────────────────────────
const CONFIG = {
  UPS: {
    freeCoverage: 100,                             // selalu flat $100, tidak berbasis berat
    minChargeTier: { max: 300, fee: 2.70 },        // flat fee untuk $100-$300
    ratePerHundred: 2.10,                          // per $100 di atas $100
    maxDeclared: 50000,
  },
  FEDEX: {
    freePerKg: 20.00,                              // $20/kg atau $9.07/lbs (internasional)
    freeMin: 100,                                  // minimum free coverage $100
    minChargeBand: 200,                            // tier flat berlaku untuk selisih ≤ $200
    minChargeFee: 3.50,                            // flat fee pada tier minimal
    ratePerHundred: 1.25,                          // per $100 dari selisih di atas freeLiability
    maxDeclared: 50000,
  },
  RANGE_TABLE_VALUES: [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000],
};

// Helper: hitung free liability FedEx berdasar berat
function fedexFreeLiability(weightKg) {
  const kg = (weightKg && weightKg > 0) ? weightKg : 0;
  return Math.max(CONFIG.FEDEX.freeMin, kg * CONFIG.FEDEX.freePerKg);
}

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
 * Hitung biaya FedEx Declared Value (mendukung berat untuk free liability berbasis kg)
 * @param {number} declaredValueUSD - Nilai barang dalam USD
 * @param {number} [weightKg=0]     - Berat paket dalam kg (opsional; 0 = gunakan $100 flat)
 * @returns {{ fee: number, note: string, freeLiability: number }}
 */
function calcFedEx(declaredValueUSD, weightKg) {
  const v = declaredValueUSD;
  const w = (weightKg && weightKg > 0) ? weightKg : 0;
  const freeLiab = fedexFreeLiability(w);

  if (v <= 0) return { fee: 0, note: '', freeLiability: freeLiab };

  if (v <= freeLiab) {
    const note = w > 0
      ? `Nilai ≤ MAX($100, ${w}kg × $20) = ${fmt(freeLiab)} — termasuk dalam biaya pengiriman (gratis).`
      : `Nilai ≤ $100 — termasuk dalam biaya pengiriman (gratis).`;
    return { fee: 0, note, freeLiability: freeLiab };
  }

  const excess = v - freeLiab;  // selisih di atas free liability

  // Tier flat minimum: jika selisih ≤ $200
  if (excess <= CONFIG.FEDEX.minChargeBand) {
    const note = w > 0
      ? `Selisih ${fmt(excess)} ≤ $200 di atas free liability ${fmt(freeLiab)} → flat fee $${CONFIG.FEDEX.minChargeFee.toFixed(2)}.`
      : `Selisih $${excess.toFixed(2)} ≤ $200 di atas $100 → flat fee $${CONFIG.FEDEX.minChargeFee.toFixed(2)}.`;
    return { fee: CONFIG.FEDEX.minChargeFee, note, freeLiability: freeLiab };
  }

  // Selisih > $200: CEILING(excess / 100) × $1.25
  const units = Math.ceil(excess / 100);
  const fee = units * CONFIG.FEDEX.ratePerHundred;
  return {
    fee: roundCents(fee),
    note: `⌈(${fmt(v)} − ${fmt(freeLiab)}) ÷ 100⌉ = ${units} units × $${CONFIG.FEDEX.ratePerHundred}`,
    freeLiability: freeLiab,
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

function renderResult({ carrier, valor, feeUSD, note, freeLiab }) {
  const prefix = carrier.toLowerCase();
  const idr = toIdr(feeUSD);

  document.getElementById(`${prefix}-res-value`).textContent = fmt(valor) + ` (${fmtIdr(toIdr(valor))})`;
  document.getElementById(`${prefix}-res-fee`).textContent = feeUSD === 0 ? 'Gratis' : fmt(feeUSD);
  document.getElementById(`${prefix}-res-fee-idr`).textContent = feeUSD === 0 ? '—' : fmtIdr(idr);
  document.getElementById(`${prefix}-res-note`).textContent = note;

  // Tampilkan free liability baris khusus jika FedEx dengan berat
  const freeLiabRow = document.getElementById(`${prefix}-res-freeliab-row`);
  if (freeLiabRow) {
    if (freeLiab && freeLiab > 100) {
      freeLiabRow.style.display = 'flex';
      document.getElementById(`${prefix}-res-freeliab`).textContent =
        fmt(freeLiab) + ` (${fmtIdr(toIdr(freeLiab))})`;
    } else {
      freeLiabRow.style.display = 'none';
    }
  }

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
  const wkg = parseFloat(document.getElementById('fedex-weight').value) || 0;
  if (isNaN(raw) || raw < 0) { alert('Masukkan nilai barang yang valid.'); return; }
  const { fee, note, freeLiability } = calcFedEx(raw, wkg);
  renderResult({ carrier: 'fedex', valor: raw, feeUSD: fee, note, freeLiab: freeLiability });
});

// ─────────────────────────────────────────────
//  COMPARE CALC
// ─────────────────────────────────────────────
document.getElementById('calc-cmp-btn').addEventListener('click', () => {
  const raw = parseFloat(document.getElementById('cmp-valor').value);
  const wkg = parseFloat(document.getElementById('cmp-weight').value) || 0;
  if (isNaN(raw) || raw < 0) { alert('Masukkan nilai barang yang valid.'); return; }

  const ups = calcUPS(raw);
  const fedex = calcFedEx(raw, wkg);

  // Update columns
  document.getElementById('cmp-ups-fee').textContent = ups.fee === 0 ? 'Gratis' : fmt(ups.fee);
  document.getElementById('cmp-ups-fee-idr').textContent = ups.fee === 0 ? '—' : fmtIdr(toIdr(ups.fee));
  document.getElementById('cmp-ups-note').textContent = ups.note;

  document.getElementById('cmp-fedex-fee').textContent = fedex.fee === 0 ? 'Gratis' : fmt(fedex.fee);
  document.getElementById('cmp-fedex-fee-idr').textContent = fedex.fee === 0 ? '—' : fmtIdr(toIdr(fedex.fee));
  document.getElementById('cmp-fedex-note').textContent = fedex.note;

  // Tampilkan free liability FedEx jika berbasis berat
  const cmpFedexLiab = document.getElementById('cmp-fedex-liab');
  if (cmpFedexLiab) {
    if (fedex.freeLiability > 100) {
      cmpFedexLiab.style.display = 'block';
      cmpFedexLiab.textContent = `Free liability: ${fmt(fedex.freeLiability)} (${wkg}kg × $20)`;
    } else {
      cmpFedexLiab.style.display = 'none';
    }
  }

  // Winner highlight
  const upsCol = document.getElementById('cmp-ups-col');
  const fedexCol = document.getElementById('cmp-fedex-col');
  upsCol.classList.remove('winner'); fedexCol.classList.remove('winner');
  upsCol.querySelectorAll('.winner-badge').forEach(el => el.remove());
  fedexCol.querySelectorAll('.winner-badge').forEach(el => el.remove());

  if (ups.fee < fedex.fee) {
    upsCol.classList.add('winner');
    upsCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else if (fedex.fee < ups.fee) {
    fedexCol.classList.add('winner');
    fedexCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else {
    upsCol.insertAdjacentHTML('beforeend', '<span class="winner-badge" style="color:#a1a1c1;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1)">= Sama</span>');
    fedexCol.insertAdjacentHTML('beforeend', '<span class="winner-badge" style="color:#a1a1c1;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1)">= Sama</span>');
  }

  document.getElementById('compare-result').style.display = 'flex';

  // Build range table (dengan berat untuk FedEx)
  buildRangeTable(raw, wkg);
  document.getElementById('range-table-wrap').style.display = 'block';
});

// ─────────────────────────────────────────────
//  RANGE TABLE
// ─────────────────────────────────────────────
function buildRangeTable(focusValue, weightKg) {
  const values = [...new Set([...CONFIG.RANGE_TABLE_VALUES, Math.round(focusValue)])].sort((a, b) => a - b);
  const tbody = document.getElementById('comp-table-body');
  tbody.innerHTML = '';

  const wkg = weightKg || 0;
  const freeLiab = fedexFreeLiability(wkg);

  // Update table header to show FedEx free liability if weight-based
  const thFedex = document.querySelector('#comp-table thead tr th:nth-child(3)');
  if (thFedex) {
    thFedex.textContent = wkg > 0
      ? `FedEx Fee (free: ${fmt(freeLiab)})`
      : 'FedEx Fee (USD)';
  }

  values.forEach(v => {
    const ups = calcUPS(v);
    const fedex = calcFedEx(v, wkg);
    const diff = roundCents(Math.abs(ups.fee - fedex.fee));
    let winner = '—';
    if (ups.fee < fedex.fee) { winner = '<span class="td-winner-ups">UPS</span>'; }
    else if (fedex.fee < ups.fee) { winner = '<span class="td-winner-fedex">FedEx</span>'; }
    else { winner = '<span class="td-same">Sama</span>'; }

    const isFocus = v === Math.round(focusValue);
    const rowStyle = isFocus ? ' style="background:rgba(99,102,241,0.1);"' : '';

    tbody.insertAdjacentHTML('beforeend', `
      <tr${rowStyle}>
        <td>${isFocus ? '<strong>' : ''}${fmt(v)}${isFocus ? '</strong>' : ''}</td>
        <td class="td-ups">${ups.fee === 0 ? 'Gratis' : fmt(ups.fee)}</td>
        <td class="td-fedex">${fedex.fee === 0 ? 'Gratis' : fmt(fedex.fee)}</td>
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
document.getElementById('fedex-weight').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-fedex-btn').click();
});
document.getElementById('cmp-weight').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-cmp-btn').click();
});
document.getElementById('cmp-valor').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-cmp-btn').click();
});
document.getElementById('cmp-valor-idr').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('calc-cmp-btn').click();
});
