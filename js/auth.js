import { pageUrl, setButtonLoading, showToast } from "./app.js";
import { getCurrentUser, loginUser, registerUser } from "./firebase-service.js";

function destinationFor(user) {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (next && !next.startsWith("http") && !next.startsWith("//")) return next;
  return pageUrl(user.role === "admin" ? "admin-dashboard" : "client-dashboard");
}

document.addEventListener("DOMContentLoaded", async () => {
  const existingUser = await getCurrentUser();
  if (existingUser && ["login", "register"].includes(document.body.dataset.page)) {
    window.location.href = destinationFor(existingUser);
    return;
  }

  const loginForm = document.getElementById("login-form");
  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = loginForm.querySelector("button[type='submit']");
    const data = Object.fromEntries(new FormData(loginForm));
    setButtonLoading(submit, true, "Signing in");
    try {
      const user = await loginUser(data.email, data.password);
      showToast("Welcome back.");
      window.location.href = destinationFor(user);
    } catch (error) {
      showToast(error.message, "error");
      setButtonLoading(submit, false);
    }
  });

  const registerForm = document.getElementById("register-form");
  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = registerForm.querySelector("button[type='submit']");
    const data = Object.fromEntries(new FormData(registerForm));

    if (data.password.length < 8) {
      showToast("Password must be at least 8 characters.", "warning");
      return;
    }

    if (data.password !== data.confirmPassword) {
      showToast("Passwords do not match.", "warning");
      return;
    }

    setButtonLoading(submit, true, "Creating account");
    try {
      const user = await registerUser(data);
      showToast("Your account has been created.");
      window.location.href = destinationFor(user);
    } catch (error) {
      showToast(error.message, "error");
      setButtonLoading(submit, false);
    }
  });
});
