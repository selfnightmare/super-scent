"use strict";

const siteHeader = document.querySelector(".site-header");

function updateHeaderOnScroll() {
    if (!siteHeader) return;
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
}

window.addEventListener("scroll", updateHeaderOnScroll, { passive: true });
updateHeaderOnScroll();

const CART_STORAGE_KEY = "super-scent-cart-v1";
const ORDERS_STORAGE_KEY = "super-scent-orders-v1";
const MAX_QUANTITY = 99;

const cartDialog = document.getElementById("cart-dialog");
const cartList = document.getElementById("cart-items");
const cartCount = document.getElementById("cart-count");
const cartEmpty = document.getElementById("cart-empty");
const cartTotals = document.getElementById("cart-totals");
const cartSubtotal = document.getElementById("cart-subtotal");
const cartTotal = document.getElementById("cart-total");
const checkoutTotal = document.getElementById("checkout-total");
const checkoutButton = document.getElementById("checkout-button");
const cartView = document.getElementById("cart-view");
const checkoutView = document.getElementById("checkout-view");
const orderSuccess = document.getElementById("order-success");
const cartMessage = document.getElementById("cart-message");
const checkoutMessage = document.getElementById("checkout-message");
const appStatus = document.getElementById("app-status");
const checkoutForm = document.getElementById("checkout-form");

const currency = new Intl.NumberFormat("ru-KZ", {
    style: "currency",
    currency: "KZT",
    maximumFractionDigits: 0
});

const products = new Map(
    Array.from(document.querySelectorAll(".product-card")).map((card) => {
        const id = card.dataset.productId;
        const select = card.querySelector(".product-size");
        const prices = new Map(
            Array.from(select.options).map((option) => [
                Number(option.value),
                Number(option.dataset.price)
            ])
        );

        return [id, {
            id,
            name: card.querySelector("h3").textContent.trim(),
            image: card.querySelector("img").src,
            prices
        }];
    })
);

let storageAvailable = true;
let cart = loadCart();

function formatPrice(amount) {
    return currency.format(amount);
}

async function loadCurrentUser() {
    const container = document.getElementById("auth-actions");
    if (!container) return;

    try {
        const response = await fetch("/api/auth/me", { credentials: "same-origin" });
        if (!response.ok) return;
        const data = await response.json();
        if (!data.user) return;

        container.replaceChildren();
        const label = document.createElement("span");
        label.className = "auth-user";
        label.textContent = data.user.name;

        const logout = document.createElement("button");
        logout.type = "button";
        logout.className = "btn btn-outline auth-link";
        logout.textContent = "Выйти";
        logout.addEventListener("click", async () => {
            await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
            window.location.reload();
        });

        container.append(label, logout);
    } catch (error) {
        console.warn("Сервер авторизации недоступен:", error);
    }
}

function getProductWord(count) {
    const lastTwoDigits = count % 100;
    const lastDigit = count % 10;

    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
        return "товаров";
    }
    if (lastDigit === 1) {
        return "товар";
    }
    if (lastDigit >= 2 && lastDigit <= 4) {
        return "товара";
    }
    return "товаров";
}

function setAppStatus(message, isError) {
    appStatus.textContent = message;
    appStatus.classList.toggle("is-error", Boolean(isError));
}

function setCartMessage(message, isError) {
    cartMessage.textContent = message;
    cartMessage.classList.toggle("is-error", Boolean(isError));
}

function setCheckoutMessage(message, isError) {
    checkoutMessage.textContent = message;
    checkoutMessage.classList.toggle("is-error", Boolean(isError));
}

function loadCart() {
    try {
        const savedCart = localStorage.getItem(CART_STORAGE_KEY);
        if (savedCart === null) {
            return [];
        }

        const parsedCart = JSON.parse(savedCart);
        if (!Array.isArray(parsedCart)) {
            throw new TypeError("Сохранённая корзина имеет неверный формат.");
        }

        return parsedCart.map((item) => {
            const product = products.get(item.id);
            const size = Number(item.size);
            const quantity = Number(item.quantity);
            const price = product?.prices.get(size);

            if (!product || !price || item.price !== price ||
                !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
                throw new TypeError("В сохранённой корзине обнаружены некорректные данные.");
            }

            return {
                id: product.id,
                name: product.name,
                image: product.image,
                size,
                price,
                quantity
            };
        });
    } catch (error) {
        storageAvailable = false;
        console.error("Не удалось восстановить корзину:", error);
        setAppStatus("Не удалось восстановить корзину из браузера. Добавьте товары заново; заказ не отправляется магазину.", true);
        return [];
    }
}

function saveCart() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        storageAvailable = true;
        return true;
    } catch (error) {
        storageAvailable = false;
        console.error("Не удалось сохранить корзину:", error);
        setAppStatus("Браузер не смог сохранить корзину. Она будет доступна только до закрытия этой страницы.", true);
        return false;
    }
}

function getCartQuantity() {
    return cart.reduce((total, item) => total + item.quantity, 0);
}

function getCartTotal() {
    return cart.reduce((total, item) => total + item.price * item.quantity, 0);
}

function createCartItem(item) {
    const listItem = document.createElement("li");
    listItem.className = "cart-item";
    listItem.dataset.key = `${item.id}:${item.size}`;

    const image = document.createElement("img");
    image.className = "cart-item-image";
    image.src = item.image;
    image.alt = "";
    image.loading = "lazy";

    const details = document.createElement("div");
    details.className = "cart-item-details";

    const name = document.createElement("strong");
    name.textContent = item.name;

    const size = document.createElement("span");
    size.textContent = `${item.size} мл · ${formatPrice(item.price)} за шт.`;

    const controls = document.createElement("div");
    controls.className = "cart-item-controls";
    controls.setAttribute("aria-label", `Количество ${item.name}, ${item.size} мл`);

    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.className = "quantity-button";
    decrease.dataset.action = "decrease";
    decrease.setAttribute("aria-label", `Уменьшить количество ${item.name}`);
    decrease.textContent = "−";

    const quantity = document.createElement("output");
    quantity.className = "cart-item-quantity";
    quantity.textContent = String(item.quantity);
    quantity.setAttribute("aria-label", "Количество");

    const increase = document.createElement("button");
    increase.type = "button";
    increase.className = "quantity-button";
    increase.dataset.action = "increase";
    increase.setAttribute("aria-label", `Увеличить количество ${item.name}`);
    increase.textContent = "+";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-item";
    remove.dataset.action = "remove";
    remove.setAttribute("aria-label", `Удалить ${item.name} из корзины`);
    remove.textContent = "Удалить";

    details.append(name, size, controls);
    controls.append(decrease, quantity, increase, remove);
    listItem.append(image, details);
    return listItem;
}

function renderCart() {
    const quantity = getCartQuantity();
    const total = getCartTotal();

    cartCount.textContent = String(quantity);
    cartCount.setAttribute("aria-label", `${quantity} ${getProductWord(quantity)} в корзине`);
    cartList.replaceChildren(...cart.map(createCartItem));
    cartEmpty.hidden = cart.length > 0;
    cartTotals.hidden = cart.length === 0;
    checkoutButton.disabled = cart.length === 0;
    cartSubtotal.textContent = formatPrice(total);
    cartTotal.textContent = formatPrice(total);
    checkoutTotal.textContent = formatPrice(total);
}

function updateProductPrice(card) {
    const product = products.get(card.dataset.productId);
    const size = Number(card.querySelector(".product-size").value);
    const price = product?.prices.get(size);
    const priceLabel = card.querySelector(".product-current-price");

    if (!price) {
        priceLabel.textContent = "Цена недоступна";
        setAppStatus("Не удалось определить цену выбранного объёма.", true);
        return;
    }

    priceLabel.textContent = formatPrice(price);
}

function openCart() {
    cartView.hidden = false;
    checkoutView.hidden = true;
    orderSuccess.hidden = true;
    setCartMessage("", false);
    renderCart();
    if (!cartDialog.open) {
        cartDialog.showModal();
    }
}

function closeCart() {
    cartDialog.close();
}

function addProduct(button) {
    const card = button.closest(".product-card");
    const product = products.get(card.dataset.productId);
    const size = Number(card.querySelector(".product-size").value);
    const price = product.prices.get(size);

    if (!price) {
        setAppStatus("Не удалось определить цену выбранного объёма. Обновите страницу и попробуйте ещё раз.", true);
        return;
    }

    const existingItem = cart.find((item) => item.id === product.id && item.size === size);
    if (existingItem && existingItem.quantity >= MAX_QUANTITY) {
        setAppStatus(`В корзине уже максимальное количество: ${MAX_QUANTITY} шт.`, true);
        return;
    }

    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            image: product.image,
            size,
            price,
            quantity: 1
        });
    }

    const saved = saveCart();
    renderCart();
    setAppStatus(
        saved
            ? `${product.name}, ${size} мл — добавлено в корзину.`
            : `${product.name}, ${size} мл — добавлено. Не удалось сохранить корзину после закрытия страницы.`,
        !saved
    );
}

function updateQuantity(listItem, action) {
    const [productId, sizeText] = listItem.dataset.key.split(":");
    const size = Number(sizeText);
    const item = cart.find((entry) => entry.id === productId && entry.size === size);
    if (!item) {
        setCartMessage("Не удалось найти выбранный товар. Обновите корзину.", true);
        return;
    }

    if (action === "remove") {
        cart = cart.filter((entry) => entry !== item);
    } else if (action === "increase" && item.quantity < MAX_QUANTITY) {
        item.quantity += 1;
    } else if (action === "decrease" && item.quantity > 1) {
        item.quantity -= 1;
    } else {
        return;
    }

    saveCart();
    renderCart();
    setCartMessage("", false);
}

function showCheckout() {
    if (cart.length === 0) {
        setCartMessage("Добавьте хотя бы один товар, чтобы оформить заказ.", true);
        return;
    }

    checkoutView.hidden = false;
    cartView.hidden = true;
    setCheckoutMessage("", false);
    document.getElementById("customer-name").focus();
}

function saveDemoOrder(order) {
    const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY);
    const orders = savedOrders === null ? [] : JSON.parse(savedOrders);
    if (!Array.isArray(orders)) {
        throw new TypeError("Сохранённые заказы имеют неверный формат.");
    }

    orders.push(order);
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

function getFormString(formData, name) {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : null;
}

function submitOrder(event) {
    event.preventDefault();
    setCheckoutMessage("", false);

    const phone = checkoutForm.elements.phone;
    const digitCount = phone.value.replace(/\D/g, "").length;
    phone.setCustomValidity(digitCount >= 7 ? "" : "Введите корректный номер телефона.");

    if (!checkoutForm.reportValidity()) {
        return;
    }

    if (cart.length === 0) {
        setCheckoutMessage("Корзина пуста. Вернитесь в каталог и добавьте товар.", true);
        return;
    }

    const formData = new FormData(checkoutForm);
    const name = getFormString(formData, "name");
    const customerPhone = getFormString(formData, "phone");
    const email = getFormString(formData, "email");
    const city = getFormString(formData, "city");
    const address = getFormString(formData, "address-line1");
    const comment = getFormString(formData, "comment");
    const payment = getFormString(formData, "payment");

    if ([name, customerPhone, email, city, address, comment, payment].some((value) => value === null)) {
        setCheckoutMessage("Не удалось прочитать данные формы. Обновите страницу и заполните поля ещё раз.", true);
        return;
    }

    const orderNumber = `SS-${Date.now().toString(36).toUpperCase()}`;
    const order = {
        number: orderNumber,
        createdAt: new Date().toISOString(),
        customer: {
            name,
            phone: customerPhone,
            email
        },
        delivery: {
            country: "Казахстан",
            city,
            address,
            comment,
            cost: null
        },
        payment,
        items: cart.map((item) => ({ ...item })),
        total: getCartTotal(),
        mode: "demo"
    };

    try {
        saveDemoOrder(order);
    } catch (error) {
        console.error("Не удалось сохранить демо-заказ:", error);
        setCheckoutMessage("Не удалось сохранить заказ в браузере. Проверьте свободное место и настройки хранения, затем попробуйте снова.", true);
        return;
    }

    const paymentText = order.payment === "online-demo"
        ? "Онлайн-оплата (демо, без списания)"
        : "Оплата при получении";
    document.getElementById("order-confirmation").textContent =
        `Номер ${orderNumber}. Доставка: ${order.delivery.city}, ${order.delivery.address}. ` +
        `Сумма товаров: ${formatPrice(order.total)}; доставка уточняется. ${paymentText}.`;

    cart = [];
    const cartSaved = saveCart();
    renderCart();
    checkoutForm.reset();
    checkoutView.hidden = true;
    orderSuccess.hidden = false;

    if (!cartSaved) {
        document.querySelector("#order-success .demo-notice").textContent =
            "Заказ сохранён в браузере, но корзину не удалось очистить в хранилище. Магазин не получил заказ: это демо-версия без сервера.";
    }
}

document.querySelectorAll(".add-to-cart").forEach((button) => {
    button.addEventListener("click", () => addProduct(button));
});
document.querySelectorAll(".product-size").forEach((select) => {
    const card = select.closest(".product-card");
    select.addEventListener("change", () => updateProductPrice(card));
    updateProductPrice(card);
});

document.getElementById("open-cart").addEventListener("click", openCart);
document.querySelectorAll("[data-open-cart]").forEach((button) => {
    button.addEventListener("click", openCart);
});
document.getElementById("close-cart").addEventListener("click", closeCart);
document.querySelectorAll("[data-close-cart]").forEach((button) => {
    button.addEventListener("click", closeCart);
});
document.getElementById("checkout-button").addEventListener("click", showCheckout);
document.getElementById("back-to-cart").addEventListener("click", () => {
    checkoutView.hidden = true;
    cartView.hidden = false;
    setCheckoutMessage("", false);
});
document.getElementById("finish-order").addEventListener("click", closeCart);
cartList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    const listItem = button?.closest(".cart-item");
    if (button && listItem) {
        updateQuantity(listItem, button.dataset.action);
    }
});
checkoutForm.addEventListener("submit", submitOrder);
cartDialog.addEventListener("click", (event) => {
    if (event.target === cartDialog) {
        closeCart();
    }
});
cartDialog.addEventListener("close", () => {
    cartView.hidden = false;
    checkoutView.hidden = true;
    orderSuccess.hidden = true;
});

if (!storageAvailable) {
    setCartMessage("Корзина временно доступна только до закрытия страницы.", true);
}
renderCart();

const finderProfiles = {
    "nishane-ani": {
        notes: new Set(["vanilla", "spicy"]),
        name: "Nishane Ani",
        description: "Тёплая ваниль и пряный имбирь — выразительный, уютный и запоминающийся выбор."
    },
    layton: {
        notes: new Set(["woody", "spicy", "citrus"]),
        name: "Parfums de Marly Layton",
        description: "Сандал, цитрусовые аккорды и пряности для глубокой, уверенной и элегантной композиции."
    },
    "cedrat-boise": {
        notes: new Set(["fresh", "citrus", "green", "woody"]),
        name: "Cedrat Boise",
        description: "Сицилийский лимон и зелёные ноты с мягкой древесной базой для свежего повседневного образа."
    }
};

const finderForm = document.getElementById("finder-form");
if (finderForm) {
    finderForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const selected = new Set(Array.from(finderForm.querySelectorAll('input[name="notes"]:checked'), (input) => input.value));
        let bestMatch = "cedrat-boise";
        let bestScore = -1;

        Object.entries(finderProfiles).forEach(([id, profile]) => {
            const score = [...selected].reduce((total, note) => total + (profile.notes.has(note) ? 1 : 0), 0);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = id;
            }
        });

        if (selected.size === 0) {
            bestMatch = "layton";
        }

        const profile = finderProfiles[bestMatch];
        document.getElementById("finder-result-name").textContent = profile.name;
        document.getElementById("finder-result-description").textContent = profile.description;
        document.getElementById("finder-result").hidden = false;
        document.getElementById("finder-result").dataset.productId = bestMatch;
    });

    document.getElementById("finder-result-button").addEventListener("click", () => {
        const productId = document.getElementById("finder-result").dataset.productId;
        const card = document.querySelector(`[data-product-id="${productId}"]`);
        if (card) {
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            card.querySelector(".add-to-cart").focus();
        }
    });
}

loadCurrentUser();

const brandSearchInput = document.getElementById("brand-search-input");
const brandFilterButtons = document.querySelectorAll(".brand-filter");
const brandCards = document.querySelectorAll(".brand-card");
const brandEmpty = document.getElementById("brand-empty");
const brandSearchClear = document.getElementById("brand-search-clear");
let activeBrandFilter = "all";

function filterBrandCatalog() {
    if (!brandSearchInput) return;

    const query = brandSearchInput.value.trim().toLowerCase();
    let visibleCount = 0;

    brandCards.forEach((card) => {
        const matchesFilter = activeBrandFilter === "all" || card.dataset.category === activeBrandFilter;
        const matchesQuery = !query || card.dataset.search.includes(query);
        const isVisible = matchesFilter && matchesQuery;
        card.hidden = !isVisible;
        if (isVisible) visibleCount += 1;
    });

    brandEmpty.hidden = visibleCount !== 0;
    brandSearchClear.hidden = query.length === 0;
}

if (brandSearchInput) {
    brandSearchInput.addEventListener("input", filterBrandCatalog);
}

brandFilterButtons.forEach((button) => {
    button.addEventListener("click", () => {
        activeBrandFilter = button.dataset.filter;
        brandFilterButtons.forEach((item) => {
            const isActive = item === button;
            item.classList.toggle("is-active", isActive);
            item.setAttribute("aria-pressed", String(isActive));
        });
        filterBrandCatalog();
    });
});

if (brandSearchClear) {
    brandSearchClear.addEventListener("click", () => {
        brandSearchInput.value = "";
        brandSearchInput.focus();
        filterBrandCatalog();
    });
}
