// ================================================================
//  Bank Queue Simulation — OOP Implementation
//  Single-Server Model (M/G/1-like with fixed probability tables)
// ================================================================

/**
 * Seeded Pseudo-Random Number Generator (LCG).
 * Produces deterministic sequences for reproducible simulations.
 */
class SeededRandom {
  constructor(seed = 42) {
    this.seed = seed >>> 0;
  }

  next() {
    // LCG parameters (Numerical Recipes)
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  // Integer in [0, max)
  nextInt(max) {
    return Math.floor(this.next() * max);
  }
}

// ----------------------------------------------------------------
// Customer Class
// ----------------------------------------------------------------
export class Customer {
  constructor(id, arrivalTime, randArrival, interArrival, randService, serviceDuration) {
    this.id = id;
    this.arrivalTime = arrivalTime;       // clock minute of arrival
    this.randArrival = randArrival;       // random number used for inter-arrival
    this.interArrival = interArrival;     // inter-arrival minutes
    this.randService = randService;       // random number used for service
    this.serviceDuration = serviceDuration;
    this.startTime = 0;                   // service start (clock)
    this.endTime = 0;                     // service end (clock)
    this.waitTime = 0;                    // time waiting in queue
    this.serverIdleTime = 0;             // time server was idle before this customer
  }

  /** Format a clock minute to "HH:MM AM/PM" string (base 8:00 AM). */
  static formatTime(minutes) {
    const totalMins = 8 * 60 + minutes;
    const h24 = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const period = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  }
}

// ----------------------------------------------------------------
// BankSim Class
// ----------------------------------------------------------------
export class BankSim {
  /**
   * Arrival probability table.
   * Each entry: { time (min), prob, cumulative, from, to }
   * Random digit range is [from, to] inclusive (0-based out of 1000).
   */
  static ARRIVAL_TABLE = [
    { time: 1, prob: 0.125, cum: 0.125, from: 0,   to: 124  },
    { time: 2, prob: 0.125, cum: 0.250, from: 125,  to: 249  },
    { time: 3, prob: 0.125, cum: 0.375, from: 250,  to: 374  },
    { time: 4, prob: 0.125, cum: 0.500, from: 375,  to: 499  },
    { time: 5, prob: 0.125, cum: 0.625, from: 500,  to: 624  },
    { time: 6, prob: 0.125, cum: 0.750, from: 625,  to: 749  },
    { time: 7, prob: 0.125, cum: 0.875, from: 750,  to: 874  },
    { time: 8, prob: 0.125, cum: 1.000, from: 875,  to: 999  },
  ];

  /**
   * Service probability table.
   * Random digit range is [from, to] inclusive (0-based out of 100).
   */
  static SERVICE_TABLE = [
    { time: 1, prob: 0.10, cum: 0.10, from: 0,  to: 9  },
    { time: 2, prob: 0.20, cum: 0.30, from: 10, to: 29 },
    { time: 3, prob: 0.30, cum: 0.60, from: 30, to: 59 },
    { time: 4, prob: 0.25, cum: 0.85, from: 60, to: 84 },
    { time: 5, prob: 0.10, cum: 0.95, from: 85, to: 94 },
    { time: 6, prob: 0.05, cum: 1.00, from: 95, to: 99 },
  ];

  /** Raw dataset from task specification */
  static RAW_DATA = [
    { id: 1,  arrivalTime: '8:00', name: 'a', service: 'NewAccount', duration: 10, server: 'Sr01' },
    { id: 2,  arrivalTime: '8:01', name: 'b', service: 'Inquiry',    duration:  3, server: 'Sr02' },
    { id: 3,  arrivalTime: '8:02', name: 'c', service: 'Deposite',   duration:  6, server: 'Sr02' },
    { id: 4,  arrivalTime: '8:02', name: 'd', service: 'Withdrow',   duration: 11, server: 'Sr01' },
    { id: 5,  arrivalTime: '8:06', name: 'e', service: 'Transfer',   duration: 12, server: 'Sr02' },
    { id: 6,  arrivalTime: '8:06', name: 'f', service: 'Deposite',   duration:  8, server: 'Sr02' },
    { id: 7,  arrivalTime: '8:06', name: 'g', service: 'Withdrow',   duration:  9, server: 'Sr02' },
    { id: 8,  arrivalTime: '8:10', name: 'i', service: 'NewAccount', duration: 13, server: 'Sr01' },
    { id: 9,  arrivalTime: '8:12', name: 'j', service: 'Deposite',   duration:  7, server: 'Sr01' },
    { id: 10, arrivalTime: '8:17', name: 'k', service: 'Deposite',   duration:  5, server: 'Sr01' },
  ];

  static EXPECTED_ARRIVAL = 4.5;
  static EXPECTED_SERVICE = 3.2;

  constructor(seed = 42) {
    this._rng = new SeededRandom(seed);
  }

  /** Map a random int [0,999] to an inter-arrival time. */
  _getInterArrival(rand) {
    for (const row of BankSim.ARRIVAL_TABLE) {
      if (rand >= row.from && rand <= row.to) return row.time;
    }
    return BankSim.ARRIVAL_TABLE[BankSim.ARRIVAL_TABLE.length - 1].time;
  }

  /** Map a random int [0,99] to a service duration. */
  _getServiceDuration(rand) {
    for (const row of BankSim.SERVICE_TABLE) {
      if (rand >= row.from && rand <= row.to) return row.time;
    }
    return BankSim.SERVICE_TABLE[BankSim.SERVICE_TABLE.length - 1].time;
  }

  /**
   * Run the single-server bank queue simulation.
   * @param {number} numCustomers
   * @param {number} startTime - clock offset in minutes from 8 AM
   * @returns {{ customers: Customer[], stats: object }}
   */
  simulate(numCustomers, startTime = 0) {
    const customers = [];
    let clockTime = startTime;    // current arrival clock
    let serverFreeAt = startTime; // when server becomes available
    let totalWait = 0;
    let totalIdle = 0;
    let totalBusy = 0;

    for (let i = 1; i <= numCustomers; i++) {
      // For customer 1, inter-arrival is 0 (arrives at startTime)
      const randArrival = this._rng.nextInt(1000);
      const interArrival = i === 1 ? 0 : this._getInterArrival(randArrival);
      clockTime = i === 1 ? startTime : clockTime + interArrival;

      const randService = this._rng.nextInt(100);
      const serviceDuration = this._getServiceDuration(randService);

      const c = new Customer(i, clockTime, randArrival, interArrival, randService, serviceDuration);

      if (clockTime >= serverFreeAt) {
        // Server is idle — customer starts immediately
        c.serverIdleTime = clockTime - serverFreeAt;
        c.startTime = clockTime;
        totalIdle += c.serverIdleTime;
      } else {
        // Server is busy — customer must wait
        c.serverIdleTime = 0;
        c.startTime = serverFreeAt;
      }

      c.waitTime = c.startTime - clockTime;
      c.endTime = c.startTime + serviceDuration;

      serverFreeAt = c.endTime;
      totalWait += c.waitTime;
      totalBusy += serviceDuration;

      customers.push(c);
    }

    const totalTime = serverFreeAt - startTime;
    const stats = {
      totalCustomers: numCustomers,
      avgWaitTime: totalWait / numCustomers,
      totalWait,
      totalIdle,
      serverUtilization: totalTime > 0 ? (totalBusy / totalTime) * 100 : 0,
      serverIdleTime: totalIdle,
      endTime: serverFreeAt,
      startTime,
    };

    return { customers, stats };
  }

  /**
   * Build step-function data for the Chronological Ordering of Events chart.
   * Returns arrays of { x: clockMinute, y: numInSystem } segments.
   */
  static buildChronoData(customers) {
    if (!customers.length) return { labels: [], data: [] };

    // Collect all events: arrival (+1) and departure (-1)
    const events = [];
    for (const c of customers) {
      events.push({ time: c.arrivalTime, delta: 1, label: `C${c.id} arrives` });
      events.push({ time: c.endTime, delta: -1, label: `C${c.id} departs` });
    }
    events.sort((a, b) => a.time - b.time);

    const points = [];
    let inSystem = 0;
    let prevTime = customers[0].arrivalTime;

    // Start at zero
    points.push({ x: prevTime, y: 0 });

    for (const ev of events) {
      if (ev.time !== prevTime) {
        // Carry last y to this time (step effect)
        points.push({ x: ev.time, y: inSystem });
      }
      inSystem += ev.delta;
      points.push({ x: ev.time, y: inSystem });
      prevTime = ev.time;
    }

    // End point
    points.push({ x: prevTime + 2, y: 0 });

    return points;
  }

  /**
   * Generate performance recommendations based on simulation stats.
   */
  static generateInsights(stats) {
    const insights = [];

    if (stats.avgWaitTime > 3) {
      insights.push({
        type: 'warning',
        icon: '⚠️',
        text: `Average waiting time is <strong>${stats.avgWaitTime.toFixed(2)} minutes</strong>.
               Consider adding a second server to reduce queue buildup.`,
      });
    } else {
      insights.push({
        type: 'positive',
        icon: '✅',
        text: `Average waiting time is <strong>${stats.avgWaitTime.toFixed(2)} minutes</strong> —
               within acceptable range for a single-server model.`,
      });
    }

    if (stats.serverUtilization > 85) {
      insights.push({
        type: 'warning',
        icon: '🔥',
        text: `Server utilization is <strong>${stats.serverUtilization.toFixed(1)}%</strong> —
               critically high. A second server is strongly recommended to prevent excessive queuing.`,
      });
    } else if (stats.serverUtilization > 70) {
      insights.push({
        type: 'info',
        icon: 'ℹ️',
        text: `Server utilization is <strong>${stats.serverUtilization.toFixed(1)}%</strong> —
               moderately high. Monitor for peak periods.`,
      });
    } else {
      insights.push({
        type: 'positive',
        icon: '✅',
        text: `Server utilization is <strong>${stats.serverUtilization.toFixed(1)}%</strong> —
               healthy balance between capacity and demand.`,
      });
    }

    if (stats.totalIdle > 0) {
      const idlePct = (stats.totalIdle / (stats.endTime - stats.startTime) * 100).toFixed(1);
      insights.push({
        type: 'info',
        icon: '⏱️',
        text: `Total server idle time is <strong>${stats.totalIdle} minutes (${idlePct}%)</strong>.
               Consider scheduling appointments during idle periods or cross-training staff.`,
      });
    }

    insights.push({
      type: 'info',
      icon: '📊',
      text: `Expected arrival interval: <strong>${BankSim.EXPECTED_ARRIVAL} min</strong>.
             Expected service time: <strong>${BankSim.EXPECTED_SERVICE} min</strong>.
             Since E[service] &lt; E[arrival], the queue is theoretically stable (ρ = ${(BankSim.EXPECTED_SERVICE / BankSim.EXPECTED_ARRIVAL).toFixed(2)}).`,
    });

    return insights;
  }
}
