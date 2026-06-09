import { emptyState, escapeHTML, money, refreshIcons } from "./app.js";
import { getDashboardStats, listGallery, listServices, usingFirebase } from "./firebase-service.js";
import { testimonials } from "./data.js";

function serviceCard(service) {
  return `
    <article class="service-card reveal">
      <div class="service-image">
        <img src="${escapeHTML(service.imageUrl)}" alt="${escapeHTML(service.name)}" loading="lazy">
        <span class="service-tag">${escapeHTML(service.category)}</span>
      </div>
      <div class="service-body">
        <h3>${escapeHTML(service.name)}</h3>
        <p>${escapeHTML(service.description)}</p>
        <div class="service-meta">
          <span><i data-lucide="clock"></i>${escapeHTML(service.duration)}</span>
          <span><i data-lucide="badge-check"></i>${money(service.price)}</span>
        </div>
        <div class="service-foot">
          <a class="btn btn-outline btn-small" href="pages/services.html"><i data-lucide="calendar-plus"></i><span>Book</span></a>
        </div>
      </div>
    </article>
  `;
}

async function renderFeaturedServices() {
  const host = document.getElementById("featured-services");
  if (!host) return;
  host.classList.add("loading");

  try {
    const services = await listServices();
    host.classList.remove("loading");
    host.innerHTML = services.length
      ? services.slice(0, 4).map(serviceCard).join("")
      : emptyState("sparkles", "No services yet", "Add services from the admin dashboard.");
  } catch (error) {
    host.classList.remove("loading");
    host.innerHTML = emptyState("circle-alert", "Services unavailable", error.message);
  }
}

async function renderGalleryPreview() {
  const host = document.getElementById("home-gallery-preview");
  if (!host) return;

  const gallery = await listGallery();
  host.innerHTML = gallery
    .slice(0, 5)
    .map(
      (item) => `
        <a class="mosaic-tile" href="pages/gallery.html" aria-label="${escapeHTML(item.title || item.category)}">
          <img src="${escapeHTML(item.imageUrl)}" alt="${escapeHTML(item.title || item.category)}" loading="lazy">
        </a>
      `
    )
    .join("");
}

function renderTestimonials() {
  const host = document.getElementById("testimonial-grid");
  if (!host) return;
  host.innerHTML = testimonials
    .map(
      (item) => `
        <article class="testimonial-card reveal">
          <p>"${escapeHTML(item.text)}"</p>
          <div class="testimonial-author">
            <span>${escapeHTML(item.name)} · ${escapeHTML(item.role)}</span>
            <span class="stars">★★★★★</span>
          </div>
        </article>
      `
    )
    .join("");
}

async function renderStats() {
  const host = document.querySelector("[data-stat-total-bookings]");
  if (!host) return;
  const stats = await getDashboardStats().catch(() => null);
  if (usingFirebase && Number.isFinite(stats?.bookings)) host.textContent = `${stats.bookings}+`;
}

document.addEventListener("DOMContentLoaded", async () => {
  await Promise.all([renderFeaturedServices(), renderGalleryPreview(), renderStats()]);
  renderTestimonials();
  refreshIcons();
  document.querySelectorAll(".reveal").forEach((item) => item.classList.add("visible"));
});
