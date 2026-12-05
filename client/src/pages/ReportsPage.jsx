import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { fetchItems, fetchReorderRecommendations } from '../api/inventoryApi.js';
import { fetchSuppliers } from '../api/supplierApi.js';
import { getStats, getStatus, STATUS } from '../utils/inventory.js';
import { createReportCsv, filterReportItems, getCategoryCounts } from '../utils/reports.js';

const formatCurrency = new Intl.NumberFormat('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatPeso = (value) => `₱${formatCurrency.format(value)}`;

const STOCK_STATUS_OPTIONS = [
  { value: 'all', label: 'All stock statuses' },
  { value: STATUS.IN, label: 'Healthy' },
  { value: STATUS.LOW, label: 'Low Stock' },
  { value: STATUS.OUT, label: 'Out of Stock' },
];

export default function ReportsPage() {
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [supplierLoading, setSupplierLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState('');
  const [supplierError, setSupplierError] = useState('');
  const [reorderAnalysis, setReorderAnalysis] = useState(null);
  const [reorderAssumptions, setReorderAssumptions] = useState(null);
  const [reorderLoading, setReorderLoading] = useState(true);
  const [reorderError, setReorderError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    let active = true;

    fetchItems()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((error) => {
        if (active) setInventoryError(error.message || 'We could not load inventory reports.');
      })
      .finally(() => {
        if (active) setInventoryLoading(false);
      });

    fetchSuppliers()
      .then((data) => {
        if (active) setSuppliers(data);
      })
      .catch((error) => {
        if (active) setSupplierError(error.message || 'We could not load supplier reports.');
      })
      .finally(() => {
        if (active) setSupplierLoading(false);
      });

    fetchReorderRecommendations()
      .then((data) => {
        if (active) {
          setReorderAnalysis(data.recommendations);
          setReorderAssumptions(data.assumptions);
        }
      })
      .catch((error) => {
        if (active) setReorderError(error.message || 'We could not load reorder recommendations.');
      })
      .finally(() => {
        if (active) setReorderLoading(false);
      });

    return () => { active = false; };
  }, []);

  const categoriesInInventory = useMemo(() => getCategoryCounts(items), [items]);
  const filteredItems = useMemo(
    () => filterReportItems(items, categoryFilter, statusFilter),
    [items, categoryFilter, statusFilter]
  );
  const stats = useMemo(() => getStats(filteredItems), [filteredItems]);
  const inventoryValue = useMemo(
    () => filteredItems.reduce((total, item) => total + Number(item.quantity) * Number(item.unitCost), 0),
    [filteredItems]
  );
  const categories = useMemo(() => getCategoryCounts(filteredItems), [filteredItems]);
  const supplierStats = useMemo(() => ({
    total: suppliers.length,
    active: suppliers.filter((supplier) => supplier.status === 'active').length,
    inactive: suppliers.filter((supplier) => supplier.status === 'inactive').length,
  }), [suppliers]);
  const optimizationItems = useMemo(
    () => (reorderAnalysis || []).filter((entry) => (
      categoryFilter === 'all' || entry.item.category === categoryFilter
    )),
    [reorderAnalysis, categoryFilter]
  );
  const optimizationSummary = useMemo(() => {
    const categoriesByName = new Map();
    const totals = {
      currentInventoryValue: 0,
      annualCarryingCostEstimate: 0,
      reducibleInventoryValue: 0,
      reducibleAnnualCarryingCostEstimate: 0,
      analyzedItems: 0,
    };

    for (const entry of optimizationItems) {
      const name = entry.item.category?.trim() || 'Uncategorized';
      const category = categoriesByName.get(name) || {
        name,
        itemCount: 0,
        analyzedItems: 0,
        currentInventoryValue: 0,
        annualCarryingCostEstimate: 0,
        reducibleInventoryValue: 0,
        reducibleAnnualCarryingCostEstimate: 0,
      };
      const currentValue = Number(entry.currentInventoryValue) || 0;
      const annualCost = Number(entry.annualCarryingCostEstimate) || 0;

      category.itemCount += 1;
      category.currentInventoryValue += currentValue;
      category.annualCarryingCostEstimate += annualCost;
      totals.currentInventoryValue += currentValue;
      totals.annualCarryingCostEstimate += annualCost;

      if (entry.status === 'ready') {
        const reducibleValue = Number(entry.reducibleInventoryValue) || 0;
        const reducibleAnnualCost = Number(entry.reducibleAnnualCarryingCostEstimate) || 0;
        category.analyzedItems += 1;
        category.reducibleInventoryValue += reducibleValue;
        category.reducibleAnnualCarryingCostEstimate += reducibleAnnualCost;
        totals.analyzedItems += 1;
        totals.reducibleInventoryValue += reducibleValue;
        totals.reducibleAnnualCarryingCostEstimate += reducibleAnnualCost;
      }

      categoriesByName.set(name, category);
    }

    return {
      totals,
      categories: [...categoriesByName.values()].sort((first, second) => first.name.localeCompare(second.name)),
    };
  }, [optimizationItems]);

  const exportCsv = () => {
    const csv = createReportCsv(filteredItems);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'brewstock-inventory-report.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="page reports-page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Insights / Live inventory</p>
          <h1>Reports &amp; Analytics</h1>
          <p className="page-header__subtitle">A live snapshot of stock health, value, and purchasing priorities.</p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--outline"
            onClick={exportCsv}
            disabled={inventoryLoading || Boolean(inventoryError) || filteredItems.length === 0}
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      {inventoryLoading && <p className="status-message" role="status">Loading inventory reports...</p>}
      {inventoryError && <p className="status-message status-message--error" role="alert">{inventoryError}</p>}
      {items.some((item) => item.isDemoData) && (
        <p className="demo-data-notice" role="note">
          DEMO DATA INCLUDED ONLY NOT REAL DATA
        </p>
      )}

      {!inventoryLoading && !inventoryError && (
        <>
          <section className="card report-panel" aria-label="Inventory report filters">
            <div className="toolbar">
              <p className="report-panel__title">Inventory filters</p>
              <label className="select">
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  aria-label="Filter by inventory category"
                >
                  <option value="all">All categories</option>
                  {categoriesInInventory.map(({ name }) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </label>
              <label className="select">
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="Filter by stock status"
                >
                  {STOCK_STATUS_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </label>
              <span className="table-footer__source">Filters apply to inventory summaries and CSV export.</span>
            </div>
          </section>

          <section className="stats-grid reports-stats" aria-label="Filtered inventory summary">
            <article className="card report-stat">
              <h2 className="report-stat__label">Total inventory items</h2>
              <p className="report-stat__value">{stats.total}</p>
            </article>
            <article className="card report-stat">
              <h2 className="report-stat__label">Inventory value</h2>
              <p className="report-stat__value">{formatPeso(inventoryValue)}</p>
            </article>
            <article className="card report-stat">
              <h2 className="report-stat__label">Low-stock items</h2>
              <p className="report-stat__value">{stats.low}</p>
            </article>
            <article className="card report-stat">
              <h2 className="report-stat__label">Out-of-stock items</h2>
              <p className="report-stat__value">{stats.out}</p>
            </article>
          </section>

          <section className="card table-card" aria-labelledby="reorder-analysis-title">
            <header className="card-header card-header--bordered">
              <div>
                <p className="eyebrow">Demand and supplier history</p>
                <h2 className="card-title" id="reorder-analysis-title">Reorder point recommendations</h2>
                <p className="table-footer__source">
                  Uses a 95% default service target (or the SKU target), recorded usage, and delivery times.
                </p>
              </div>
            </header>
            {reorderLoading ? (
              <p className="status-message" role="status">Calculating reorder recommendations...</p>
            ) : reorderError ? (
              <p className="status-message status-message--error" role="alert">{reorderError}</p>
            ) : reorderAnalysis?.length ? (
              <div className="table-scroll">
                <table className="table reorder-table">
                  <thead>
                    <tr>
                      <th scope="col">SKU</th>
                      <th scope="col">Current / recommended</th>
                      <th scope="col">Adjustment</th>
                      <th scope="col">Demand trend</th>
                      <th scope="col">Assessment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reorderAnalysis.map((entry) => (
                      <tr key={entry.item._id}>
                        <td>
                          <p className="table__name">{entry.item.name}</p>
                          <p className="table__sku">{entry.item.sku}</p>
                        </td>
                        <td>
                          <p>
                            {entry.status === 'ready'
                              ? `${entry.currentReorderPoint} / ${entry.recommendedReorderPoint} ${entry.item.unit}`
                              : `${entry.currentReorderPoint} ${entry.item.unit} / —`}
                          </p>
                          <p className="table__unit">
                            {entry.status === 'ready'
                              ? `${Math.round(entry.serviceLevel * 100)}% service target`
                              : `${entry.observedDays} demand days, ${entry.deliveryEntries} deliveries`}
                          </p>
                        </td>
                        <td>
                          {entry.status === 'ready'
                            ? `${entry.adjustment > 0 ? '+' : ''}${entry.adjustment} ${entry.item.unit}`
                            : '—'}
                        </td>
                        <td>
                          <span className={`reorder-status reorder-status--${entry.demandTrend.label}`}>
                            {entry.demandTrend.label.replaceAll('-', ' ')}
                          </span>
                          {entry.demandTrend.changePercent !== null && (
                            <p className="table__unit">{entry.demandTrend.changePercent > 0 ? '+' : ''}{entry.demandTrend.changePercent}% vs previous 30 days</p>
                          )}
                        </td>
                        <td>
                          <span className={`reorder-status reorder-status--${entry.risk}`}>
                            {entry.risk.replaceAll('-', ' ')}
                          </span>
                          {entry.status !== 'ready' && (
                            <p className="table__unit">{entry.insufficientReasons.join(' ')}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="status-message" role="status">No inventory items are available for analysis.</p>
            )}
          </section>

          {!reorderLoading && !reorderError && optimizationItems.length > 0 && (
            <section className="card table-card" aria-labelledby="inventory-optimization-title">
              <header className="card-header card-header--bordered">
                <div>
                  <p className="eyebrow">Stock levels and working capital</p>
                  <h2 className="card-title" id="inventory-optimization-title">Inventory optimization</h2>
                  <p className="table-footer__source">
                    Uses a {reorderAssumptions?.reviewPeriodDays ?? 30}-day review cycle and a
                    {' '}{Math.round((reorderAssumptions?.annualCarryingCostRate ?? 0.25) * 100)}% annual carrying-cost estimate.
                    Stock reduction is only estimated for items with enough history.
                  </p>
                </div>
              </header>
              <div className="stats-grid reports-stats">
                <article className="card report-stat">
                  <h3 className="report-stat__label">Current stock value</h3>
                  <p className="report-stat__value">{formatPeso(optimizationSummary.totals.currentInventoryValue)}</p>
                </article>
                <article className="card report-stat">
                  <h3 className="report-stat__label">Estimated annual carrying cost</h3>
                  <p className="report-stat__value">{formatPeso(optimizationSummary.totals.annualCarryingCostEstimate)}</p>
                </article>
                <article className="card report-stat">
                  <h3 className="report-stat__label">Potential working capital above max</h3>
                  <p className="report-stat__value">
                    {optimizationSummary.totals.analyzedItems
                      ? formatPeso(optimizationSummary.totals.reducibleInventoryValue)
                      : 'More history needed'}
                  </p>
                </article>
                <article className="card report-stat">
                  <h3 className="report-stat__label">Items with enough history</h3>
                  <p className="report-stat__value">
                    {optimizationSummary.totals.analyzedItems} / {optimizationItems.length}
                  </p>
                </article>
              </div>

              <div className="table-scroll optimization-table-scroll">
                <table className="table optimization-table">
                  <caption className="sr-only">Inventory value and estimated excess by category</caption>
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col">History ready</th>
                      <th scope="col">Current stock value</th>
                      <th scope="col">Potential value above max</th>
                      <th scope="col">Annual carrying cost estimate</th>
                      <th scope="col">Potential annual cost on excess</th>
                    </tr>
                  </thead>
                  <tbody>
                    {optimizationSummary.categories.map((category) => (
                      <tr key={category.name}>
                        <td>{category.name}</td>
                        <td>{category.analyzedItems} / {category.itemCount} items</td>
                        <td>{formatPeso(category.currentInventoryValue)}</td>
                        <td>
                          {category.analyzedItems
                            ? formatPeso(category.reducibleInventoryValue)
                            : 'More history needed'}
                        </td>
                        <td>{formatPeso(category.annualCarryingCostEstimate)}</td>
                        <td>
                          {category.analyzedItems
                            ? formatPeso(category.reducibleAnnualCarryingCostEstimate)
                            : 'More history needed'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="table-scroll optimization-table-scroll">
                <table className="table optimization-table">
                  <caption className="sr-only">Recommended minimum, target, maximum, and possible stock reduction by item</caption>
                  <thead>
                    <tr>
                      <th scope="col">SKU</th>
                      <th scope="col">Current stock</th>
                      <th scope="col">Minimum (safety stock)</th>
                      <th scope="col">Target (reorder point)</th>
                      <th scope="col">Maximum (order-up-to)</th>
                      <th scope="col">Potential reduction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {optimizationItems.map((entry) => (
                      <tr key={entry.item._id}>
                        <td>
                          <p className="table__name">{entry.item.name}</p>
                          <p className="table__sku">{entry.item.sku} · {entry.item.category}</p>
                        </td>
                        <td>{entry.item.quantity} {entry.item.unit}</td>
                        <td>{entry.minimumStock === null ? '—' : `${entry.minimumStock} ${entry.item.unit}`}</td>
                        <td>{entry.targetStock === null ? '—' : `${entry.targetStock} ${entry.item.unit}`}</td>
                        <td>{entry.maximumStock === null ? '—' : `${entry.maximumStock} ${entry.item.unit}`}</td>
                        <td>
                          {entry.reducibleQuantity === null
                            ? 'More history needed'
                            : entry.reducibleQuantity > 0
                              ? `${entry.reducibleQuantity} ${entry.item.unit} · ${formatPeso(entry.reducibleInventoryValue)}`
                              : 'No excess estimated'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="table-footer__source optimization-note">
                Minimum is the safety buffer; target is the level that triggers replenishment; maximum includes the review period.
                These are estimates, not automatic stock changes. Confirm upcoming promotions, expiry dates, supplier minimums, and stock already on order.
              </p>
            </section>
          )}

          {filteredItems.length === 0 && (
            <p className="report-empty" role="status">
              {items.length === 0
                ? 'No inventory items are available.'
                : 'No inventory items match the selected filters.'}
            </p>
          )}

          <div className="report-panels">
            <section className="card report-panel" aria-labelledby="report-stock-title">
              <h2 className="report-panel__title" id="report-stock-title">Stock health</h2>
              <div
                className="stock-health-bar"
                role="img"
                aria-label={`Stock health: ${stats.in} healthy, ${stats.low} low, ${stats.out} out of ${stats.total} inventory items`}
              >
                {[
                  { key: 'in', label: 'Healthy', color: 'var(--healthy)' },
                  { key: 'low', label: 'Low stock', color: 'var(--low)' },
                  { key: 'out', label: 'Out of stock', color: 'var(--out)' },
                ].map((segment) => (
                  <span
                    className="stock-health-bar__segment"
                    key={segment.key}
                    style={{
                      width: `${stats.total ? (stats[segment.key] / stats.total) * 100 : 0}%`,
                      backgroundColor: segment.color,
                    }}
                    aria-label={`${segment.label}: ${stats[segment.key]}`}
                  />
                ))}
              </div>
              <div className="stock-health-counts">
                {[
                  { key: 'in', label: 'Healthy' },
                  { key: 'low', label: 'Low stock' },
                  { key: 'out', label: 'Out of stock' },
                ].map(({ key, label }) => (
                  <div className="stock-health-count" key={key}>
                    <p className="stock-health-count__value">{stats[key]}</p>
                    <p className="stock-health-count__label">{label}</p>
                  </div>
                ))}
              </div>
              <p className="report-empty">
                {stats.in + stats.low + stats.out} of {stats.total} filtered items classified.
              </p>
            </section>

            <section className="card report-panel" aria-labelledby="report-category-title">
              <h2 className="report-panel__title" id="report-category-title">Category analysis</h2>
              {categories.length ? (
                <ul className="category-list">
                  {categories.map(({ name, count }) => (
                    <li className="category-list__item" key={name}>
                      <div className="category-list__meta">
                        <span>{name}</span>
                        <strong>{count} {count === 1 ? 'item' : 'items'}</strong>
                      </div>
                      <div
                        className="category-list__track"
                        role="img"
                        aria-label={`${name}: ${count} of ${stats.total} filtered items`}
                      >
                        <span style={{ width: `${stats.total ? (count / stats.total) * 100 : 0}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="report-empty">No category data for the selected filters.</p>
              )}
            </section>

            <section className="card report-panel" aria-labelledby="report-suppliers-title">
              <h2 className="report-panel__title" id="report-suppliers-title">Supplier summary</h2>
              {supplierLoading ? (
                <p className="status-message" role="status">Loading suppliers...</p>
              ) : supplierError ? (
                <p className="status-message status-message--error" role="alert">{supplierError}</p>
              ) : (
                <>
                  <div className="stock-health-counts">
                    {[
                      { key: 'total', label: 'Total suppliers' },
                      { key: 'active', label: 'Active' },
                      { key: 'inactive', label: 'Inactive' },
                    ].map(({ key, label }) => (
                      <div className="stock-health-count" key={key}>
                        <p className="stock-health-count__value">{supplierStats[key]}</p>
                        <p className="stock-health-count__label">{label}</p>
                      </div>
                    ))}
                  </div>
                  {supplierStats.total === 0 && (
                    <p className="report-empty">No suppliers are available.</p>
                  )}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
