let products = [];
let cart = JSON.parse(localStorage.getItem("swappyCart") || "[]");

const productGrid = document.querySelector("#productGrid");
const cartDrawer = document.querySelector("#cartDrawer");
const overlay = document.querySelector("#overlay");
const cartItems = document.querySelector("#cartItems");
const cartCount = document.querySelector("#cartCount");
const cartTotal = document.querySelector("#cartTotal");
const productDialog = document.querySelector("#productDialog");

const formatPeso = (amount) => `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function loadProducts(category = "All", search = "") {
  const params = new URLSearchParams();
  if (category !== "All") params.set("category", category);
  if (search) params.set("search", search);
  const response = await fetch(`/api/products?${params}`);
  products = await response.json();
  renderProducts();
}

function renderProducts() {
  productGrid.innerHTML = products.length ? products.map((product) => `
    <article class="product-card">
      <div class="product-image" style="background:${product.accent}">
        <img src="${product.image}" alt="${product.name}" loading="lazy" />
        <span class="product-badge">${product.badge}</span>
        <button class="quick-add" data-add="${product.id}" aria-label="Add ${product.name} to cart">+</button>
      </div>
      <div class="product-info">
        <div class="product-meta"><span>${product.category}</span><span>★ ${product.rating}</span></div>
        <h3><button style="border:0;background:none;padding:0;font:inherit" data-view="${product.id}">${product.name}</button></h3>
        <div class="product-bottom"><strong>${formatPeso(product.price)}</strong><span>Age ${product.age}</span></div>
      </div>
    </article>`).join("") : '<p style="grid-column:1/-1;text-align:center;padding:60px">No toys found. Try another search!</p>';
}

function saveCart() {
  localStorage.setItem("swappyCart", JSON.stringify(cart));
  renderCart();
}

function addToCart(id) {
  const product = products.find((item) => item.id === Number(id));
  if (!product) return;
  const existing = cart.find((item) => item.id === product.id);
  if (existing) existing.quantity += 1;
  else cart.push({ id: product.id, name: product.name, price: product.price, image: product.image, quantity: 1 });
  saveCart();
  openCart();
}

function renderCart() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  cartCount.textContent = count;
  cartTotal.textContent = formatPeso(total);
  cartItems.innerHTML = cart.length ? cart.map((item) => `
    <div class="cart-item">
      <img src="${item.image}" alt="" />
      <div><h4>${item.name}</h4><div class="quantity"><button data-decrease="${item.id}" aria-label="Decrease quantity">−</button><span>${item.quantity}</span><button data-increase="${item.id}" aria-label="Increase quantity">+</button></div></div>
      <div><strong>${formatPeso(item.price * item.quantity)}</strong><br><button class="remove-item" data-remove="${item.id}" aria-label="Remove item">Remove</button></div>
    </div>`).join("") : '<div class="cart-empty"><div style="font-size:50px">🧸</div><p>Your cart is ready for an adventure.</p></div>';
}

function openCart() { cartDrawer.classList.add("open"); overlay.classList.add("open"); cartDrawer.setAttribute("aria-hidden", "false"); }
function closeCart() { cartDrawer.classList.remove("open"); overlay.classList.remove("open"); cartDrawer.setAttribute("aria-hidden", "true"); }

productGrid.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  const viewButton = event.target.closest("[data-view]");
  if (addButton) addToCart(addButton.dataset.add);
  if (viewButton) {
    const product = products.find((item) => item.id === Number(viewButton.dataset.view));
    document.querySelector("#dialogContent").innerHTML = `<div class="dialog-layout"><img src="${product.image}" alt="${product.name}"><div class="dialog-details"><p class="eyebrow"><span></span>${product.category}</p><h2>${product.name}</h2><p>${product.description}</p><p><strong>Age:</strong> ${product.age} &nbsp; <strong>Rating:</strong> ★ ${product.rating}</p><strong style="font-size:24px">${formatPeso(product.price)}</strong><button class="primary-button" data-dialog-add="${product.id}">Add to cart <span>→</span></button></div></div>`;
    productDialog.showModal();
  }
});

document.querySelector("#dialogContent").addEventListener("click", (event) => {
  const button = event.target.closest("[data-dialog-add]");
  if (button) { addToCart(button.dataset.dialogAdd); productDialog.close(); }
});

cartItems.addEventListener("click", (event) => {
  const id = Number(event.target.dataset.increase || event.target.dataset.decrease || event.target.dataset.remove);
  if (!id) return;
  const item = cart.find((entry) => entry.id === id);
  if (event.target.dataset.increase) item.quantity += 1;
  if (event.target.dataset.decrease) item.quantity -= 1;
  if (event.target.dataset.remove) cart = cart.filter((entry) => entry.id !== id);
  cart = cart.filter((entry) => entry.quantity > 0);
  saveCart();
});

document.querySelector("#filterPills").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  document.querySelectorAll("#filterPills button").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  loadProducts(button.dataset.category, document.querySelector("#searchInput").value);
});

document.querySelectorAll(".category-card").forEach((card) => card.addEventListener("click", () => {
  const category = card.dataset.category;
  document.querySelectorAll("#filterPills button").forEach((item) => item.classList.toggle("active", item.dataset.category === category));
  loadProducts(category);
  document.querySelector("#shop").scrollIntoView();
}));

document.querySelector("#searchToggle").addEventListener("click", () => document.querySelector("#searchBar").classList.toggle("open"));
document.querySelector("#searchClose").addEventListener("click", () => document.querySelector("#searchBar").classList.remove("open"));
document.querySelector("#searchInput").addEventListener("input", (event) => loadProducts("All", event.target.value));
document.querySelector("#cartOpen").addEventListener("click", openCart);
document.querySelector("#cartClose").addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);
document.querySelector("#dialogClose").addEventListener("click", () => productDialog.close());
document.querySelector("#closeAnnouncement").addEventListener("click", (event) => event.target.parentElement.remove());

document.querySelector("#checkoutButton").addEventListener("click", () => {
  if (!cart.length) return;
  closeCart();
  document.querySelector("#checkoutContent").innerHTML = `<p class="eyebrow"><span></span>Almost yours</p><h2>Checkout</h2><p>Demo checkout — no payment will be charged.</p><form class="checkout-form" id="checkoutForm"><input name="name" placeholder="Full name" required><input name="email" type="email" placeholder="Email address" required><input name="address" placeholder="Shipping address" required><strong>Order total: ${formatPeso(cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}</strong><button class="primary-button" type="submit">Place demo order <span>→</span></button></form>`;
  document.querySelector("#checkoutDialog").showModal();
});

document.querySelector("#checkoutClose").addEventListener("click", () => document.querySelector("#checkoutDialog").close());
document.querySelector("#checkoutDialog").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);
  const response = await fetch("/api/orders", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ customer:Object.fromEntries(formData), items:cart }) });
  const result = await response.json();
  if (!response.ok) return alert(result.error);
  cart = []; saveCart();
  document.querySelector("#checkoutContent").innerHTML = `<div style="text-align:center;padding:30px"><div style="font-size:70px">🎉</div><h2>Order received!</h2><p>Thanks for playing with us. Your demo order number is:</p><strong>${result.order.id}</strong></div>`;
});

document.querySelector("#newsletterForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.querySelector("#email").value;
  const response = await fetch("/api/newsletter", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({email}) });
  const result = await response.json();
  document.querySelector("#newsletterMessage").textContent = result.message || result.error;
  if (response.ok) event.target.reset();
});

renderCart();
loadProducts();
