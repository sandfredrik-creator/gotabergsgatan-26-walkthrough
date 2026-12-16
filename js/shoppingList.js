import { getRoomAt } from './floorplan.js';
import { estimateItemPrice, formatPriceSek, getCatalogItem } from './mioCatalog.js';

export class ShoppingListPanel {
  constructor(options) {
    this.panelEl = options.panelEl;
    this.bodyEl = options.bodyEl;
    this.summaryEl = options.summaryEl;
    this.metaEl = options.metaEl;
    this.furnitureManager = options.furnitureManager;
    this.onStateChange = options.onStateChange || null;
    this.onSelectItem = options.onSelectItem || null;

    this.isOpen = false;
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    this.isOpen = true;
    this.panelEl.classList.remove('hidden');
    this.render();
    if (this.onStateChange) this.onStateChange(true);
  }

  close() {
    this.isOpen = false;
    this.panelEl.classList.add('hidden');
    if (this.onStateChange) this.onStateChange(false);
  }

  buildRows() {
    const items = this.furnitureManager?.items || [];
    const grouped = new Map();

    for (const item of items) {
      const spec = getCatalogItem(item.catalogId);
      if (!spec) continue;
      const w = item.customW || spec.w;
      const d = item.customD || spec.d;
      const wCm = Math.round(w * 100);
      const dCm = Math.round(d * 100);
      const fin = spec.finishes[item.finishIndex] || spec.finishes[0];
      const est = estimateItemPrice(spec, item);
      const room = getRoomAt(item.x, item.z)?.name || 'Apartment';

      const key = `${spec.id}|${item.finishIndex}|${wCm}x${dCm}`;
      let row = grouped.get(key);
      if (!row) {
        row = {
          spec,
          brand: spec.brand || 'Mio',
          finishName: fin?.name || '',
          finishHex: fin?.hex || '#cbd5e1',
          wCm,
          dCm,
          qty: 0,
          unitPrice: est.price,
          basePrice: est.basePrice,
          isEstimated: est.isEstimated,
          estNote: est.note,
          rooms: new Set(),
          sampleUid: item.uid,
        };
        grouped.set(key, row);
      }
      row.qty += 1;
      row.rooms.add(room);
    }

    const rows = [...grouped.values()].map((r) => ({
      ...r,
      subtotal: r.unitPrice * r.qty,
      roomsLabel: [...r.rooms].join(', '),
    }));

    // Sort by Mio/IKEA or higher-ticket living items first, custom carpets easy to spot
    rows.sort((a, b) => b.subtotal - a.subtotal);
    return rows;
  }

  getTotals(rows = null) {
    const list = rows || this.buildRows();
    let standardTotal = 0;
    let customCarpetTotal = 0;
    let totalCount = 0;
    let customCarpetCount = 0;

    for (const r of list) {
      totalCount += r.qty;
      if (r.isEstimated) {
        customCarpetTotal += r.subtotal;
        customCarpetCount += r.qty;
      } else {
        standardTotal += r.subtotal;
      }
    }

    return {
      rows: list,
      totalCount,
      customCarpetCount,
      standardTotal,
      customCarpetTotal,
      grandTotal: standardTotal + customCarpetTotal,
      hasEstimates: customCarpetCount > 0,
    };
  }

  render() {
    const {
      rows,
      totalCount,
      customCarpetCount,
      standardTotal,
      customCarpetTotal,
      grandTotal,
      hasEstimates,
    } = this.getTotals();

    this.metaEl.textContent = `${totalCount} placed item${totalCount === 1 ? '' : 's'}${
      customCarpetCount > 0 ? ` · ${customCarpetCount} custom carpet${customCarpetCount === 1 ? '' : 's'}` : ''
    }`;

    if (rows.length === 0) {
      this.bodyEl.innerHTML = `
        <div class="shop-empty">
          No furniture placed yet. Open <strong>Furnish (2D)</strong> to drag Mio &amp; IKEA furniture into the apartment.
        </div>
      `;
      this.summaryEl.innerHTML = `
        <div class="shop-total-row grand">
          <span>Grand Total</span>
          <strong>0 kr</strong>
        </div>
      `;
      return;
    }

    this.bodyEl.innerHTML = '';
    for (const row of rows) {
      const el = document.createElement('div');
      el.className = `shop-item${row.isEstimated ? ' is-estimated' : ''}`;

      const dimsText =
        row.spec.shape === 'round' ? `Ø${row.wCm} cm` : `${row.wCm} × ${row.dCm} cm`;
      const unitStr = `${row.isEstimated ? '~' : ''}${formatPriceSek(row.unitPrice)}`;
      const subStr = `${row.isEstimated ? '~' : ''}${formatPriceSek(row.subtotal)}`;

      el.innerHTML = `
        <div class="shop-swatch" style="background:${row.finishHex}"></div>
        <div class="shop-info">
          <div class="shop-name-row">
            <span class="shop-brand ${row.brand === 'IKEA' ? 'ikea' : 'mio'}">${row.brand}</span>
            <strong class="shop-name">${row.spec.name}</strong>
            ${row.qty > 1 ? `<span class="shop-qty">&times;${row.qty}</span>` : ''}
          </div>
          <div class="shop-sub">
            ${row.finishName ? `${row.finishName} &middot; ` : ''}${dimsText} &middot; ${row.roomsLabel}
          </div>
          ${
            row.isEstimated
              ? `<div class="shop-est-note"><span class="est-badge">Est. Special Carpet</span> ${row.estNote} (std ${formatPriceSek(row.basePrice)})</div>`
              : ''
          }
        </div>
        <div class="shop-price-col">
          <strong class="shop-subtotal">${subStr}</strong>
          ${row.qty > 1 ? `<span class="shop-unit">${unitStr} ea</span>` : ''}
        </div>
      `;

      if (this.onSelectItem) {
        el.title = 'Click to highlight in 2D planner';
        el.addEventListener('click', () => this.onSelectItem(row.sampleUid));
      }

      this.bodyEl.appendChild(el);
    }

    this.summaryEl.innerHTML = `
      <div class="shop-total-row">
        <span>Standard catalog items</span>
        <span>${formatPriceSek(standardTotal)}</span>
      </div>
      ${
        hasEstimates
          ? `<div class="shop-total-row est">
               <span>Special / custom carpets (estimated)</span>
               <span>~${formatPriceSek(customCarpetTotal)}</span>
             </div>`
          : ''
      }
      <div class="shop-total-row grand">
        <span>Estimated Grand Total</span>
        <strong>${hasEstimates ? '~' : ''}${formatPriceSek(grandTotal)}</strong>
      </div>
      ${
        hasEstimates
          ? `<div class="shop-footnote">* Special custom-sized carpets are estimated proportionally by m&sup2; area (+10% custom tailoring) from the base rug price.</div>`
          : ''
      }
    `;
  }

  exportPlainText() {
    const { rows, standardTotal, customCarpetTotal, grandTotal, hasEstimates } = this.getTotals();
    const lines = ['APARTMENT SHOPPING LIST', '======================='];
    for (const r of rows) {
      const dims = r.spec.shape === 'round' ? `Ø${r.wCm} cm` : `${r.wCm}x${r.dCm} cm`;
      const prefix = r.isEstimated ? '~' : '';
      lines.push(
        `- ${r.qty}x ${r.spec.name} (${r.brand}, ${r.finishName}, ${dims}) [${r.roomsLabel}]: ${prefix}${formatPriceSek(r.subtotal)}${
          r.isEstimated ? ' [Estimated custom carpet]' : ''
        }`
      );
    }
    lines.push('-----------------------');
    lines.push(`Standard items: ${formatPriceSek(standardTotal)}`);
    if (hasEstimates) {
      lines.push(`Custom carpets (est.): ~${formatPriceSek(customCarpetTotal)}`);
    }
    lines.push(`TOTAL: ${hasEstimates ? '~' : ''}${formatPriceSek(grandTotal)}`);
    return lines.join('\n');
  }
}
