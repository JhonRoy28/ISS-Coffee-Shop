const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const argon2 = require("argon2");
const { MongoStore } = require("connect-mongo");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const request = require("supertest");
const createApp = require("../src/app");
const ActivityLog = require("../src/models/ActivityLog");
const InventoryItem = require("../src/models/InventoryItem");
const Supplier = require("../src/models/Supplier");
const StockMovement = require("../src/models/StockMovement");
const User = require("../src/models/User");

const CLIENT_ORIGIN = "http://localhost:5173";
const TEST_PASSWORD = "Strong-test-password-123";
const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

let mongo;
let sessionStore;
let app;

const createUser = async ({ name, email, role, isInitialAdmin = false }) => User.create({
  name,
  email,
  passwordHash: await argon2.hash(TEST_PASSWORD, HASH_OPTIONS),
  passwordSetAt: new Date(),
  role,
  isActive: true,
  isInitialAdmin,
});

const signIn = async (agent, email) => {
  const response = await agent
    .post("/api/auth/login")
    .set("Origin", CLIENT_ORIGIN)
    .send({ email, password: TEST_PASSWORD });
  assert.equal(response.status, 200, response.text);
  return response;
};

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.CLIENT_ORIGIN = CLIENT_ORIGIN;
  process.env.SESSION_SECRET = "isolated-test-session-secret-with-more-than-32-characters";

  mongo = await MongoMemoryReplSet.create();
  await mongoose.connect(mongo.getUri());
  sessionStore = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: "test_sessions",
    autoRemove: "disabled",
  });
  app = createApp({ sessionStore });
});

after(async () => {
  if (sessionStore) await sessionStore.close();
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test("enforces the Admin and Staff permissions and setup lifecycle", async () => {
  const initialAdmin = await createUser({
    name: "Initial Admin",
    email: "initial@example.test",
    role: "admin",
    isInitialAdmin: true,
  });
  const regularAdmin = await createUser({
    name: "Regular Admin",
    email: "admin@example.test",
    role: "admin",
  });
  const staff = await createUser({
    name: "Staff Member",
    email: "staff@gmail.com",
    role: "staff",
  });

  const anonymous = request.agent(app);
  assert.equal((await anonymous.get("/api/items")).status, 401);
  assert.equal((await anonymous.get("/api/suppliers")).status, 401);
  assert.equal((await anonymous.get("/api/users")).status, 401);
  assert.equal((await anonymous.get("/api/reorder-analysis")).status, 401);
  assert.equal((await anonymous.get("/api/activity-logs")).status, 401);

  const blockedOrigin = await request(app)
    .post("/api/auth/login")
    .set("Origin", "https://untrusted.example")
    .send({ email: "initial@example.test", password: TEST_PASSWORD });
  assert.equal(blockedOrigin.status, 403);
  const corsResponse = await request(app)
    .get("/api/auth/me")
    .set("Origin", "https://untrusted.example");
  assert.equal(corsResponse.headers["access-control-allow-origin"], CLIENT_ORIGIN);

  const staffAgent = request.agent(app);
  await signIn(staffAgent, staff.email);
  const staffLoginLog = await ActivityLog.findOne({ userId: staff._id, action: "login" });
  assert.equal(staffLoginLog.username, staff.name);
  assert.equal(staffLoginLog.role, "staff");
  assert.equal((await staffAgent.get("/api/items")).status, 200);
  assert.equal((await staffAgent.get("/api/suppliers")).status, 200);
  assert.equal((await staffAgent.get("/api/activity-logs")).status, 403);

  const failedLoginResponse = await request(app)
    .post("/api/auth/login")
    .set("Origin", CLIENT_ORIGIN)
    .set("User-Agent", "Brewstock activity log test")
    .send({ email: "unknown@example.test", password: "never-store-this-password" });
  assert.equal(failedLoginResponse.status, 401);
  const failedLoginLog = await ActivityLog.findOne({
    username: "unknown@example.test",
    action: "failed_login",
  });
  assert.equal(failedLoginLog.role, null);
  assert.equal(failedLoginLog.userId, null);
  assert.equal(failedLoginLog.userAgent, "Brewstock activity log test");
  assert.equal(Object.prototype.hasOwnProperty.call(failedLoginLog.toObject(), "password"), false);

  const itemResponse = await staffAgent
    .post("/api/items")
    .set("Origin", CLIENT_ORIGIN)
    .send({
      name: "Permission Test Beans",
      sku: "PERMISSION-TEST-001",
      category: "Coffee Beans",
      quantity: 10,
      unit: "kg",
      unitCost: 400,
      reorderLevel: 3,
      supplier: "Test supplier",
    });
  assert.equal(itemResponse.status, 201, itemResponse.text);
  const itemId = itemResponse.body._id;

  const editResponse = await staffAgent
    .put(`/api/items/${itemId}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ quantity: 12 });
  assert.equal(editResponse.status, 200, editResponse.text);
  assert.equal(editResponse.body.quantity, 12);
  const adjustment = await StockMovement.findOne({ itemId, type: "adjustment" });
  assert.equal(adjustment.quantityDelta, 2);
  const usageResponse = await staffAgent
    .post(`/api/items/${itemId}/movements`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ type: "consumption", quantity: 2 });
  assert.equal(usageResponse.status, 201, usageResponse.text);
  assert.equal(usageResponse.body.item.quantity, 10);
  assert.equal(usageResponse.body.movement.quantityDelta, -2);
  const excessUsageResponse = await staffAgent
    .post(`/api/items/${itemId}/movements`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ type: "consumption", quantity: 11 });
  assert.equal(excessUsageResponse.status, 400, excessUsageResponse.text);
  assert.equal(await StockMovement.countDocuments({ itemId, type: "consumption" }), 1);
  assert.equal(
    (await staffAgent.delete(`/api/items/${itemId}`).set("Origin", CLIENT_ORIGIN)).status,
    403
  );
  assert.equal(
    (await staffAgent.post("/api/suppliers").set("Origin", CLIENT_ORIGIN).send({ name: "Staff supplier" })).status,
    403
  );
  assert.equal(
    (await staffAgent.put("/api/suppliers/000000000000000000000001").set("Origin", CLIENT_ORIGIN).send({ name: "Blocked" })).status,
    403
  );
  assert.equal(
    (await staffAgent.delete("/api/suppliers/000000000000000000000001").set("Origin", CLIENT_ORIGIN)).status,
    403
  );
  assert.equal((await staffAgent.get("/api/users")).status, 403);
  assert.equal(
    (await staffAgent.post("/api/users/admins").set("Origin", CLIENT_ORIGIN).send({ name: "Blocked", email: "blocked@example.test" })).status,
    403
  );
  assert.equal(
    (await staffAgent.post(`/api/users/${staff._id}/setup-invite`).set("Origin", CLIENT_ORIGIN)).status,
    403
  );

  const adminAgent = request.agent(app);
  await signIn(adminAgent, regularAdmin.email);
  assert.equal((await adminAgent.get("/api/users")).status, 200);
  const filteredActivity = await adminAgent
    .get("/api/activity-logs?role=admin&action=login&username=Regular%20Admin&limit=1")
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(filteredActivity.status, 200, filteredActivity.text);
  assert.equal(filteredActivity.body.logs.length, 1);
  assert.equal(filteredActivity.body.logs[0].username, regularAdmin.name);
  assert.deepEqual(filteredActivity.body.pagination, {
    page: 1,
    limit: 1,
    total: 1,
    totalPages: 1,
  });
  const firstActivityPage = await adminAgent
    .get("/api/activity-logs?page=1&limit=1")
    .set("Origin", CLIENT_ORIGIN);
  const secondActivityPage = await adminAgent
    .get("/api/activity-logs?page=2&limit=1")
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(firstActivityPage.status, 200, firstActivityPage.text);
  assert.equal(secondActivityPage.status, 200, secondActivityPage.text);
  assert.ok(firstActivityPage.body.pagination.totalPages > 1);
  assert.notEqual(firstActivityPage.body.logs[0]._id, secondActivityPage.body.logs[0]._id);
  const futureActivity = await adminAgent
    .get(`/api/activity-logs?from=${encodeURIComponent(new Date(Date.now() + 86_400_000).toISOString())}`)
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(futureActivity.status, 200, futureActivity.text);
  assert.equal(futureActivity.body.logs.length, 0);
  assert.equal(
    (await adminAgent.post("/api/users/admins").set("Origin", CLIENT_ORIGIN).send({ name: "Blocked Admin", email: "blocked-admin@example.test" })).status,
    404
  );
  assert.equal(
    (await adminAgent.post(`/api/users/${regularAdmin._id}/setup-invite`).set("Origin", CLIENT_ORIGIN)).status,
    404
  );

  const invalidSupplierEmail = await adminAgent
    .post("/api/suppliers")
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Invalid Email Supplier", email: "supplier@example.test" });
  assert.equal(invalidSupplierEmail.status, 400, invalidSupplierEmail.text);
  const invalidSupplierPhone = await adminAgent
    .post("/api/suppliers")
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Invalid Phone Supplier", phone: "09171234567", phoneCountry: "PH" });
  assert.equal(invalidSupplierPhone.status, 400, invalidSupplierPhone.text);

  const supplierResponse = await adminAgent
    .post("/api/suppliers")
    .set("Origin", CLIENT_ORIGIN)
    .send({
      name: "Admin Supplier",
      email: "supplier@gmail.com",
      phone: "9171234567",
      phoneCountry: "PH",
      status: "active",
    });
  assert.equal(supplierResponse.status, 201, supplierResponse.text);
  const supplierId = supplierResponse.body._id;
  assert.equal(supplierResponse.body.phoneCountry, "PH");
  assert.equal(supplierResponse.body.phone, "9171234567");

  const updateSupplierResponse = await adminAgent
    .put(`/api/suppliers/${supplierId}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Updated Admin Supplier" });
  assert.equal(updateSupplierResponse.status, 200, updateSupplierResponse.text);
  assert.equal(updateSupplierResponse.body.name, "Updated Admin Supplier");
  const linkItemResponse = await staffAgent
    .put(`/api/items/${itemId}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ supplierId });
  assert.equal(linkItemResponse.status, 200, linkItemResponse.text);
  assert.equal(linkItemResponse.body.supplierId._id, supplierId);
  assert.equal(linkItemResponse.body.supplier, "Updated Admin Supplier");
  const receivedAt = new Date(Date.now() - 86_400_000);
  const orderedAt = new Date(receivedAt.getTime() - 5 * 86_400_000);
  const receiptResponse = await staffAgent
    .post(`/api/items/${itemId}/movements`)
    .set("Origin", CLIENT_ORIGIN)
    .send({
      type: "receipt",
      quantity: 4,
      orderedAt: orderedAt.toISOString(),
      receivedAt: receivedAt.toISOString(),
    });
  assert.equal(receiptResponse.status, 201, receiptResponse.text);
  assert.equal(receiptResponse.body.item.quantity, 14);
  assert.equal(receiptResponse.body.movement.actualLeadTimeDays, 5);
  assert.equal(receiptResponse.body.movement.supplierId, supplierId);
  assert.equal(
    (await staffAgent
      .put(`/api/items/${itemId}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ supplierId: "not-a-supplier-id" })).status,
    400
  );
  const renamedSupplierResponse = await adminAgent
    .put(`/api/suppliers/${supplierId}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Renamed Linked Supplier" });
  assert.equal(renamedSupplierResponse.status, 200, renamedSupplierResponse.text);
  const populatedItemsResponse = await staffAgent.get("/api/items");
  assert.equal(populatedItemsResponse.status, 200, populatedItemsResponse.text);
  assert.equal(
    populatedItemsResponse.body.find((item) => item._id === itemId).supplierId.name,
    "Renamed Linked Supplier"
  );
  const reorderAnalysisResponse = await staffAgent.get("/api/reorder-analysis");
  assert.equal(reorderAnalysisResponse.status, 200, reorderAnalysisResponse.text);
  assert.equal(reorderAnalysisResponse.body.recommendations.length, 1);
  assert.equal(
    reorderAnalysisResponse.body.recommendations[0].status,
    "insufficient-history"
  );
  assert.equal(reorderAnalysisResponse.body.recommendations[0].usageEntries, 1);
  assert.equal(reorderAnalysisResponse.body.recommendations[0].deliveryEntries, 1);
  const deleteSupplierWhileLinked = await adminAgent
    .delete(`/api/suppliers/${supplierId}`)
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(deleteSupplierWhileLinked.status, 409);
  assert.equal(
    (await adminAgent
      .patch(`/api/users/${regularAdmin._id}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ name: "Should not update Admin" })).status,
    404
  );
  assert.equal(
    (await adminAgent
      .patch(`/api/users/${regularAdmin._id}/status`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ isActive: false })).status,
    404
  );
  assert.equal(
    (await adminAgent.delete(`/api/items/${itemId}`).set("Origin", CLIENT_ORIGIN)).status,
    200
  );
  assert.equal(
    (await adminAgent.delete(`/api/suppliers/${supplierId}`).set("Origin", CLIENT_ORIGIN)).status,
    200
  );

  const invalidStaff = await adminAgent
    .post("/api/users")
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Invalid Staff", email: "invited@example.test" });
  assert.equal(invalidStaff.status, 400, invalidStaff.text);

  const createdStaff = await adminAgent
    .post("/api/users")
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Invited Staff", email: "invited@gmail.com", role: "admin" });
  assert.equal(createdStaff.status, 201, createdStaff.text);
  assert.equal(createdStaff.body.user.role, "staff");
  assert.equal(createdStaff.body.user.needsPasswordSetup, true);
  assert.ok(createdStaff.body.setupUrl);
  const updatedStaff = await adminAgent
    .patch(`/api/users/${createdStaff.body.user._id}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Invited Staff Updated" });
  assert.equal(updatedStaff.status, 200, updatedStaff.text);
  assert.equal(updatedStaff.body.user.name, "Invited Staff Updated");
  const invalidEmailUpdate = await adminAgent
    .patch(`/api/users/${createdStaff.body.user._id}`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ email: "invited@example.test" });
  assert.equal(invalidEmailUpdate.status, 400, invalidEmailUpdate.text);

  const staffInvite = await adminAgent
    .post(`/api/users/${createdStaff.body.user._id}/setup-invite`)
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(staffInvite.status, 200, staffInvite.text);
  assert.equal(staffInvite.body.user.role, "staff");
  const setupToken = new URL(staffInvite.body.setupUrl).searchParams.get("token");
  const weakPasswordSetup = await request(app)
    .post("/api/auth/setup-password")
    .set("Origin", CLIENT_ORIGIN)
    .send({ token: setupToken, password: "Anewsecurepassword456" });
  assert.equal(weakPasswordSetup.status, 400, weakPasswordSetup.text);

  const passwordSetup = await request(app)
    .post("/api/auth/setup-password")
    .set("Origin", CLIENT_ORIGIN)
    .send({ token: setupToken, password: "A-new-secure-password-456" });
  assert.equal(passwordSetup.status, 200, passwordSetup.text);
  assert.equal(
    (await request(app)
      .post("/api/auth/setup-password")
      .set("Origin", CLIENT_ORIGIN)
      .send({ token: setupToken, password: "Another-secure-password-789" })).status,
    400
  );

  const initialAdminAgent = await request.agent(app);
  await signIn(initialAdminAgent, initialAdmin.email);
  const initialAdminCreationAttempt = await initialAdminAgent
    .post("/api/users/admins")
    .set("Origin", CLIENT_ORIGIN)
    .send({ name: "Blocked Admin", email: "blocked-admin@example.test" });
  assert.equal(initialAdminCreationAttempt.status, 404);
  assert.equal(
    (await initialAdminAgent
      .post(`/api/users/${regularAdmin._id}/setup-invite`)
      .set("Origin", CLIENT_ORIGIN)).status,
    404
  );
  assert.equal(
    (await initialAdminAgent
      .patch(`/api/users/${regularAdmin._id}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ name: "Should not update Admin" })).status,
    404
  );

  const expiredAgent = request.agent(app);
  const expiredLogin = await signIn(expiredAgent, regularAdmin.email);
  const sessionCookie = expiredLogin.headers["set-cookie"]
    .find((cookie) => cookie.startsWith("brewstock.sid="));
  assert.ok(sessionCookie);
  const signedSessionId = decodeURIComponent(sessionCookie.split(";", 1)[0].slice("brewstock.sid=".length));
  const sessionId = signedSessionId.slice(2, signedSessionId.lastIndexOf("."));
  const sessionExpiryUpdate = await mongoose.connection.collection("test_sessions")
    .updateOne({ _id: sessionId }, { $set: { expires: new Date(Date.now() - 60_000) } });
  assert.equal(sessionExpiryUpdate.matchedCount, 1);
  assert.equal((await expiredAgent.get("/api/items")).status, 401);

  const deactivateStaff = await adminAgent
    .patch(`/api/users/${staff._id}/status`)
    .set("Origin", CLIENT_ORIGIN)
    .send({ isActive: false });
  assert.equal(deactivateStaff.status, 200, deactivateStaff.text);
  assert.equal((await staffAgent.get("/api/items")).status, 401);

  const userState = await User.findById(staff._id);
  assert.equal(userState.isActive, false);
  assert.equal(await User.countDocuments({ role: "admin" }), 2);
  assert.equal(await InventoryItem.countDocuments(), 0);
  assert.equal(await Supplier.countDocuments(), 0);

  const logoutResponse = await adminAgent
    .post("/api/auth/logout")
    .set("Origin", CLIENT_ORIGIN);
  assert.equal(logoutResponse.status, 200, logoutResponse.text);
  const adminLogoutLog = await ActivityLog.findOne({
    userId: regularAdmin._id,
    action: "logout",
  });
  assert.equal(adminLogoutLog.username, regularAdmin.name);
  assert.equal((await adminAgent.get("/api/activity-logs")).status, 401);
});
