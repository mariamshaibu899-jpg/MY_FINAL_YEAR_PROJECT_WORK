import { getCurrentUser, logoutUser, onUserChange, usingFirebase } from "./firebase-service.js";

const pageMap = {
  home: "Home",
  about: "About",
  services: "Services",
  gallery: "Gallery",
  contact: "Contact"
};

export function pageUrl(page, query = "") {
  const inPages = window.location.pathname.includes("/pages/");
  const base = inPages ? "../" : "";
  const path = page === "home" ? `${base}index.html` : `${base}pages/${page}.html`;
  return `${path}${query}`;
}

export function escapeHTML(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function money(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

export function readableDate(value) {
  if (!value) return "Not set";
  const dateOnly = typeof value === "string" ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : typeof value?.toDate === "function"
      ? value.toDate()
      : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

export function statusClass(status = "") {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export function setButtonLoading(button, isLoading, label = "Please wait") {
  if (!button) return;
  if (isLoading) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span>${label}</span>`;
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.originalText || button.innerHTML;
  }
}

export function showToast(message, type = "success", title = "") {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  const icon = type === "error" ? "circle-alert" : type === "warning" ? "triangle-alert" : "circle-check";
  toast.innerHTML = `
    <i data-lucide="${icon}"></i>
    <div>
      <strong>${escapeHTML(title || (type === "error" ? "Action failed" : "Success"))}</strong>
      <p>${escapeHTML(message)}</p>
    </div>
  `;
  region.append(toast);
  refreshIcons();
  window.setTimeout(() => toast.remove(), 4600);
}

export function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

export function emptyState(icon, title, message) {
  return `
    <div class="empty-state">
      <div>
        <i data-lucide="${icon}"></i>
        <h3>${escapeHTML(title)}</h3>
        <p>${escapeHTML(message)}</p>
      </div>
    </div>
  `;
}

export async function guardPage(role = "client") {
  const user = await getCurrentUser();
  if (!user) {
    window.location.href = pageUrl("login", `?next=${encodeURIComponent(window.location.pathname)}`);
    return null;
  }
  if (role === "admin" && user.role !== "admin") {
    showToast("Admin access is required for that page.", "error");
    window.location.href = pageUrl("client-dashboard");
    return null;
  }
  return user;
}

function renderHeader() {
  const headerHost = document.getElementById("site-header");
  if (!headerHost) return;

  const activePage = document.body.dataset.page || "home";
  const navLinks = Object.entries(pageMap)
    .map(([key, label]) => {
      const active = key === activePage ? "active" : "";
      return `<a class="nav-link ${active}" href="${pageUrl(key)}">${label}</a>`;
    })
    .join("");

  headerHost.innerHTML = `
    <header class="site-header">
      <nav class="nav container" aria-label="Main navigation">
        <a class="brand" href="${pageUrl("home")}" aria-label="LuxeStudio home">
          <span class="brand-mark">LS</span>
          <span>LuxeStudio</span>
        </a>
        <button class="nav-toggle" type="button" data-nav-toggle aria-label="Open menu">
          <i data-lucide="menu"></i>
        </button>
        <div class="nav-menu" data-nav-menu>
          <div class="nav-links">${navLinks}</div>
          <div class="nav-actions">
            <div data-auth-slot></div>
          </div>
        </div>
      </nav>
    </header>
  `;

  const toggle = headerHost.querySelector("[data-nav-toggle]");
  const menu = headerHost.querySelector("[data-nav-menu]");
  toggle?.addEventListener("click", () => menu?.classList.toggle("open"));
  menu?.addEventListener("click", (event) => {
    if (event.target.closest("a")) menu.classList.remove("open");
  });
}

function renderFooter() {
  const footerHost = document.getElementById("site-footer");
  if (!footerHost) return;

  footerHost.innerHTML = `
    <footer class="site-footer">
      <div class="container footer-grid">
        <div>
          <a class="brand" href="${pageUrl("home")}"><span class="brand-mark">LS</span><span>LuxeStudio</span></a>
          <p>Premium photography and make-up booking for elegant events, confident portraits, and beauty moments.</p>
        </div>
        <div>
          <h4>Pages</h4>
          <a href="${pageUrl("services")}">Services</a>
          <a href="${pageUrl("gallery")}">Gallery</a>
          <a href="${pageUrl("about")}">About</a>
        </div>
        <div>
          <h4>Studio</h4>
          <a href="${pageUrl("contact")}">Contact</a>
          <a href="${pageUrl("login")}">Login</a>
          <a href="${pageUrl("register")}">Register</a>
        </div>
        <div>
          <h4>Contact</h4>
          <a href="tel:+2348001112222">+234 800 111 2222</a>
          <a href="mailto:bookings@luxestudio.com">bookings@luxestudio.com</a>
          <p>Victoria Island, Lagos</p>
        </div>
      </div>
      <div class="container footer-bottom">
        <span>&copy; ${new Date().getFullYear()} LuxeStudio Booking.</span>
        <span>${usingFirebase ? "Firebase mode" : "Demo mode"}</span>
      </div>
    </footer>
  `;
}

function initTheme() {
  localStorage.removeItem("luxestudio_theme");
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const applySystemTheme = () => {
    const theme = mediaQuery.matches ? "dark" : "light";
    document.body.dataset.theme = theme;
  };

  applySystemTheme();

  if (typeof mediaQuery.addEventListener === "function") {
    mediaQuery.addEventListener("change", applySystemTheme);
  } else if (typeof mediaQuery.addListener === "function") {
    mediaQuery.addListener(applySystemTheme);
  }
}

function initAuthSlot() {
  onUserChange((user) => {
    const slot = document.querySelector("[data-auth-slot]");
    if (!slot) return;

    if (!user) {
      slot.innerHTML = `<a class="btn btn-primary btn-small" href="${pageUrl("login")}"><i data-lucide="log-in"></i><span>Login</span></a>`;
      refreshIcons();
      return;
    }

    const dashboardPage = user.role === "admin" ? "admin-dashboard" : "client-dashboard";
    slot.innerHTML = `
      <div class="nav-actions">
        <a class="btn btn-outline btn-small" href="${pageUrl(dashboardPage)}"><i data-lucide="layout-dashboard"></i><span>${escapeHTML(user.fullname?.split(" ")[0] || "Account")}</span></a>
        <button class="icon-btn" type="button" data-logout aria-label="Logout"><i data-lucide="log-out"></i></button>
      </div>
    `;
    slot.querySelector("[data-logout]")?.addEventListener("click", async () => {
      await logoutUser();
      showToast("You have been logged out.");
      window.location.href = pageUrl("home");
    });
    refreshIcons();
  });
}

function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!items.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  items.forEach((item) => observer.observe(item));
}

function boot() {
  renderHeader();
  renderFooter();
  initTheme();
  initAuthSlot();
  initReveal();
  refreshIcons();
}

document.addEventListener("DOMContentLoaded", boot);
