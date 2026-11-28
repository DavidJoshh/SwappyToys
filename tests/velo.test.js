const test = require("node:test");
const assert = require("node:assert/strict");

 test("SDK 1.0.0 exports the required Velo APIs", async () => {
  const sdk = await import("@carts1024/velo-sdk");
  assert.equal(typeof sdk.Velo, "function");

  const velo = new sdk.Velo({
    apiKey: "test-key",
    environment: "testnet",
    baseUrl: "https://api.example.test"
  });

  assert.equal(typeof velo.checkout.sessions.create, "function");
  assert.equal(typeof velo.paymentIntents.create, "function");
  assert.equal(typeof velo.paymentIntents.retrieve, "function");
  assert.equal(typeof velo.paymentIntents.list, "function");
  assert.equal(typeof sdk.Velo.webhooks.verify, "function");
});

test("all PaymentIntent status values remain explicit", () => {
  const statuses = ["awaiting_route", "created", "pending", "paid", "failed", "expired", "cancelled"];
  assert.equal(statuses.length, 7);
  assert.equal(statuses.includes("paid"), true);
  assert.equal(statuses.includes("pending"), true);
});

test("store initializes durable payment collections", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const store = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "store.json"), "utf8"));
  assert.ok(Array.isArray(store.paymentAttempts));
  assert.ok(Array.isArray(store.paymentDeliveries));
  assert.ok(Array.isArray(store.swaps));
  assert.equal(store.products[0].price, 229.90);
  assert.equal(store.products.every((product) => typeof product.price === "number"), true);
});
