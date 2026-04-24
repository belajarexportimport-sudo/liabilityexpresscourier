/**
 * Insurance / Liability Calculator — UPS & FedEx
 * ================================================
 * Formula dari Excel:
 *
 * ===== UPS =====
 * =IF(E3 <= E4; 0; CEILING((E3 - E4) / E4; 1) * E5)
 *   E3 = Nilai Barang (IDR)
 *   E4 = Batas Gratis UPS (IDR)   ← juga dipakai sebagai step CEILING
 *   E5 = Biaya Premi per Kelipatan (IDR)
 *
 * ===== FedEx =====
 * =IF(B2 <= MAX(B4; (B3*2.20462)*B5); 0; CEILING((B2 - MAX(B4; (B3*2.20462)*B5)) / B4; 1) * B6)
 *   B2 = Nilai Barang (IDR)
 *   B3 = Berat Barang (kg)
 *   B4 = Batas Minimum (IDR)       ← juga dipakai sebagai step CEILING
 *   B5 = Rate Berat per Lbs (IDR)
 *   B6 = Biaya Premi per Kelipatan (IDR)
 *   FreeCoverage = MAX(B4, B3 × 2.20462 × B5)
 */

'use strict';

// ─────────────────────────────────────────────
//  CONFIG (semua dalam IDR — sesuai default Excel)
// ─────────────────────────────────────────────
const DEFAULTS = {
  UPS: {
    batasGratis:       1_480_000,  // IDR — free coverage sekaligus step CEILING
    biayaPerKelipatan:    32_710,  // IDR per unit
  },
  FEDEX: {
    batasMinimum:      1_375_000,  // IDR — free coverage minimum sekaligus step CEILING
    ratePerLbs:          125_000,  // IDR per lbs
    biayaPerKelipatan:    34_000,  // IDR per unit
  },
};

// Live config (bisa diedit user)
let CFG = JSON.parse(JSON.stringify(DEFAULTS));

// Default kurs USD → IDR
let usdToIdr = 16300;

// ─────────────────────────────────────────────
//  CALCULATION FUNCTIONS (all in IDR)
// ─────────────────────────────────────────────

/**
 * Hitung biaya UPS Declared Value
 * Formula Excel: =IF(E3 <= E4; 0; CEILING((E3 - E4) / E4; 1) * E5)
 *
 * @param {number} nilaiIDR - Nilai barang dalam IDR
 * @returns {{ fee: number, note: string }}
 */
function calcUPS(nilaiIDR) {
  const bg  = CFG.UPS.batasGratis;
  const bpk = CFG.UPS.biayaPerKelipatan;

  if (nilaiIDR <= bg) {
    return {
      fee: 0,
      note: `Nilai ${fmtIdr(nilaiIDR)} ≤ Batas Gratis ${fmtIdr(bg)} → Gratis`,
    };
  }

  const units = Math.ceil((nilaiIDR - bg) / bg);
  const fee   = units * bpk;
  return {
    fee,
    note: `⌈(${fmtIdr(nilaiIDR)} − ${fmtIdr(bg)}) ÷ ${fmtIdr(bg)}⌉ = ${units} unit × ${fmtIdr(bpk)}`,
  };
}

/**
 * Hitung biaya FedEx Declared Value
 * Formula Excel: =IF(B2 <= MAX(B4; (B3*2.20462)*B5); 0; CEILING((B2 - MAX(B4; (B3*2.20462)*B5)) / B4; 1) * B6)
 *
 * @param {number} nilaiIDR  - Nilai barang dalam IDR
 * @param {number} beratKg   - Berat dalam kg
 * @returns {{ fee: number, freeCoverage: number, note: string }}
 */
function calcFedEx(nilaiIDR, beratKg) {
  const bm  = CFG.FEDEX.batasMinimum;
  const rpl = CFG.FEDEX.ratePerLbs;
  const bpk = CFG.FEDEX.biayaPerKelipatan;
  const kg  = beratKg > 0 ? beratKg : 0;
  const lbs = kg * 2.20462;

  // Free coverage = MAX(BatasMin, berat_lbs × RatePerLbs)
  const weightCoverage = lbs * rpl;
  const freeCoverage   = Math.max(bm, weightCoverage);

  if (nilaiIDR <= freeCoverage) {
    const noteWeight = kg > 0
      ? `${kg}kg × 2.20462 × ${fmtIdr(rpl)} = ${fmtIdr(Math.round(weightCoverage))}`
      : `(berat tidak diisi)`;
    return {
      fee: 0,
      freeCoverage,
      note: `Nilai ≤ MAX(${fmtIdr(bm)}, ${noteWeight}) = ${fmtIdr(Math.round(freeCoverage))} → Gratis`,
    };
  }

  const units = Math.ceil((nilaiIDR - freeCoverage) / bm);
  const fee   = units * bpk;

  return {
    fee,
    freeCoverage,
    note: `⌈(${fmtIdr(nilaiIDR)} − ${fmtIdr(Math.round(freeCoverage))}) ÷ ${fmtIdr(bm)}⌉ = ${units} unit × ${fmtIdr(bpk)}`,
  };
}

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function fmtIdr(n) {
  return 'Rp\u00a0' + Math.round(n).toLocaleString('id-ID');
}
function fmtUsd(n) {
  return '$' + (n / usdToIdr).toFixed(2);
}
function toUsd(idr) { return idr / usdToIdr; }
function toIdr(usd) { return usd * usdToIdr; }

// ─────────────────────────────────────────────
//  UI HELPERS
// ─────────────────────────────────────────────
function showEl(id) {
  const el = document.getElementById(id);
  el.style.display = 'block';
  el.style.animation = 'none'; el.offsetHeight;
  el.style.animation = '';
}
function hideEl(id) { document.getElementById(id).style.display = 'none'; }

function el(id) { return document.getElementById(id); }

function renderResult({ carrier, nilaiIDR, beratKg, feeIDR, freeCoverageIDR, note }) {
  const p = carrier.toLowerCase();

  el(`${p}-res-nilai`).textContent    = fmtIdr(nilaiIDR) + '  |  ' + fmtUsd(nilaiIDR);
  el(`${p}-res-berat`).textContent    = beratKg > 0 ? beratKg + ' kg  (' + (beratKg * 2.20462).toFixed(3) + ' lbs)' : '—';
  el(`${p}-res-fee`).textContent      = feeIDR === 0 ? 'Gratis' : fmtIdr(feeIDR);
  el(`${p}-res-fee-usd`).textContent  = feeIDR === 0 ? '—' : fmtUsd(feeIDR);
  el(`${p}-res-note`).textContent     = note;

  const fcRow = el(`${p}-res-fc-row`);
  if (fcRow) {
    if (freeCoverageIDR !== undefined) {
      fcRow.style.display = 'flex';
      el(`${p}-res-fc`).textContent = fmtIdr(freeCoverageIDR) + '  |  ' + fmtUsd(freeCoverageIDR);
    } else {
      fcRow.style.display = 'none';
    }
  }

  el(`${p}-res-fee`).closest('.result-row').classList.toggle('highlight', feeIDR > 0);
  showEl(`${p}-result`);
}

// ─────────────────────────────────────────────
//  KURS EDITOR
// ─────────────────────────────────────────────
el('rate-edit-btn').addEventListener('click', () => {
  const open = el('rate-editor').style.display !== 'none';
  el('rate-editor').style.display = open ? 'none' : 'block';
});

el('apply-rate-btn').addEventListener('click', () => {
  const val = parseFloat(el('custom-rate').value);
  if (val && val > 0) {
    usdToIdr = val;
    el('rate-value-display').textContent = 'Rp\u00a0' + Math.round(usdToIdr).toLocaleString('id-ID');
    el('rate-editor').style.display = 'none';
    // Sync USD fields if IDR fields have values
    syncAllUsd();
  }
});

// ─────────────────────────────────────────────
//  CONSTANTS CONFIG EDITOR
// ─────────────────────────────────────────────
el('config-toggle-btn').addEventListener('click', () => {
  const panel = el('config-panel');
  const isOpen = panel.style.display !== 'none';
  panel.style.display = isOpen ? 'none' : 'block';
  el('config-toggle-btn').textContent = isOpen ? '⚙️ Konfigurasi Konstanta' : '⚙️ Tutup Konfigurasi';
});

el('apply-config-btn').addEventListener('click', () => {
  const readIdr = id => {
    const v = parseFloat(el(id).value.replace(/\./g, '').replace(',', '.'));
    return isNaN(v) || v <= 0 ? null : v;
  };

  const upsBG  = readIdr('cfg-ups-batas-gratis');
  const upsBPK = readIdr('cfg-ups-biaya');
  const fdxBM  = readIdr('cfg-fdx-batas-min');
  const fdxRPL = readIdr('cfg-fdx-rate-lbs');
  const fdxBPK = readIdr('cfg-fdx-biaya');

  if (upsBG)  CFG.UPS.batasGratis       = upsBG;
  if (upsBPK) CFG.UPS.biayaPerKelipatan = upsBPK;
  if (fdxBM)  CFG.FEDEX.batasMinimum    = fdxBM;
  if (fdxRPL) CFG.FEDEX.ratePerLbs      = fdxRPL;
  if (fdxBPK) CFG.FEDEX.biayaPerKelipatan = fdxBPK;

  showToast('✓ Konstanta berhasil diperbarui');
  el('config-panel').style.display = 'none';
  el('config-toggle-btn').textContent = '⚙️ Konfigurasi Konstanta';
});

el('reset-config-btn').addEventListener('click', () => {
  CFG = JSON.parse(JSON.stringify(DEFAULTS));
  el('cfg-ups-batas-gratis').value = DEFAULTS.UPS.batasGratis.toLocaleString('id-ID');
  el('cfg-ups-biaya').value        = DEFAULTS.UPS.biayaPerKelipatan.toLocaleString('id-ID');
  el('cfg-fdx-batas-min').value    = DEFAULTS.FEDEX.batasMinimum.toLocaleString('id-ID');
  el('cfg-fdx-rate-lbs').value     = DEFAULTS.FEDEX.ratePerLbs.toLocaleString('id-ID');
  el('cfg-fdx-biaya').value        = DEFAULTS.FEDEX.biayaPerKelipatan.toLocaleString('id-ID');
  showToast('↺ Reset ke nilai default');
});

function showToast(msg) {
  const t = el('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ─────────────────────────────────────────────
//  CARRIER TABS
// ─────────────────────────────────────────────
const tabs   = document.querySelectorAll('.carrier-tab');
const panels = { ups: 'panel-ups', fedex: 'panel-fedex', compare: 'panel-compare' };

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const carrier = tab.dataset.carrier;
    Object.values(panels).forEach(id => {
      el(id).style.display = 'none';
    });
    el(panels[carrier]).style.display = carrier === 'compare' ? 'block' : 'grid';
  });
});

// ─────────────────────────────────────────────
//  IDR ↔ USD SYNC
// ─────────────────────────────────────────────
function setupSync(idrId, usdId) {
  const idrInput = el(idrId);
  const usdInput = el(usdId);
  let busy = false;

  idrInput.addEventListener('input', () => {
    if (busy) return; busy = true;
    const v = parseRaw(idrInput.value);
    usdInput.value = v > 0 ? (v / usdToIdr).toFixed(2) : '';
    busy = false;
  });

  usdInput.addEventListener('input', () => {
    if (busy) return; busy = true;
    const v = parseFloat(usdInput.value);
    idrInput.value = v > 0 ? Math.round(v * usdToIdr) : '';
    busy = false;
  });
}

function parseRaw(s) {
  // handle IDR input with dots as thousand separator (Indonesian style)
  return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;
}

function syncAllUsd() {
  ['ups', 'fedex', 'cmp'].forEach(p => {
    const idrVal = parseRaw(el(`${p}-idr`).value);
    if (idrVal > 0) el(`${p}-usd`).value = (idrVal / usdToIdr).toFixed(2);
  });
}

setupSync('ups-idr', 'ups-usd');
setupSync('fedex-idr', 'fedex-usd');
setupSync('cmp-idr', 'cmp-usd');

// ─────────────────────────────────────────────
//  UPS CALC
// ─────────────────────────────────────────────
el('calc-ups-btn').addEventListener('click', () => {
  const nilaiIDR = getNilaiIDR('ups');
  if (nilaiIDR === null) return;
  const { fee, note } = calcUPS(nilaiIDR);
  renderResult({ carrier: 'ups', nilaiIDR, beratKg: 0, feeIDR: fee, note });
});

// ─────────────────────────────────────────────
//  FEDEX CALC
// ─────────────────────────────────────────────
el('calc-fedex-btn').addEventListener('click', () => {
  const nilaiIDR = getNilaiIDR('fedex');
  if (nilaiIDR === null) return;
  const beratKg  = parseFloat(el('fedex-weight').value) || 0;
  const { fee, freeCoverage, note } = calcFedEx(nilaiIDR, beratKg);
  renderResult({ carrier: 'fedex', nilaiIDR, beratKg, feeIDR: fee, freeCoverageIDR: freeCoverage, note });
});

// ─────────────────────────────────────────────
//  COMPARE CALC
// ─────────────────────────────────────────────
el('calc-cmp-btn').addEventListener('click', () => {
  const nilaiIDR = getNilaiIDR('cmp');
  if (nilaiIDR === null) return;
  const beratKg = parseFloat(el('cmp-weight').value) || 0;

  const ups   = calcUPS(nilaiIDR);
  const fedex = calcFedEx(nilaiIDR, beratKg);

  el('cmp-ups-fee').textContent     = ups.fee === 0 ? 'Gratis' : fmtIdr(ups.fee);
  el('cmp-ups-fee-usd').textContent = ups.fee === 0 ? '—' : fmtUsd(ups.fee);
  el('cmp-ups-note').textContent    = ups.note;

  el('cmp-fedex-fee').textContent     = fedex.fee === 0 ? 'Gratis' : fmtIdr(fedex.fee);
  el('cmp-fedex-fee-usd').textContent = fedex.fee === 0 ? '—' : fmtUsd(fedex.fee);
  el('cmp-fedex-note').textContent    = fedex.note;

  const liabEl = el('cmp-fedex-liab');
  if (fedex.freeCoverage && fedex.freeCoverage > CFG.FEDEX.batasMinimum) {
    liabEl.style.display = 'block';
    liabEl.textContent = `Free coverage: ${fmtIdr(fedex.freeCoverage)}`;
  } else {
    liabEl.style.display = 'none';
  }

  // Winner
  const upsCol   = el('cmp-ups-col');
  const fedexCol = el('cmp-fedex-col');
  [upsCol, fedexCol].forEach(c => {
    c.classList.remove('winner');
    c.querySelectorAll('.winner-badge').forEach(b => b.remove());
  });

  if (ups.fee < fedex.fee) {
    upsCol.classList.add('winner');
    upsCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else if (fedex.fee < ups.fee) {
    fedexCol.classList.add('winner');
    fedexCol.insertAdjacentHTML('beforeend', '<span class="winner-badge">✓ Lebih Murah</span>');
  } else {
    const sameStyle = 'color:#a1a1c1;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1)';
    upsCol.insertAdjacentHTML('beforeend', `<span class="winner-badge" style="${sameStyle}">= Sama</span>`);
    fedexCol.insertAdjacentHTML('beforeend', `<span class="winner-badge" style="${sameStyle}">= Sama</span>`);
  }

  el('compare-result').style.display = 'flex';
  buildRangeTable(nilaiIDR, beratKg);
  showEl('range-table-wrap');
});

// ─────────────────────────────────────────────
//  HELPER: get IDR value from either input
// ─────────────────────────────────────────────
function getNilaiIDR(prefix) {
  let idrVal = parseRaw(el(`${prefix}-idr`).value);
  if (!idrVal || idrVal <= 0) {
    const usd = parseFloat(el(`${prefix}-usd`).value);
    if (usd > 0) idrVal = usd * usdToIdr;
  }
  if (!idrVal || idrVal <= 0) {
    alert('Masukkan nilai barang (IDR atau USD).');
    return null;
  }
  return Math.round(idrVal);
}

// ─────────────────────────────────────────────
//  RANGE TABLE
// ─────────────────────────────────────────────
// Reference values in IDR millions
const RANGE_IDR = [
  500_000, 1_000_000, 1_375_000, 1_480_000, 2_000_000,
  3_000_000, 5_000_000, 10_000_000, 20_000_000, 50_000_000,
];

function buildRangeTable(focusIDR, beratKg) {
  const values = [...new Set([...RANGE_IDR, Math.round(focusIDR)])].sort((a, b) => a - b);
  const tbody  = document.getElementById('comp-table-body');
  tbody.innerHTML = '';

  const freeCovFedex = calcFedEx(0, beratKg).freeCoverage || CFG.FEDEX.batasMinimum;
  const thFedex = document.querySelector('#comp-table thead tr th:nth-child(3)');
  if (thFedex) {
    thFedex.textContent = beratKg > 0
      ? `FedEx (free: ${fmtIdr(Math.round(freeCovFedex))})`
      : 'FedEx Fee';
  }

  values.forEach(v => {
    const ups   = calcUPS(v);
    const fedex = calcFedEx(v, beratKg);
    const diff  = Math.abs(ups.fee - fedex.fee);

    let winner = '—';
    if (ups.fee < fedex.fee)       winner = '<span class="td-winner-ups">UPS</span>';
    else if (fedex.fee < ups.fee)  winner = '<span class="td-winner-fedex">FedEx</span>';
    else                            winner = '<span class="td-same">Sama</span>';

    const isFocus  = v === Math.round(focusIDR);
    const rowStyle = isFocus ? ' style="background:rgba(99,102,241,0.1);"' : '';

    tbody.insertAdjacentHTML('beforeend', `
      <tr${rowStyle}>
        <td>${isFocus ? '<strong>' : ''}${fmtIdr(v)}${isFocus ? '</strong>' : ''}</td>
        <td class="td-ups">${ups.fee === 0 ? 'Gratis' : fmtIdr(ups.fee)}</td>
        <td class="td-fedex">${fedex.fee === 0 ? 'Gratis' : fmtIdr(fedex.fee)}</td>
        <td>${diff > 0 ? fmtIdr(diff) : '—'}</td>
        <td>${winner}</td>
      </tr>
    `);
  });
}

// ─────────────────────────────────────────────
//  ENTER KEY SUPPORT
// ─────────────────────────────────────────────
[['ups-idr', 'calc-ups-btn'], ['ups-usd', 'calc-ups-btn'],
 ['fedex-idr', 'calc-fedex-btn'], ['fedex-usd', 'calc-fedex-btn'], ['fedex-weight', 'calc-fedex-btn'],
 ['cmp-idr', 'calc-cmp-btn'], ['cmp-usd', 'calc-cmp-btn'], ['cmp-weight', 'calc-cmp-btn'],
].forEach(([inputId, btnId]) => {
  el(inputId).addEventListener('keydown', e => {
    if (e.key === 'Enter') el(btnId).click();
  });
});
