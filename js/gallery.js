import { emptyState, escapeHTML, refreshIcons } from "./app.js";
import { listGallery } from "./firebase-service.js";

let gallery = [];
let activeCategory = "All";
let searchTerm = "";

function renderFilters() {
  const host = document.getElementById("gallery-categories");
  if (!host) return;

  const categories = ["All", ...new Set(gallery.map((item) => item.category))];
  host.innerHTML = categories
    .map((category) => `<button class="chip ${category === activeCategory ? "active" : ""}" type="button" data-category="${category}">${category}</button>`)
    .join("");

  host.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      activeCategory = button.dataset.category;
      renderFilters();
      renderGallery();
    });
  });
}

function renderGallery() {
  const host = document.getElementById("gallery-grid");
  if (!host) return;

  const filtered = gallery.filter((item) => {
    const matchesCategory = activeCategory === "All" || item.category === activeCategory;
    const query = `${item.title || ""} ${item.category}`.toLowerCase();
    return matchesCategory && query.includes(searchTerm.toLowerCase());
  });

  host.innerHTML = filtered.length
    ? filtered
        .map(
          (item) => `
            <button class="gallery-card reveal" type="button" data-image="${escapeHTML(item.imageUrl)}" data-title="${escapeHTML(item.title || item.category)}">
              <img src="${escapeHTML(item.imageUrl)}" alt="${escapeHTML(item.title || item.category)}" loading="lazy">
              <span class="gallery-caption">
                <strong>${escapeHTML(item.title || item.category)}</strong>
                <span>${escapeHTML(item.category)}</span>
              </span>
            </button>
          `
        )
        .join("")
    : emptyState("image-off", "No gallery images found", "Try another category or search term.");

  host.querySelectorAll("[data-image]").forEach((button) => {
    button.addEventListener("click", () => openLightbox(button.dataset.image, button.dataset.title));
  });
  refreshIcons();
  document.querySelectorAll(".reveal").forEach((item) => item.classList.add("visible"));
}

function openLightbox(imageUrl, title) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div class="modal open" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel" style="width: fit-content; background: transparent; border: 0; box-shadow: none;">
        <button class="icon-btn" type="button" data-close-modal aria-label="Close preview" style="position:absolute;right:10px;top:10px;z-index:2;"><i data-lucide="x"></i></button>
        <img class="lightbox-image" src="${escapeHTML(imageUrl)}" alt="${escapeHTML(title)}">
      </div>
    </div>
  `;
  document.body.append(wrapper);
  document.body.classList.add("modal-open");

  let onEscape;
  const close = () => {
    if (!wrapper.isConnected) return;
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", onEscape);
    wrapper.remove();
  };
  wrapper.querySelectorAll("[data-close-modal]").forEach((item) => item.addEventListener("click", close));
  onEscape = (event) => {
    if (event.key === "Escape") close();
  };
  document.addEventListener("keydown", onEscape);
  refreshIcons();
}

document.addEventListener("DOMContentLoaded", async () => {
  const host = document.getElementById("gallery-grid");
  host?.classList.add("loading");
  try {
    gallery = await listGallery();
    host?.classList.remove("loading");
    renderFilters();
    renderGallery();
  } catch (error) {
    host?.classList.remove("loading");
    if (host) host.innerHTML = emptyState("circle-alert", "Gallery unavailable", error.message);
  }

  document.getElementById("gallery-search")?.addEventListener("input", (event) => {
    searchTerm = event.target.value;
    renderGallery();
  });
});
