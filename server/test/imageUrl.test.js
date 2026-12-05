const test = require("node:test");
const assert = require("node:assert/strict");
const isValidImageUrl = require("../src/utils/imageUrl");
const InventoryItem = require("../src/models/InventoryItem");
const Supplier = require("../src/models/Supplier");

test("allows an empty optional image URL", () => {
  assert.equal(isValidImageUrl(""), true);
});

test("allows a valid HTTPS image URL", () => {
  assert.equal(
    isValidImageUrl("https://images.example.com/product.jpg?width=320"),
    true
  );
});

test("rejects insecure, malformed, credentialed, and oversized URLs", () => {
  assert.equal(isValidImageUrl("http://images.example.com/product.jpg"), false);
  assert.equal(isValidImageUrl("not a URL"), false);
  assert.equal(isValidImageUrl("https://user:pass@images.example.com/a.jpg"), false);
  assert.equal(isValidImageUrl(`https://images.example.com/${"a".repeat(2050)}`), false);
});

test("supplier and inventory schemas enforce secure image URLs", async () => {
  const supplier = new Supplier({ name: "Sample supplier", imageUrl: "http://example.com/image.jpg" });
  const item = new InventoryItem({
    name: "Sample coffee",
    sku: "TEST-COFFEE",
    category: "Coffee Beans",
    quantity: 1,
    unit: "kg",
    unitCost: 1,
    reorderLevel: 1,
    imageUrl: "http://example.com/image.jpg",
  });

  await assert.rejects(
    supplier.validate(),
    (error) => Boolean(error.errors.imageUrl)
  );
  await assert.rejects(
    item.validate(),
    (error) => Boolean(error.errors.imageUrl)
  );
});

test("only demo suppliers can use reserved .invalid contact addresses", async () => {
  const regularSupplier = new Supplier({
    name: "Regular supplier",
    email: "contact@supplier.example.invalid",
  });
  const demoSupplier = new Supplier({
    name: "Demo - Sample supplier",
    isDemoData: true,
    email: "contact@supplier.example.invalid",
  });

  await assert.rejects(
    regularSupplier.validate(),
    (error) => Boolean(error.errors.email)
  );
  await demoSupplier.validate();
});
