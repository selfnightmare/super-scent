"use strict";

import { directionLabels, findMatches, fragranceProfiles } from "./fragrances.js";

const CART_STORAGE_KEY = "super-scent-cart-v1";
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

    const finderForm = document.getElementById("finder-form");
    const finderResult = document.getElementById("finder-result");
    const finderResults = document.getElementById("finder-results");

    finderForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const selectedNotes = Array.from(
            finderForm.querySelectorAll('input[name="notes"]:checked'),
            (input) => input.value
        );
        const matches = findMatches(selectedNotes, finderForm.elements.intensity.value);
        const visibleMatches = matches.slice(0, 5);

        document.getElementById("finder-result-title").textContent =
            `Подходящие ароматы: ${matches.length} из ${fragranceProfiles.length}. Показаны лучшие ${visibleMatches.length}.`;
        finderResults.replaceChildren(...visibleMatches.map((profile) => {
            const item = document.createElement("li");
            item.className = "finder-result-card";

            const heading = document.createElement("h4");
            heading.textContent = `${profile.brand} ${profile.name}`;

            const notes = document.createElement("p");
            notes.textContent = profile.matchedNotes.length
                ? profile.matchedNotes.map((note) => directionLabels[note]).join(" · ")
                : "Подобран по выбранной интенсивности";

            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn btn-outline";
            button.textContent = profile.productId ? "Смотреть в каталоге" : "Уточнить наличие";
            button.addEventListener("click", () => {
                const target = profile.productId
                    ? document.querySelector(`[data-product-id="${profile.productId}"]`)
                    : document.getElementById(`brand-${profile.brandId}`);
                if (!target) {
                    console.error("Не найдена карточка аромата:", profile.id);
                    return;
                }

                target.scrollIntoView({ behavior: "smooth", block: "center" });
                if (profile.productId) {
                    target.querySelector(".add-to-cart").focus({ preventScroll: true });
                } else {
                    target.setAttribute("tabindex", "-1");
                    target.focus({ preventScroll: true });
                }
            });

            item.append(heading, notes, button);
            return item;
        }));
        finderResult.hidden = false;
    });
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

function getFormString(formData, name) {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : null;
}

async function submitOrder(event) {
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

    const orderRequest = {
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
        items: cart.map((item) => ({
            id: item.id,
            size: item.size,
            quantity: item.quantity
        }))
    };

    const submitButton = checkoutForm.querySelector('[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Сохраняем заказ…";

    try {
        const response = await fetch("/api/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(orderRequest)
        });
        const result = await response.json();
        if (!response.ok) {
            setCheckoutMessage(result.error || "Не удалось сохранить заказ. Попробуйте ещё раз.", true);
            return;
        }
        if (typeof result.orderNumber !== "string" || !Number.isSafeInteger(result.totalKzt)) {
            throw new TypeError("Сервер вернул некорректное подтверждение заказа.");
        }

        const paymentText = payment === "online-demo"
            ? "Онлайн-оплата не подключена"
            : "Оплата при получении";
        document.getElementById("order-confirmation").textContent =
            `Номер ${result.orderNumber}. Доставка: ${city}, ${address}. ` +
            `Сумма товаров: ${formatPrice(result.totalKzt)}; доставка уточняется. ${paymentText}.`;

        cart = [];
        const cartSaved = saveCart();
        renderCart();
        checkoutForm.reset();
        checkoutView.hidden = true;
        orderSuccess.hidden = false;

        if (!cartSaved) {
            document.querySelector("#order-success .demo-notice").textContent =
                "Заказ сохранён в базе данных, но корзина осталась в хранилище браузера. Очистите её перед следующим заказом.";
        }
    } catch (error) {
        console.error("Не удалось отправить заказ на сервер:", error);
        setCheckoutMessage("Не удалось связаться с сервером. Заказ не подтверждён; попробуйте ещё раз позже.", true);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Оформить заказ";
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
