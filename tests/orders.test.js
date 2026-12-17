import assert from "node:assert/strict";
import test from "node:test";
import handler from "../api/orders.js";

function createResponse() {
    return {
        headers: {},
        setHeader(name, value) {
            this.headers[name] = value;
        },
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test("orders endpoint rejects methods other than POST", async () => {
    const response = createResponse();

    await handler({ method: "GET" }, response);

    assert.equal(response.statusCode, 405);
    assert.equal(response.headers.Allow, "POST");
});

test("orders endpoint reports missing Neon configuration without saving locally", async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    const response = createResponse();

    try {
        await handler({ method: "POST", body: {} }, response);
        assert.equal(response.statusCode, 503);
        assert.match(response.body.error, /базы данных не настроен/i);
    } finally {
        if (originalDatabaseUrl === undefined) {
            delete process.env.DATABASE_URL;
        } else {
            process.env.DATABASE_URL = originalDatabaseUrl;
        }
    }
});

test("orders endpoint rejects duplicate product sizes before database access", async () => {
    const originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://test:test@localhost/test";
    const response = createResponse();
    const body = {
        customer: { name: "Test", phone: "+77001234567", email: "test@example.com" },
        delivery: { city: "Алматы", address: "ул. Абая, 1" },
        payment: "upon-delivery",
        items: [
            { id: "nishane-ani", size: 5, quantity: 1 },
            { id: "nishane-ani", size: 5, quantity: 1 }
        ]
    };

    try {
        await handler({ method: "POST", body }, response);
        assert.equal(response.statusCode, 400);
        assert.match(response.body.error, /повторяющиеся позиции/i);
    } finally {
        if (originalDatabaseUrl === undefined) {
            delete process.env.DATABASE_URL;
        } else {
            process.env.DATABASE_URL = originalDatabaseUrl;
        }
    }
});
