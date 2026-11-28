require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "store.json");

const FEATURED_PRODUCTS = [
  { id: 1, name: "Golden Astronaut", category: "STEM", price: 899.00, rating: 5.0, badge: "Legendary", rarity: "LEGENDARY", age: "8+", description: "A rare illuminated astronaut explorer with premium parts and mission controls.", image: "https://images.unsplash.com/photo-1535378917042-10a22c95931a?auto=format&fit=crop&w=900&q=88", accent: "#ffc84a" },
  { id: 2, name: "Neon Dragon Rex", category: "Collector", price: 749.50, rating: 4.9, badge: "Ultra rare", rarity: "ULTRA RARE", age: "10+", description: "A highly detailed collector dragon with articulated wings and glowing details.", image: "https://images.unsplash.com/photo-1558060370-d8cc9a4db81c?auto=format&fit=crop&w=900&q=88", accent: "#ff7359" },
  { id: 3, name: "Crystal Castle", category: "Creative", price: 649.00, rating: 4.9, badge: "Collector", rarity: "EPIC", age: "6+", description: "A magical buildable castle with crystal towers and exclusive pieces.", image: "https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&w=900&q=88", accent: "#9d92ed" },
  { id: 4, name: "Orbit Rover", category: "STEM", price: 499.90, rating: 4.8, badge: "Top value", rarity: "RARE", age: "7+", description: "A programmable rover built for coding missions and backyard exploration.", image: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=900&q=88", accent: "#75cdb6" },
  { id: 5, name: "Royal Tiger Plush", category: "Plush", price: 389.90, rating: 4.8, badge: "Premium plush", rarity: "EPIC", age: "0+", description: "A super-soft limited royal tiger companion with embroidered details.", image: "https://images.unsplash.com/photo-1559454403-b8fb88521f11?auto=format&fit=crop&w=900&q=88", accent: "#ff8f70" },
  { id: 6, name: "Galaxy Speedster", category: "Outdoor", price: 579.50, rating: 4.7, badge: "Fastest", rarity: "RARE", age: "8+", description: "An aerodynamic remote explorer with galaxy-inspired finishes.", image: "https://images.unsplash.com/photo-1472162072942-cd5147eb3902?auto=format&fit=crop&w=900&q=88", accent: "#73d2de" },
  { id: 7, name: "Master Builder Vault", category: "Creative", price: 429.90, rating: 4.9, badge: "Limited edition", rarity: "EPIC", age: "9+", description: "A premium construction vault with hundreds of collector-grade pieces.", image: "https://images.unsplash.com/photo-1587654780291-39c9404d746b?auto=format&fit=crop&w=900&q=88", accent: "#ffc84a" },
  { id: 8, name: "Starlight Unicorn", category: "Plush", price: 319.90, rating: 4.7, badge: "Fan favorite", rarity: "RARE", age: "3+", description: "A dreamy starlight unicorn with a soft mane and collectible crown.", image: "https://images.unsplash.com/photo-1553451194-58d6c0f2b5cb?auto=format&fit=crop&w=900&q=88", accent: "#d6a4ff" }
];

function catalogProduct(id) {
  return FEATURED_PRODUCTS.find((product) => product.id === Number(id));
}

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' https://www.velo-build.dev",
  "connect-src 'self' https://www.velo-build.dev",
  "img-src 'self' data: https:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join("; ");

app.use((req, res, next) => {
  res.setHeader("Content-Security-Policy", contentSecurityPolicy);
  next();
});

let velo = null;
let VeloClass = null;
const SESSION_SECRET = process.env.PAYMENT_SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const VELO_ASSET = process.env.VELO_ASSET || "XLM";

function readData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function normalizeAmount(amount) {
  return Number(amount).toFixed(2);
}

async function initializeVelo() {
  if (velo) return velo;
  if (!process.env.VELO_API_KEY) return null;
  const { Velo } = await import("@carts1024/velo-sdk");
  VeloClass = Velo;
  velo = new Velo({
    apiKey: process.env.VELO_API_KEY,
    ...(process.env.VELO_BASE_URL ? { baseUrl: process.env.VELO_BASE_URL } : {}),
    environment: process.env.VELO_ENVIRONMENT === "production" ? "production" : "testnet",
    timeoutMs: 30000,
    maxRetries: 2
  });
  return velo;
}

function sign(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");
}

function getSession(req, res) {
  const cookie = (req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith("swappy_session="));
  let sessionId = null;

  if (cookie) {
    const value = cookie.slice("swappy_session=".length);
    const separator = value.lastIndexOf(".");
    if (separator > 0) {
      const id = value.slice(0, separator);
      const signature = value.slice(separator + 1);
      const expected = sign(id);
      if (signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
        sessionId = id;
      }
    }
  }

  if (!sessionId) {
    sessionId = crypto.randomBytes(24).toString("base64url");
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.setHeader("Set-Cookie", `swappy_session=${sessionId}.${sign(sessionId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
  }
  return sessionId;
}

function requireSession(req, res, next) {
  req.sessionId = getSession(req, res);
  next();
}

function publicOrigin(req) {
  if (process.env.PUBLIC_ORIGIN) {
    try {
      return new URL(process.env.PUBLIC_ORIGIN).origin;
    } catch {
      return null;
    }
  }
  const origin = req.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin;
    } catch {
      return null;
    }
  }
  return req.protocol && req.get("host") ? `${req.protocol}://${req.get("host")}` : null;
}

function findAttempt(data, attemptId, sessionId) {
  return (data.paymentAttempts || []).find((attempt) => attempt.id === attemptId && attempt.ownerSessionId === sessionId);
}

function calculateEstimate(selectedProduct, condition, quality) {
  const baseEstimate = selectedProduct.price * 0.42;
  const qualityFactor = 0.7 + (Math.min(100, Math.max(40, Number(quality || 75))) / 100) * 0.45;
  const conditionFactor = condition === "brandnew" ? 1.12 : 0.92;
  return Math.max(300, Math.round((baseEstimate * qualityFactor * conditionFactor) / 10) * 10);
}

// Raw bytes are verified before JSON parsing.
app.post("/api/velo/webhook", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
  try {
    if (!process.env.VELO_WEBHOOK_SECRET) {
      return res.status(503).json({ error: "Webhook verification is not configured." });
    }
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({ error: "Invalid webhook body." });
    }

    await initializeVelo();
    if (!VeloClass) {
      return res.status(503).json({ error: "Velo SDK is not configured." });
    }

    const rawBody = req.body.toString("utf8");
    const event = await VeloClass.webhooks.verify({
      payload: rawBody,
      signature: req.get("x-velo-signature") || null,
      secret: process.env.VELO_WEBHOOK_SECRET
    });

    if (event.type !== "payment.succeeded") {
      return res.status(200).json({ received: true });
    }

    const data = readData();
    data.paymentDeliveries = data.paymentDeliveries || [];
    data.paymentAttempts = data.paymentAttempts || [];
    data.swaps = data.swaps || [];

    const deliveryId = req.get("x-velo-delivery") || event.id;
    if (data.paymentDeliveries.some((delivery) => delivery.id === deliveryId)) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    const intentId = event.paymentIntent.id;
    const attempt = data.paymentAttempts.find((entry) => entry.paymentIntentId === intentId);
    if (!attempt) {
      data.paymentDeliveries.push({ id: deliveryId, eventId: event.id, paymentIntentId: intentId, result: "unknown_intent", receivedAt: new Date().toISOString() });
      writeData(data);
      return res.status(200).json({ received: true, ignored: "unknown_payment_intent" });
    }

    if (process.env.VELO_PROJECT_ID && event.project?.id !== process.env.VELO_PROJECT_ID) {
      return res.status(200).json({ received: true, ignored: "project_mismatch" });
    }

    const amountMatches = normalizeAmount(event.paymentIntent.amount) === attempt.normalizedRequest.amount;
    const assetMatches = String(event.paymentIntent.asset).toUpperCase() === attempt.normalizedRequest.asset.toUpperCase();
    if (!amountMatches || !assetMatches) {
      return res.status(200).json({ received: true, ignored: "payment_mismatch" });
    }

    attempt.status = "paid";
    attempt.paidAt = new Date().toISOString();
    attempt.ledgerHash = event.paymentIntent.txHash || null;
    data.paymentDeliveries.push({ id: deliveryId, eventId: event.id, paymentIntentId: intentId, result: "fulfilled", receivedAt: new Date().toISOString() });

    if (!data.swaps.some((swap) => swap.paymentIntentId === intentId)) {
      data.swaps.push({
        id: `SWAP-${Date.now()}`,
        paymentIntentId: intentId,
        network: "Stellar Testnet",
        status: "fulfilled",
        toyOffered: attempt.toyOffered,
        toyRequested: attempt.toyRequested,
        payment: attempt.normalizedRequest.amount,
        asset: attempt.normalizedRequest.asset,
        ledgerHash: event.paymentIntent.txHash || null,
        createdAt: attempt.createdAt,
        fulfilledAt: new Date().toISOString()
      });
    }

    writeData(data);
    return res.status(200).json({ received: true });
  } catch (error) {
    return res.status(400).json({ error: "Invalid or unverifiable webhook." });
  }
});

app.use(express.json({ limit: "1mb" }));
app.use(requireSession);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "swap.html"));
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", (req, res) => {
  const { category, search } = req.query;
  let products = FEATURED_PRODUCTS;
  if (category === "Legendary") {
    products = products.filter((product) => ["LEGENDARY", "ULTRA RARE", "EPIC"].includes(product.rarity));
  } else if (category && category !== "All") {
    products = products.filter((product) => product.category === category);
  }
  if (search) {
    const needle = search.toLowerCase();
    products = products.filter((product) => `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(needle));
  }
  res.json(products);
});

app.post("/api/orders", (req, res) => {
  const data = readData();
  const { customer, items } = req.body;
  if (!customer?.name || !customer?.email || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Customer and cart items are required." });
  }

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const order = { id: `ST-${Date.now()}`, customer, items, total, createdAt: new Date().toISOString() };
  data.orders.push(order);
  writeData(data);
  res.status(201).json({ message: "Order received!", order });
});

app.post("/api/newsletter", (req, res) => {
  const data = readData();
  const email = req.body.email?.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email || "")) return res.status(400).json({ error: "Enter a valid email address." });
  if (!data.subscribers.includes(email)) data.subscribers.push(email);
  writeData(data);
  res.json({ message: "You're on the fun list!" });
});

app.post("/api/estimate", (req, res) => {
  const { toyName, condition, quality, selectedProductId } = req.body;
  if (!toyName?.trim()) return res.status(400).json({ error: "Please enter your toy name." });

  const selectedProduct = catalogProduct(selectedProductId);
  if (!selectedProduct) return res.status(400).json({ error: "Choose a valid toy." });

  const estimate = calculateEstimate(selectedProduct, condition, quality);
  res.json({ estimate, selectedProduct: { id: selectedProduct.id, name: selectedProduct.name, price: selectedProduct.price }, confidence: "Demo estimate — final value is confirmed after review" });
});

app.post("/api/swap/payment-attempt", async (req, res) => {
  const { attemptId, toyName, condition, quality, selectedProductId } = req.body;
  if (!toyName?.trim()) return res.status(400).json({ error: "Please enter your toy name." });

  const data = readData();
  const selectedProduct = catalogProduct(selectedProductId);
  if (!selectedProduct) return res.status(400).json({ error: "Choose a valid toy." });

  const estimatedValue = calculateEstimate(selectedProduct, condition, quality);
  const difference = Number((selectedProduct.price - estimatedValue).toFixed(2));
  if (difference <= 0) {
    return res.status(200).json({ mode: "credit", estimatedValue, credit: Math.abs(difference), paymentIntent: null });
  }

  await initializeVelo();
  if (!velo) return res.status(503).json({ error: "Velo payment configuration is missing." });

  data.paymentAttempts = data.paymentAttempts || [];
  let attempt = attemptId ? data.paymentAttempts.find((entry) => entry.id === attemptId && entry.ownerSessionId === req.sessionId) : null;
  if (!attempt) {
    attempt = {
      id: `attempt-${crypto.randomUUID()}`,
      ownerSessionId: req.sessionId,
      idempotencyKey: `swap-${crypto.randomUUID()}`,
      status: "created",
      normalizedRequest: null,
      toyOffered: { name: toyName.trim(), condition, quality: Number(quality || 75), estimatedValue },
      toyRequested: { id: selectedProduct.id, name: selectedProduct.name, price: selectedProduct.price },
      createdAt: new Date().toISOString()
    };
    data.paymentAttempts.push(attempt);
  }

  const origin = publicOrigin(req);
  if (!origin) return res.status(400).json({ error: "A valid application origin is required for checkout redirects." });

  const normalizedRequest = {
    amount: normalizeAmount(difference),
    asset: VELO_ASSET,
    description: `Swappy Toys swap: ${toyName.trim()} for ${selectedProduct.name}`,
    successUrl: `${origin}/swap-success.html?attempt=${encodeURIComponent(attempt.id)}`,
    cancelUrl: `${origin}/swap-cancel.html?attempt=${encodeURIComponent(attempt.id)}`,
    anchor: "inhouse"
  };

  if (attempt.normalizedRequest && JSON.stringify(attempt.normalizedRequest) !== JSON.stringify(normalizedRequest)) {
    return res.status(409).json({ error: "Attempt inputs changed. Reconcile this attempt instead of creating a second payment." });
  }

  attempt.normalizedRequest = normalizedRequest;
  writeData(data);

  try {
    if (!attempt.paymentIntentId) {
      const intent = await velo.checkout.sessions.create({
        amount: normalizedRequest.amount,
        asset: normalizedRequest.asset,
        description: normalizedRequest.description,
        successUrl: normalizedRequest.successUrl,
        cancelUrl: normalizedRequest.cancelUrl,
        anchor: "inhouse"
      }, { idempotencyKey: attempt.idempotencyKey, correlationId: attempt.id });

      const paymentIntentId = intent.paymentIntentId || intent.id;
      if (typeof paymentIntentId !== "string" || !paymentIntentId) {
        throw new Error("Velo returned a checkout session without a payment intent ID.");
      }

      attempt.paymentIntentId = paymentIntentId;
      attempt.status = intent.status || "created";
      attempt.expiresAt = intent.expiresAt || null;
      attempt.checkoutUrl = typeof intent.checkoutUrl === "string" && intent.checkoutUrl ? intent.checkoutUrl : null;
      writeData(data);
    }

    const saved = findAttempt(readData(), attempt.id, req.sessionId);
    return res.status(200).json({
      mode: "payment",
      attemptId: saved.id,
      paymentIntentId: saved.paymentIntentId,
      status: saved.status,
      checkoutUrl: saved.checkoutUrl || null,
      estimatedValue,
      difference: Number(normalizedRequest.amount)
    });
  } catch (error) {
    attempt.status = "failed";
    attempt.lastError = "Payment provider request failed; the provider response is intentionally not exposed.";
    writeData(data);
    return res.status(502).json({ error: "Payment provider request failed. Retry the same attempt." });
  }
});

app.get("/api/swap/payment-attempt/:attemptId", async (req, res) => {
  const data = readData();
  const attempt = findAttempt(data, req.params.attemptId, req.sessionId);
  if (!attempt) return res.status(404).json({ error: "Payment attempt not found." });

  await initializeVelo();
  if (!velo || !attempt.paymentIntentId) {
    return res.status(200).json({ attemptId: attempt.id, paymentIntentId: attempt.paymentIntentId || null, status: attempt.status || "created", checkoutUrl: attempt.checkoutUrl || null });
  }

  try {
    const intent = await velo.paymentIntents.retrieve(attempt.paymentIntentId);
    attempt.status = intent.status;
    attempt.expiresAt = intent.expiresAt;
    attempt.checkoutUrl = intent.checkoutUrl;
    if (intent.status === "paid") attempt.paidAt = attempt.paidAt || new Date().toISOString();
    writeData(data);
    return res.status(200).json({ attemptId: attempt.id, paymentIntentId: attempt.paymentIntentId, status: intent.status, checkoutUrl: intent.checkoutUrl || null });
  } catch (error) {
    return res.status(200).json({ attemptId: attempt.id, paymentIntentId: attempt.paymentIntentId, status: attempt.status || "pending", checkoutUrl: attempt.checkoutUrl || null, retrievalPending: true });
  }
});

app.post("/api/swap/bonus-credit", (req, res) => {
  const { attemptId, credit, selectedProductId, toyName, condition, quality } = req.body;
  const creditAmount = Number(credit);
  if (!Number.isFinite(creditAmount) || creditAmount < 0) return res.status(400).json({ error: "Invalid bonus credit amount." });

  const data = readData();
  const selectedProduct = catalogProduct(selectedProductId);
  if (!selectedProduct || !toyName?.trim()) return res.status(400).json({ error: "Invalid swap details." });

  data.paymentAttempts = data.paymentAttempts || [];
  data.swaps = data.swaps || [];
  let attempt = attemptId ? data.paymentAttempts.find((entry) => entry.id === attemptId && entry.ownerSessionId === req.sessionId) : null;
  if (!attempt) {
    attempt = {
      id: `attempt-${crypto.randomUUID()}`,
      ownerSessionId: req.sessionId,
      idempotencyKey: `credit-${crypto.randomUUID()}`,
      status: "paid",
      normalizedRequest: { amount: "0.00", asset: VELO_ASSET, anchor: "inhouse" },
      toyOffered: { name: toyName.trim(), condition, quality: Number(quality || 75) },
      toyRequested: { id: selectedProduct.id, name: selectedProduct.name, price: selectedProduct.price },
      createdAt: new Date().toISOString(),
      paidAt: new Date().toISOString()
    };
    data.paymentAttempts.push(attempt);
  }

  if (!data.swaps.some((swap) => swap.paymentAttemptId === attempt.id)) {
    data.swaps.push({
      id: `SWAP-${Date.now()}`,
      paymentAttemptId: attempt.id,
      network: "Swappy Bonus Credit",
      status: "fulfilled",
      toyOffered: attempt.toyOffered,
      toyRequested: attempt.toyRequested,
      payment: "0.00",
      credit: creditAmount,
      fulfilledAt: new Date().toISOString()
    });
  }
  writeData(data);
  res.status(201).json({ mode: "credit", attemptId: attempt.id, credit: creditAmount });
});

app.post("/api/swaps", (req, res) => {
  res.status(410).json({ error: "Direct demo swap recording is disabled. Use a server-owned payment attempt or bonus-credit route." });
});

app.listen(PORT, () => {
  const prerequisites = [
    ["VELO_API_KEY", process.env.VELO_API_KEY],
    ["VELO_BASE_URL", process.env.VELO_BASE_URL],
    ["VELO_WEBHOOK_SECRET", process.env.VELO_WEBHOOK_SECRET],
    ["VELO_ASSET (defaults to XLM)", VELO_ASSET],
    ["PUBLIC_ORIGIN", process.env.PUBLIC_ORIGIN]
  ].filter(([, value]) => !value).map(([name]) => name);
  console.log(`Swappy Toys is running at http://localhost:${PORT}`);
  if (prerequisites.length > 0) {
    console.warn("Missing environment variables:", prerequisites.join(", "));
    console.log("Ensure all required variables are set before using the application features.");
  }
});
