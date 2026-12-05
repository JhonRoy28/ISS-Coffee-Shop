const normalizeName = (name) => String(name || "").trim().toLowerCase();

const planSupplierBackfill = (suppliers, items) => {
  const suppliersByName = new Map();
  for (const supplier of suppliers) {
    const name = normalizeName(supplier.name);
    if (!name) continue;
    const matches = suppliersByName.get(name) || [];
    matches.push(supplier);
    suppliersByName.set(name, matches);
  }

  const operations = [];
  let ambiguous = 0;
  let unmatched = 0;

  for (const item of items) {
    if (item.supplierId || !normalizeName(item.supplier)) continue;

    const matches = suppliersByName.get(normalizeName(item.supplier)) || [];
    if (matches.length === 1) {
      operations.push({
        updateOne: {
          filter: { _id: item._id, supplierId: null },
          update: { $set: { supplierId: matches[0]._id } },
        },
      });
    } else if (matches.length > 1) {
      ambiguous += 1;
    } else {
      unmatched += 1;
    }
  }

  return { operations, ambiguous, unmatched };
};

module.exports = planSupplierBackfill;
