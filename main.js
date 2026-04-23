//alert("bbbbbb");

//import './style.css';
import { Customer, BankSim } from './js/BankSimulation.js';
import { DailyRecord, InventorySim } from './js/InventorySimulation.js';

// ================================================================
//  Chart.js Global Defaults
// ================================================================
Chart.defaults.color = '#8b92a8';
Chart.defaults.borderColor = 'rgba(255,255,255,0.07)';
Chart.defaults.font.family = "'Inter', system-ui, sans-serif";

// ================================================================
//  Sidebar Navigation
// ================================================================
const sections = { bank: 'Bank Queue Simulation', inventory: 'Newspaper Sales Simulation' };
const badges = { bank: 'Single-Server Model', inventory: 'Inventory Systems' };

document.querySelectorAll('.sidebar-nav .nav-link').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const sec = link.dataset.section;
    document.querySelectorAll('.sidebar-nav .nav-link').forEach(l => l.classList.remove('active'));
    link.classList.add('active');
    document.querySelectorAll('.sim-section').forEach(s => s.style.display = 'none');
    document.getElementById(`section-${sec}`).style.display = 'block';
    document.getElementById('topbarTitle').textContent = sections[sec];
    document.getElementById('topbarBadge').textContent = badges[sec];
  });
});

document.getElementById('sidebarToggle').addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  const main = document.querySelector('.main-content');
  sidebar.classList.toggle('open');
  main.classList.toggle('expanded');
});

// ================================================================
//  Shared Chart helpers
// ================================================================
const chartInstances = {};

function destroyChart(id) {
  if (chartInstances[id]) {
    chartInstances[id].destroy();
    delete chartInstances[id];
  }
}

function createChart(id, config) {
  destroyChart(id);
  const canvas = document.getElementById(id);
  chartInstances[id] = new Chart(canvas, config);
  return chartInstances[id];
}

// ================================================================
//  Bank Simulation
// ================================================================

/** Populate static tables that don't depend on simulation run. */
function initBankStaticTables() {
  // Raw customer data
  const rawTbody = document.querySelector('#bank-raw-table tbody');
  rawTbody.innerHTML = BankSim.RAW_DATA.map(r => `
    <tr>
      <td class="mono">${r.id}</td>
      <td class="mono">${r.arrivalTime}</td>
      <td>${r.name}</td>
      <td><span class="event-badge ${r.service.toLowerCase().replace('account','acct')}">${r.service}</span></td>
      <td class="mono">${r.duration}</td>
      <td><span class="badge" style="background:rgba(59,130,246,0.15);color:#60a5fa;font-size:11px">${r.server}</span></td>
    </tr>
  `).join('');

  // Arrival probability
  const arrTbody = document.querySelector('#arrival-prob-table tbody');
  arrTbody.innerHTML = BankSim.ARRIVAL_TABLE.map(r => `
    <tr>
      <td class="mono">${r.time} min</td>
      <td class="mono">${r.prob.toFixed(3)}</td>
      <td class="mono">${r.cum.toFixed(3)}</td>
      <td class="mono">${r.from}</td>
      <td class="mono">${r.to}</td>
    </tr>
  `).join('');

  // Service probability
  const svcTbody = document.querySelector('#service-prob-table tbody');
  svcTbody.innerHTML = BankSim.SERVICE_TABLE.map(r => `
    <tr>
      <td class="mono">${r.time} min</td>
      <td class="mono">${r.prob.toFixed(2)}</td>
      <td class="mono">${r.cum.toFixed(2)}</td>
      <td class="mono">${r.from}</td>
      <td class="mono">${r.to}</td>
    </tr>
  `).join('');
}

function runBankSimulation() {
  const btn = document.getElementById('btn-run-bank');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-pulse">Running...</span>';

  setTimeout(() => {
    const numCustomers = parseInt(document.getElementById('bank-num-customers').value) || 10;
    const startTime = parseInt(document.getElementById('bank-start-time').value) || 0;
    const seed = parseInt(document.getElementById('bank-seed').value) || 42;

    const sim = new BankSim(seed);
    const { customers, stats } = sim.simulate(numCustomers, startTime);

    populateBankSimTable(customers);
    updateBankStats(stats);
    renderChronoChart(customers);
    renderBankInsights(stats);

    document.getElementById('bank-sim-status').className = 'ms-auto badge badge-success';
    document.getElementById('bank-sim-status').textContent = `${numCustomers} customers simulated`;

    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-play-fill me-2"></i>Run Simulation';
  }, 150);
}

function populateBankSimTable(customers) {
  const tbody = document.querySelector('#bank-sim-table tbody');
  tbody.innerHTML = customers.map(c => {
    const rowClass = c.waitTime > 0 ? 'warn-row' : (c.serverIdleTime > 0 ? 'highlight-row' : '');
    return `
      <tr class="${rowClass}">
        <td class="mono fw-semibold">${c.id}</td>
        <td class="mono text-secondary">${c.randArrival}</td>
        <td class="mono">${c.id === 1 ? '—' : c.interArrival + ' min'}</td>
        <td class="mono">${Customer.formatTime(c.arrivalTime)}</td>
        <td class="mono text-secondary">${c.randService}</td>
        <td class="mono">${c.serviceDuration} min</td>
        <td class="mono">${Customer.formatTime(c.startTime)}</td>
        <td class="mono">${Customer.formatTime(c.endTime)}</td>
        <td class="mono ${c.waitTime > 0 ? 'text-warning fw-semibold' : 'text-success'}">${c.waitTime} min</td>
        <td class="mono ${c.serverIdleTime > 0 ? 'text-info' : 'text-muted'}">${c.serverIdleTime > 0 ? c.serverIdleTime + ' min' : '—'}</td>
      </tr>
    `;
  }).join('');
}

function updateBankStats(stats) {
  document.getElementById('stat-total-customers').textContent = stats.totalCustomers;
  document.getElementById('stat-avg-wait').textContent = stats.avgWaitTime.toFixed(2) + ' min';
  document.getElementById('stat-server-util').textContent = stats.serverUtilization.toFixed(1) + '%';
  document.getElementById('stat-idle-time').textContent = stats.serverIdleTime + ' min';
}

function renderChronoChart(customers) {
  const points = BankSim.buildChronoData(customers);

  // Build step-function arrays for chart
  const labels = points.map(p => p.x);
  const data = points.map(p => p.y);

  createChart('bankChronoChart', {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'No. of Customers in System',
        data,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59,130,246,0.12)',
        borderWidth: 2,
        stepped: 'before',
        fill: true,
        pointRadius: (ctx) => {
          // Only show points at arrival/departure events
          const idx = ctx.dataIndex;
          return idx === 0 || idx === labels.length - 1 ? 0 : 4;
        },
        pointBackgroundColor: '#3b82f6',
        tension: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeInOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { font: { size: 12 }, boxWidth: 16 } },
        tooltip: {
          callbacks: {
            title: (items) => `Clock: ${items[0].label} min (${Customer.formatTime(parseInt(items[0].label))})`,
            label: (item) => `Customers in system: ${item.raw}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: 'Clock Time (minutes)', font: { size: 12 } },
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { maxTicksLimit: 15 },
        },
        y: {
          title: { display: true, text: 'No. of Customers', font: { size: 12 } },
          beginAtZero: true,
          ticks: { stepSize: 1 },
          grid: { color: 'rgba(255,255,255,0.05)' },
        },
      },
    },
  });
}

function renderBankInsights(stats) {
  const insights = BankSim.generateInsights(stats);
  const container = document.getElementById('bank-insights');
  container.innerHTML = insights.map(ins => `
    <div class="insight-item ${ins.type}">
      <span class="insight-icon">${ins.icon}</span>
      <div class="insight-text">${ins.text}</div>
    </div>
  `).join('');
  document.getElementById('bank-insights-wrap').style.display = 'block';
}

// ================================================================
//  Inventory Simulation
// ================================================================

function runInventorySimulation() {
  const btn = document.getElementById('btn-run-inventory');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading-pulse">Running...</span>';

  setTimeout(() => {
    const quantity    = parseInt(document.getElementById('inv-quantity').value) || 70;
    const purchasePrice = parseInt(document.getElementById('inv-purchase').value) || 30;
    const fullSalePrice = parseInt(document.getElementById('inv-full-sale').value) || 60;
    const salvagePrice  = parseInt(document.getElementById('inv-salvage').value) || 15;
    const numDays     = parseInt(document.getElementById('inv-days').value) || 7;

    const params = { quantity, purchasePrice, fullSalePrice, salvagePrice };
    const sim = new InventorySim();

    // Use sample data if numDays <= 7 (matches task specification)
    const useSample = numDays <= 7;
    const { records, stats, summary, optimal } = sim.simulate(numDays, params, useSample);

    populateInvTable(records);
    updateInvStats(stats, optimal, quantity);
    renderInvProfitChart(records);
    renderInvEventChart(summary);
    renderInvSalesChart(records);
    renderInvInsights(stats, records, optimal, params);

    document.getElementById('inv-sim-status').className = 'ms-auto badge badge-success';
    document.getElementById('inv-sim-status').textContent = `${numDays} days simulated`;

    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-play-fill me-2"></i>Run Simulation';
  }, 150);
}

function populateInvTable(records) {
  const tbody = document.querySelector('#inv-sim-table tbody');
  tbody.innerHTML = records.map(r => {
    const rowClass = r.lostProfit > 0 ? 'warn-row' : (r.salvageSales > 0 ? '' : 'highlight-row');
    const eventClass = r.event;
    return `
      <tr class="${rowClass}">
        <td class="mono fw-semibold">${r.day}</td>
        <td><span class="event-badge ${eventClass}">${capitalize(r.event)}</span></td>
        <td class="mono">${r.demand}</td>
        <td class="mono">${r.fullSales}</td>
        <td class="mono ${r.salvageSales > 0 ? 'text-warning' : 'text-muted'}">${r.salvageSales}</td>
        <td class="mono">${r.revenue.toLocaleString()}</td>
        <td class="mono text-secondary">${r.cost.toLocaleString()}</td>
        <td class="mono ${r.netProfit >= 0 ? 'text-success fw-semibold' : 'text-danger fw-semibold'}">
          ${r.netProfit >= 0 ? '+' : ''}${r.netProfit.toLocaleString()}
        </td>
        <td class="mono ${r.lostProfit > 0 ? 'text-danger' : 'text-muted'}">
          ${r.lostProfit > 0 ? '-' + r.lostProfit.toLocaleString() : '—'}
        </td>
      </tr>
    `;
  }).join('');
}

function updateInvStats(stats, optimal, currentQty) {
  document.getElementById('inv-stat-net-profit').textContent = '$' + stats.avgNetProfit.toFixed(0);
  document.getElementById('inv-stat-lost-profit').textContent = '$' + stats.avgLostProfit.toFixed(0);
  document.getElementById('inv-stat-salvage').textContent = stats.avgSalvage.toFixed(1) + ' units';
  document.getElementById('inv-stat-optimal-qty').textContent = optimal ? optimal.qty + ' units' : currentQty + ' units';
}

function renderInvProfitChart(records) {
  const eventColors = {
    political: 'rgba(239,68,68,0.8)',
    economic:  'rgba(59,130,246,0.8)',
    sport:     'rgba(34,197,94,0.8)',
    normal:    'rgba(245,158,11,0.8)',
  };

  const bgColors = records.map(r => eventColors[r.event] || 'rgba(148,163,184,0.7)');
  const lostColors = records.map(() => 'rgba(239,68,68,0.35)');

  createChart('invProfitChart', {
    type: 'bar',
    data: {
      labels: records.map(r => `Day ${r.day}`),
      datasets: [
        {
          label: 'Net Profit ($)',
          data: records.map(r => r.netProfit),
          backgroundColor: bgColors,
          borderRadius: 6,
          borderWidth: 0,
          order: 1,
        },
        {
          label: 'Lost Profit ($)',
          data: records.map(r => r.lostProfit),
          backgroundColor: lostColors,
          borderColor: 'rgba(239,68,68,0.6)',
          borderWidth: 1,
          borderRadius: 6,
          order: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { font: { size: 12 }, boxWidth: 14 } },
        tooltip: {
          callbacks: {
            afterBody: (items) => {
              const r = records[items[0].dataIndex];
              return [`Event: ${capitalize(r.event)}`, `Demand: ${r.demand}`];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          title: { display: true, text: 'Amount ($)' },
          grid: { color: 'rgba(255,255,255,0.05)' },
          beginAtZero: true,
        },
      },
    },
  });
}

function renderInvEventChart(summary) {
  const palette = {
    political: '#f87171',
    economic:  '#60a5fa',
    sport:     '#4ade80',
    normal:    '#fbbf24',
  };

  createChart('invEventChart', {
    type: 'doughnut',
    data: {
      labels: summary.map(s => capitalize(s.event)),
      datasets: [{
        data: summary.map(s => s.count),
        backgroundColor: summary.map(s => palette[s.event] || '#94a3b8'),
        borderColor: '#1c2333',
        borderWidth: 3,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { animateRotate: true, duration: 700 },
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 12 }, padding: 16, boxWidth: 14 } },
        tooltip: {
          callbacks: {
            label: (item) => {
              const s = summary[item.dataIndex];
              return [
                ` Days: ${s.count}`,
                ` Avg Demand: ${s.avgDemand.toFixed(1)}`,
                ` Avg Profit: $${s.avgNetProfit.toFixed(0)}`,
              ];
            },
          },
        },
      },
    },
  });
}

function renderInvSalesChart(records) {
  createChart('invSalesChart', {
    type: 'bar',
    data: {
      labels: records.map(r => `Day ${r.day}`),
      datasets: [
        {
          label: 'Full Sales',
          data: records.map(r => r.fullSales),
          backgroundColor: 'rgba(34,197,94,0.75)',
          borderRadius: 4, stack: 'sales',
        },
        {
          label: 'Salvage Sales',
          data: records.map(r => r.salvageSales),
          backgroundColor: 'rgba(245,158,11,0.65)',
          borderRadius: 4, stack: 'sales',
        },
        {
          label: 'Unsatisfied Demand',
          data: records.map(r => r.lostSales),
          backgroundColor: 'rgba(239,68,68,0.55)',
          borderRadius: 4, stack: 'sales',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { font: { size: 12 }, boxWidth: 14 } },
        tooltip: {
          callbacks: {
            afterBody: (items) => {
              const r = records[items[0].dataIndex];
              return [`Demand: ${r.demand}`, `Qty Ordered: ${r.quantity}`];
            },
          },
        },
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: {
          stacked: true,
          title: { display: true, text: 'Units' },
          grid: { color: 'rgba(255,255,255,0.05)' },
          beginAtZero: true,
        },
      },
    },
  });
}

function renderInvInsights(stats, records, optimal, params) {
  const insights = InventorySim.generateInsights(stats, records, optimal, params);
  const container = document.getElementById('inv-insights');
  container.innerHTML = insights.map(ins => `
    <div class="insight-item ${ins.type}">
      <span class="insight-icon">${ins.icon}</span>
      <div class="insight-text">${ins.text}</div>
    </div>
  `).join('');
  document.getElementById('inv-insights-wrap').style.display = 'block';
}

// ================================================================
//  Utility
// ================================================================
function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

// ================================================================
//  Initialize
// ================================================================
initBankStaticTables();

document.getElementById('btn-run-bank').addEventListener('click', runBankSimulation);
document.getElementById('btn-run-inventory').addEventListener('click', runInventorySimulation);

// Auto-run bank simulation with default values on load
runBankSimulation();
