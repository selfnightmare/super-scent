"use strict";

require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET;

if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL не задан. Скопируйте .env.example в .env.");
    process.exit(1);
}
if (!jwtSecret || jwtSecret.length < 32) {
    console.error("JWT_SECRET должен быть случайной строкой длиной не менее 32 символов.");
    process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : { rejectUnauthorized: false }
});

app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());

function normalizeEmail(value) {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function validatePassword(password) {
    return typeof password === "string" && password.length >= 8 && password.length <= 72;
}

function createSessionCookie(res, user) {
    const token = jwt.sign({ sub: user.id, name: user.name }, jwtSecret, { expiresIn: "7d" });
    res.cookie("session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: "/"
    });
}

function readSession(req) {
    if (!req.cookies.session) return null;
    try {
        return jwt.verify(req.cookies.session, jwtSecret);
    } catch {
        return null;
    }
}

app.get("/api/auth/me", (req, res) => {
    const session = readSession(req);
    if (!session) return res.status(401).json({ user: null });
    res.json({ user: { id: session.sub, name: session.name } });
});

app.post("/api/auth/register", async (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;

    if (name.length < 2 || name.length > 80) {
        return res.status(400).json({ error: "Введите имя от 2 до 80 символов." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
        return res.status(400).json({ error: "Введите корректную электронную почту." });
    }
    if (!validatePassword(password)) {
        return res.status(400).json({ error: "Пароль должен содержать от 8 до 72 символов." });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const result = await pool.query(
            "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
            [name, email, passwordHash]
        );
        createSessionCookie(res, result.rows[0]);
        res.status(201).json({ message: "Аккаунт создан.", user: { id: result.rows[0].id, name: result.rows[0].name } });
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({ error: "Аккаунт с такой почтой уже существует." });
        }
        console.error("Ошибка регистрации:", error);
        res.status(500).json({ error: "Не удалось создать аккаунт." });
    }
});

app.post("/api/auth/login", async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;
    if (!email || typeof password !== "string") {
        return res.status(400).json({ error: "Введите почту и пароль." });
    }

    try {
        const result = await pool.query(
            "SELECT id, name, email, password_hash FROM users WHERE email = $1",
            [email]
        );
        const user = result.rows[0];
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ error: "Неверная почта или пароль." });
        }
        createSessionCookie(res, user);
        res.json({ message: "Вход выполнен.", user: { id: user.id, name: user.name } });
    } catch (error) {
        console.error("Ошибка входа:", error);
        res.status(500).json({ error: "Не удалось выполнить вход." });
    }
});

app.post("/api/auth/logout", (req, res) => {
    res.clearCookie("session", { httpOnly: true, sameSite: "lax", path: "/" });
    res.json({ message: "Вы вышли из аккаунта." });
});

app.post("/api/auth/forgot-password", async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const genericMessage = "Если аккаунт существует, ссылка для восстановления подготовлена.";

    try {
        const result = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
        if (result.rows[0]) {
            const rawToken = crypto.randomBytes(32).toString("hex");
            const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
            await pool.query(
                "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '30 minutes')",
                [result.rows[0].id, tokenHash]
            );
            if (process.env.NODE_ENV !== "production") {
                return res.json({ message: genericMessage, resetUrl: `/reset-password.html?token=${rawToken}` });
            }
        }
        res.json({ message: genericMessage });
    } catch (error) {
        console.error("Ошибка восстановления пароля:", error);
        res.status(500).json({ error: "Не удалось подготовить восстановление." });
    }
});

app.post("/api/auth/reset-password", async (req, res) => {
    const token = typeof req.body.token === "string" ? req.body.token : "";
    const password = req.body.password;
    if (!token || !validatePassword(password)) {
        return res.status(400).json({ error: "Некорректная ссылка или пароль должен содержать от 8 до 72 символов." });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const reset = await client.query(
            "SELECT id, user_id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()",
            [tokenHash]
        );
        if (!reset.rows[0]) {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "Ссылка недействительна или её срок истёк." });
        }
        const passwordHash = await bcrypt.hash(password, 12);
        await client.query("UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2", [passwordHash, reset.rows[0].user_id]);
        await client.query("UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1", [reset.rows[0].id]);
        await client.query("COMMIT");
        res.json({ message: "Пароль успешно изменён." });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Ошибка смены пароля:", error);
        res.status(500).json({ error: "Не удалось сменить пароль." });
    } finally {
        client.release();
    }
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get(["/index.html", "/login.html", "/register.html", "/forgot-password.html", "/reset-password.html"], (req, res) => {
    res.sendFile(path.join(__dirname, path.basename(req.path)));
});
app.get(["/style.css", "/app.js", "/auth.js"], (req, res) => {
    res.sendFile(path.join(__dirname, path.basename(req.path)));
});

app.listen(port, () => {
    console.log(`Super Scent запущен на http://localhost:${port}`);
});
