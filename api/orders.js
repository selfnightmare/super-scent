import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const MAX_QUANTITY = 99;
const MAX_ORDER_LINES = 30;

function respond(res, status, body) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(status).json(body);
}

function readBody(body) {
    if (typeof body === "string") {
        return JSON.parse(body);
    }
    return body;
}

function isValidText(value, maxLength) {
    return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

function validateOrder(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return "Некорректные данные заказа.";
    }

    const { customer, delivery, payment, items } = body;
    if (!customer || !delivery || typeof customer !== "object" || typeof delivery !== "object") {
        return "Заполните контактные данные и адрес доставки.";
    }
    if (!isValidText(customer.name, 80) ||
        !isValidText(customer.phone, 24) ||
        customer.phone.replace(/\D/g, "").length < 7 ||
        !isValidText(customer.email, 120) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
        return "Проверьте имя, телефон и электронную почту.";
    }
    if (!isValidText(delivery.city, 80) || !isValidText(delivery.address, 180) ||
        (delivery.comment !== undefined && typeof delivery.comment !== "string") ||
        (typeof delivery.comment === "string" && delivery.comment.length > 300)) {
        return "Проверьте адрес доставки и комментарий.";
    }
    if (payment !== "upon-delivery" && payment !== "online-demo") {
        return "Выберите доступный способ оплаты.";
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ORDER_LINES) {
        return "Корзина пуста или содержит слишком много позиций.";
    }

    const seenItems = new Set();
    for (const item of items) {
        if (!item || typeof item !== "object" ||
            typeof item.id !== "string" || !/^[a-z0-9-]{1,80}$/.test(item.id) ||
            !Number.isInteger(item.size) || item.size < 1 ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
            return "В корзине есть некорректная позиция.";
        }

        const key = `${item.id}:${item.size}`;
        if (seenItems.has(key)) {
            return "В корзине есть повторяющиеся позиции.";
        }
        seenItems.add(key);
    }

    return null;
}

export default async function handler(req, res) {
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return respond(res, 405, { error: "Поддерживается только отправка заказа методом POST." });
    }

    if (!process.env.DATABASE_URL) {
        return respond(res, 503, { error: "Сервер базы данных не настроен. Заказ пока не сохранён." });
    }

    let body;
    try {
        body = readBody(req.body);
    } catch {
        return respond(res, 400, { error: "Не удалось прочитать данные заказа." });
    }

    const validationError = validateOrder(body);
    if (validationError) {
        return respond(res, 400, { error: validationError });
    }

    try {
        const sql = neon(process.env.DATABASE_URL);
        const productIds = [...new Set(body.items.map((item) => item.id))];
        const productRows = await sql.query(
            `SELECT p.id, p.name, ps.size_ml, ps.price_kzt
             FROM products p
             JOIN product_sizes ps ON ps.product_id = p.id
             WHERE p.id = ANY($1::text[]) AND p.is_active = true`,
            [productIds]
        );
        const catalog = new Map(productRows.map((row) => [
            `${row.id}:${Number(row.size_ml)}`,
            { id: row.id, name: row.name, size: Number(row.size_ml), price: Number(row.price_kzt) }
        ]));

        let totalKzt = 0;
        const orderItems = [];
        for (const item of body.items) {
            const product = catalog.get(`${item.id}:${item.size}`);
            if (!product) {
                return respond(res, 400, { error: "Один из товаров или его объём больше не доступен." });
            }

            const lineTotal = product.price * item.quantity;
            totalKzt += lineTotal;
            orderItems.push({ ...product, quantity: item.quantity, lineTotal });
        }

        const orderNumber = `SS-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
        await sql.query(
            `INSERT INTO orders (order_number, customer, delivery, payment, items, total_kzt)
             VALUES ($1, $2::jsonb, $3::jsonb, $4, $5::jsonb, $6)`,
            [
                orderNumber,
                JSON.stringify({
                    name: body.customer.name.trim(),
                    phone: body.customer.phone.trim(),
                    email: body.customer.email.trim()
                }),
                JSON.stringify({
                    country: "Казахстан",
                    city: body.delivery.city.trim(),
                    address: body.delivery.address.trim(),
                    comment: (body.delivery.comment || "").trim()
                }),
                body.payment,
                JSON.stringify(orderItems),
                totalKzt
            ]
        );

        return respond(res, 201, { orderNumber, totalKzt });
    } catch (error) {
        console.error("Не удалось сохранить заказ в Neon:", error);
        return respond(res, 500, { error: "Не удалось сохранить заказ. Попробуйте ещё раз позже." });
    }
}
