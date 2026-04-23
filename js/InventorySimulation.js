// ================================================================
//  Inventory Systems — Newspaper Sales Simulation
//  Models daily profit, lost profit, and salvage under varied events
// ================================================================

/**
 * Seeded LCG random generator (same as BankSimulation for consistency).
 */
class SeededRandom {
  constructor(seed = 99) {
    this.seed = seed >>> 0;
  }
  next() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }
  nextInt(max) { return Math.floor(this.next() * max); }
  nextIntRange(min, max) { return min + this.nextInt(max - min + 1); }
}

// ----------------------------------------------------------------
// DailyRecord — represents one day's simulation result
// ----------------------------------------------------------------
export class DailyRecord {
  constructor({ day, event, demand, quantity, fullSalePrice, purchasePrice, salvagePrice }) {
    this.day = day;
    this.event = event;
    this.demand = demand;
    this.quantity = quantity;

    // Sales logic: can't sell more than you have, or more than demand
    this.fullSales = Math.min(demand, quantity);
    this.unsold = quantity - this.fullSales;
    this.salvageSales = this.unsold;
    this.lostSales = Math.max(0, demand - quantity); // demand exceeds stock

    // Financial calculations
    this.revenue = this.fullSales * fullSalePrice + this.salvageSales * salvagePrice;
    this.cost = quantity * purchasePrice;
    this.netProfit = this.revenue - this.cost;
    this.lostProfit = this.lostSales * (fullSalePrice - purchasePrice);
  }
}

// ----------------------------------------------------------------
// InventorySim Class
// ----------------------------------------------------------------
export class InventorySim {
  /**
   * Static default days from the task specification.
   */
  static SAMPLE_DAYS = [
    { day: 1, event: 'political', demand: 40 },
    { day: 2, event: 'economic',  demand: 50 },
    { day: 3, event: 'sport',     demand: 80 },
    { day: 4, event: 'sport',     demand: 60 },
    { day: 5, event: 'economic',  demand: 65 },
    { day: 6, event: 'normal',    demand: 40 },
    { day: 7, event: 'political', demand: 75 },
  ];

  /**
   * Event types with demand ranges and selection probabilities.
   * Probabilities must sum to 1.
   */
  static EVENTS = [
    { type: 'political', prob: 0.25, minDemand: 35, maxDemand: 50 },
    { type: 'economic',  prob: 0.25, minDemand: 45, maxDemand: 65 },
    { type: 'sport',     prob: 0.30, minDemand: 60, maxDemand: 80 },
    { type: 'normal',    prob: 0.20, minDemand: 30, maxDemand: 50 },
  ];

  constructor(seed = 77) {
    this._rng = new SeededRandom(seed);
  }

  /** Pick a random event type based on probability weights. */
  _pickEvent() {
    const r = this._rng.next();
    let cumulative = 0;
    for (const ev of InventorySim.EVENTS) {
      cumulative += ev.prob;
      if (r < cumulative) return ev;
    }
    return InventorySim.EVENTS[InventorySim.EVENTS.length - 1];
  }

  /**
   * Simulate n days of newspaper sales.
   * @param {number} numDays
   * @param {object} params - { quantity, purchasePrice, fullSalePrice, salvagePrice }
   * @param {boolean} useSampleData - if true and numDays <= 7, use task's example data
   * @returns {{ records: DailyRecord[], stats: object, summary: object[] }}
   */
  simulate(numDays, params, useSampleData = false) {
    const { quantity, purchasePrice, fullSalePrice, salvagePrice } = params;
    const records = [];

    for (let d = 1; d <= numDays; d++) {
      let event, demand;

      if (useSampleData && d <= InventorySim.SAMPLE_DAYS.length) {
        // Use fixed task data
        event = InventorySim.SAMPLE_DAYS[d - 1].event;
        demand = InventorySim.SAMPLE_DAYS[d - 1].demand;
      } else {
        // Generate randomly
        const ev = this._pickEvent();
        event = ev.type;
        demand = this._rng.nextIntRange(ev.minDemand, ev.maxDemand);
      }

      records.push(new DailyRecord({ day: d, event, demand, quantity, fullSalePrice, purchasePrice, salvagePrice }));
    }

    const stats = this._computeStats(records);
    const summary = this._buildEventSummary(records);
    const optimal = this._suggestOptimalQty(params);

    return { records, stats, summary, optimal };
  }

  /** Compute aggregate statistics across all records. */
  _computeStats(records) {
    const n = records.length;
    const sum = (fn) => records.reduce((acc, r) => acc + fn(r), 0);

    return {
      totalDays: n,
      avgNetProfit:   sum(r => r.netProfit)   / n,
      avgLostProfit:  sum(r => r.lostProfit)  / n,
      avgSalvage:     sum(r => r.salvageSales) / n,
      avgDemand:      sum(r => r.demand)      / n,
      avgFullSales:   sum(r => r.fullSales)   / n,
      totalNetProfit: sum(r => r.netProfit),
      totalLostProfit: sum(r => r.lostProfit),
      maxProfit:      Math.max(...records.map(r => r.netProfit)),
      minProfit:      Math.min(...records.map(r => r.netProfit)),
    };
  }

  /** Summarize results by event type. */
  _buildEventSummary(records) {
    const grouped = {};
    for (const r of records) {
      if (!grouped[r.event]) grouped[r.event] = [];
      grouped[r.event].push(r);
    }
    return Object.entries(grouped).map(([event, recs]) => {
      const n = recs.length;
      return {
        event,
        count: n,
        avgDemand:    recs.reduce((s, r) => s + r.demand, 0) / n,
        avgNetProfit: recs.reduce((s, r) => s + r.netProfit, 0) / n,
        avgLostProfit: recs.reduce((s, r) => s + r.lostProfit, 0) / n,
        avgSalvage:   recs.reduce((s, r) => s + r.salvageSales, 0) / n,
      };
    });
  }

  /**
   * Estimate optimal order quantity by testing quantities in range.
   * Returns the quantity that maximises expected daily net profit.
   */
  _suggestOptimalQty(params) {
    const { purchasePrice, fullSalePrice, salvagePrice } = params;
    const candidates = [];

    for (let qty = 30; qty <= 100; qty += 5) {
      let totalProfit = 0;
      let simCount = 0;

      for (const ev of InventorySim.EVENTS) {
        const steps = 5;
        for (let d = 0; d <= steps; d++) {
          const demand = Math.round(ev.minDemand + (d / steps) * (ev.maxDemand - ev.minDemand));
          const rec = new DailyRecord({ day: 0, event: ev.type, demand, quantity: qty, fullSalePrice, purchasePrice, salvagePrice });
          totalProfit += rec.netProfit * ev.prob;
          simCount++;
        }
      }

      candidates.push({ qty, expectedProfit: totalProfit / (InventorySim.EVENTS.length * 6) * InventorySim.EVENTS.length });
    }

    return candidates.reduce((best, c) => c.expectedProfit > best.expectedProfit ? c : best, candidates[0]);
  }

  /** Generate insights and optimization recommendations. */
  static generateInsights(stats, records, optimal, params) {
    const insights = [];
    const { quantity } = params;

    if (optimal && optimal.qty !== quantity) {
      const diff = optimal.qty - quantity;
      insights.push({
        type: diff > 0 ? 'info' : 'warning',
        icon: diff > 0 ? '📈' : '📉',
        text: `The optimal order quantity is estimated at <strong>${optimal.qty} units</strong>
               (current: ${quantity}). ${diff > 0
                 ? `Increasing by ${diff} units could improve expected profit.`
                 : `Decreasing by ${Math.abs(diff)} units could reduce salvage losses.`}`,
      });
    } else {
      insights.push({
        type: 'positive',
        icon: '✅',
        text: `Your current order quantity of <strong>${quantity} units</strong> appears optimal for this demand profile.`,
      });
    }

    const lostRatio = stats.avgLostProfit / (stats.avgNetProfit + stats.avgLostProfit + 0.001);
    if (lostRatio > 0.2) {
      insights.push({
        type: 'warning',
        icon: '⚠️',
        text: `Average lost profit (<strong>$${stats.avgLostProfit.toFixed(0)}/day</strong>) is high relative to net profit.
               This indicates frequent stockouts — consider increasing the order quantity.`,
      });
    }

    const salvageRatio = stats.avgSalvage / quantity;
    if (salvageRatio > 0.25) {
      insights.push({
        type: 'warning',
        icon: '🗑️',
        text: `On average <strong>${(salvageRatio * 100).toFixed(1)}%</strong> of stock is sold at salvage price.
               Overstocking on low-demand days is reducing profitability.`,
      });
    }

    insights.push({
      type: 'info',
      icon: '📊',
      text: `Average daily net profit: <strong>$${stats.avgNetProfit.toFixed(0)}</strong>.
             Best day: <strong>$${stats.maxProfit.toFixed(0)}</strong>.
             Worst day: <strong>$${stats.minProfit.toFixed(0)}</strong>.`,
    });

    // Event type analysis
    const sportDays = records.filter(r => r.event === 'sport');
    if (sportDays.length) {
      const sportAvg = sportDays.reduce((s, r) => s + r.netProfit, 0) / sportDays.length;
      insights.push({
        type: 'positive',
        icon: '🏆',
        text: `Sport event days generate the highest average profit
               (<strong>$${sportAvg.toFixed(0)}/day</strong>) — high demand drives full-price sales.`,
      });
    }

    return insights;
  }
}
