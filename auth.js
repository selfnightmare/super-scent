"use strict";

async function submitJson(form, endpoint, messageElement, successRedirect) {
    messageElement.textContent = "";
    messageElement.classList.remove("is-error");
    const submitButton = form.querySelector("button[type='submit']");
    submitButton.disabled = true;

    try {
        const formData = new FormData(form);
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(Object.fromEntries(formData))
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Не удалось выполнить запрос.");

        messageElement.textContent = data.message || "Готово.";
        if (data.resetUrl) {
            messageElement.innerHTML += ` <a href="${data.resetUrl}">Перейти к смене пароля</a>`;
        }
        if (successRedirect) {
            setTimeout(() => { window.location.href = successRedirect; }, 600);
        }
    } catch (error) {
        messageElement.textContent = error.message;
        messageElement.classList.add("is-error");
    } finally {
        submitButton.disabled = false;
    }
}

const loginForm = document.getElementById("login-form");
if (loginForm) {
    loginForm.addEventListener("submit", (event) => {
        event.preventDefault();
        submitJson(loginForm, "/api/auth/login", document.getElementById("login-message"), "index.html");
    });
}

const registerForm = document.getElementById("register-form");
if (registerForm) {
    registerForm.addEventListener("submit", (event) => {
        event.preventDefault();
        submitJson(registerForm, "/api/auth/register", document.getElementById("register-message"), "index.html");
    });
}

const forgotForm = document.getElementById("forgot-form");
if (forgotForm) {
    forgotForm.addEventListener("submit", (event) => {
        event.preventDefault();
        submitJson(forgotForm, "/api/auth/forgot-password", document.getElementById("forgot-message"));
    });
}

const resetForm = document.getElementById("reset-form");
if (resetForm) {
    resetForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const token = new URLSearchParams(window.location.search).get("token");
        if (!token) {
            const message = document.getElementById("reset-message");
            message.textContent = "Ссылка восстановления недействительна.";
            message.classList.add("is-error");
            return;
        }
        const formData = new FormData(resetForm);
        const password = formData.get("password");
        submitReset(password, token);
    });
}

async function submitReset(password, token) {
    const message = document.getElementById("reset-message");
    const submitButton = resetForm.querySelector("button[type='submit']");
    message.textContent = "";
    message.classList.remove("is-error");
    submitButton.disabled = true;
    try {
        const response = await fetch("/api/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ token, password })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Не удалось сменить пароль.");
        message.textContent = data.message;
        setTimeout(() => { window.location.href = "login.html"; }, 700);
    } catch (error) {
        message.textContent = error.message;
        message.classList.add("is-error");
    } finally {
        submitButton.disabled = false;
    }
}
