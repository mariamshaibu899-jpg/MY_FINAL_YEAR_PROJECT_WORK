import {
  emptyState,
  escapeHTML,
  money,
  pageUrl,
  refreshIcons,
  setButtonLoading,
  showToast
} from "./app.js";
import { checkAvailability, createBooking, getCurrentUser, listServices } from "./firebase-service.js";
import { timeSlots } from "./data.js";

let allServices = [];
let currentCategory = "All";
let currentSearch = "";

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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
          <span><i data-lucide="wallet"></i>${money(service.price)}</span>
        </div>
        <div class="service-foot">
          <span class="price">${money(service.price)}</span>
          <button class="btn btn-primary btn-small" type="button" data-book="${escapeHTML(service.id)}">
            <i data-lucide="calendar-plus"></i><span>Book</span>
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderServices() {
  const host = document.getElementById("services-grid");
  if (!host) return;

  const filtered = allServices.filter((service) => {
    const categoryMatch = currentCategory === "All" || service.category === currentCategory;
    const query = `${service.name} ${service.description} ${service.category}`.toLowerCase();
    return categoryMatch && query.includes(currentSearch.toLowerCase());
  });

  host.innerHTML = filtered.length
    ? filtered.map(serviceCard).join("")
    : emptyState("search-x", "No matching services", "Try another category or search term.");

  host.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", () => openBookingModal(button.dataset.book));
  });
  refreshIcons();
  document.querySelectorAll(".reveal").forEach((item) => item.classList.add("visible"));
}

function renderCategoryFilters() {
  const host = document.getElementById("service-categories");
  if (!host) return;

  const categories = ["All", ...new Set(allServices.map((service) => service.category))];
  host.innerHTML = categories
    .map((category) => `<button class="chip ${category === currentCategory ? "active" : ""}" type="button" data-category="${category}">${category}</button>`)
    .join("");

  host.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      currentCategory = button.dataset.category;
      renderCategoryFilters();
      renderServices();
    });
  });
}

function modalTemplate(service) {
  const today = localDateInputValue();
  return `
    <div class="modal open" role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel">
        <div class="modal-head">
          <div>
            <p class="eyebrow">Appointment</p>
            <h2 id="booking-title">${escapeHTML(service.name)}</h2>
          </div>
          <button class="icon-btn" type="button" data-close-modal aria-label="Close booking form"><i data-lucide="x"></i></button>
        </div>
        <div class="modal-body">
          <form id="booking-form" class="form-grid">
            <input type="hidden" name="serviceId" value="${escapeHTML(service.id)}">
            <div class="field">
              <label for="bookingDate">Date</label>
              <input id="bookingDate" type="date" name="bookingDate" min="${today}" required>
            </div>
            <div class="field">
              <label for="bookingTime">Time</label>
              <select id="bookingTime" name="bookingTime" required>
                <option value="">Select time</option>
                ${timeSlots.map((slot) => `<option value="${slot}">${slot}</option>`).join("")}
              </select>
            </div>
            <div class="field full">
              <span class="hint" data-availability>Choose a date and time to confirm availability.</span>
            </div>
            <div class="field full">
              <button class="btn btn-primary" type="submit"><i data-lucide="calendar-check"></i><span>Confirm Booking</span></button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

async function openBookingModal(serviceId) {
  const user = await getCurrentUser();
  if (!user) {
    showToast("Login or create an account before booking.", "warning", "Account required");
    window.location.href = pageUrl("login", `?next=${encodeURIComponent(pageUrl("services"))}`);
    return;
  }

  const service = allServices.find((item) => item.id === serviceId);
  if (!service) return;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = modalTemplate(service);
  document.body.append(wrapper);
  document.body.classList.add("modal-open");

  const modal = wrapper.querySelector(".modal");
  const form = wrapper.querySelector("#booking-form");
  const availability = wrapper.querySelector("[data-availability]");
  const submit = form.querySelector("button[type='submit']");

  let onEscape;
  const close = () => {
    if (!wrapper.isConnected) return;
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", onEscape);
    wrapper.remove();
  };

  wrapper.querySelectorAll("[data-close-modal]").forEach((item) => item.addEventListener("click", close));
  onEscape = (event) => {
    if (event.key === "Escape" && modal?.classList.contains("open")) close();
  };
  document.addEventListener("keydown", onEscape);

  async function updateAvailability() {
    const formData = new FormData(form);
    const bookingDate = formData.get("bookingDate");
    const bookingTime = formData.get("bookingTime");
    if (!bookingDate || !bookingTime) return;

    availability.textContent = "Checking availability...";
    const available = await checkAvailability(service.id, bookingDate, bookingTime);
    availability.textContent = available ? "This slot is available." : "This slot is already booked.";
    submit.disabled = !available;
  }

  form.bookingDate.addEventListener("change", updateAvailability);
  form.bookingTime.addEventListener("change", updateAvailability);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setButtonLoading(submit, true, "Creating booking");
    try {
      const formData = new FormData(form);
      await createBooking({
        serviceId: formData.get("serviceId"),
        bookingDate: formData.get("bookingDate"),
        bookingTime: formData.get("bookingTime")
      });
      showToast("Your appointment has been submitted for admin review.");
      close();
      window.setTimeout(() => {
        window.location.href = pageUrl("client-dashboard");
      }, 700);
    } catch (error) {
      showToast(error.message, "error");
      setButtonLoading(submit, false);
    }
  });

  refreshIcons();
}

document.addEventListener("DOMContentLoaded", async () => {
  const host = document.getElementById("services-grid");
  host?.classList.add("loading");
  try {
    allServices = await listServices();
    host?.classList.remove("loading");
    renderCategoryFilters();
    renderServices();
  } catch (error) {
    host?.classList.remove("loading");
    if (host) host.innerHTML = emptyState("circle-alert", "Could not load services", error.message);
  }

  document.getElementById("service-search")?.addEventListener("input", (event) => {
    currentSearch = event.target.value;
    renderServices();
  });
});
