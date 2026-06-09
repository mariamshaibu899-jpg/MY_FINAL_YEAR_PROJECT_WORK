import {
  emptyState,
  escapeHTML,
  guardPage,
  money,
  readableDate,
  refreshIcons,
  setButtonLoading,
  showToast,
  statusClass
} from "./app.js";
import { cancelBooking, listBookings, updateProfileData } from "./firebase-service.js";

let currentUser = null;
let bookings = [];

function bookingCard(booking) {
  const cancellable = !["Cancelled", "Rejected", "Completed"].includes(booking.status);
  return `
    <article class="booking-card">
      <div class="booking-head">
        <div>
          <h3>${escapeHTML(booking.serviceName || "Service")}</h3>
          <div class="booking-meta">
            <span><i data-lucide="calendar"></i>${readableDate(booking.bookingDate)}</span>
            <span><i data-lucide="clock"></i>${escapeHTML(booking.bookingTime)}</span>
            <span><i data-lucide="wallet"></i>${money(booking.price)}</span>
          </div>
        </div>
        <span class="status-badge ${statusClass(booking.status)}">${escapeHTML(booking.status)}</span>
      </div>
      ${
        cancellable
          ? `<div class="card-actions"><button class="btn btn-outline btn-small" type="button" data-cancel="${escapeHTML(booking.id)}"><i data-lucide="ban"></i><span>Cancel</span></button></div>`
          : ""
      }
    </article>
  `;
}

function renderOverview() {
  document.getElementById("client-name").textContent = currentUser.fullname || "Client";
  document.getElementById("client-email").textContent = currentUser.email || "";
  document.getElementById("metric-total").textContent = bookings.length;
  document.getElementById("metric-pending").textContent = bookings.filter((booking) => booking.status === "Pending").length;
  document.getElementById("metric-approved").textContent = bookings.filter((booking) => booking.status === "Approved").length;
  document.getElementById("metric-completed").textContent = bookings.filter((booking) => booking.status === "Completed").length;
  document.getElementById("metric-active").textContent = bookings.filter((booking) => ["Pending", "Approved"].includes(booking.status)).length;
}

function renderBookings() {
  const overviewHost = document.getElementById("client-bookings-overview");
  const fullHost = document.getElementById("client-bookings-full");
  const fullMarkup = bookings.length
    ? bookings.map(bookingCard).join("")
    : emptyState("calendar-x", "No bookings yet", "Book a service to start tracking appointment updates.");
  const recentMarkup = bookings.length
    ? bookings.slice(0, 3).map(bookingCard).join("")
    : emptyState("calendar-x", "No bookings yet", "Book a service to start tracking appointment updates.");

  if (overviewHost) overviewHost.innerHTML = recentMarkup;
  if (fullHost) fullHost.innerHTML = fullMarkup;

  document.querySelectorAll("[data-cancel]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!window.confirm("Cancel this booking?")) return;
      setButtonLoading(button, true, "Cancelling");
      try {
        await cancelBooking(button.dataset.cancel);
        showToast("Booking cancelled.");
        await loadBookings();
      } catch (error) {
        showToast(error.message, "error");
        setButtonLoading(button, false);
      }
    });
  });
  refreshIcons();
}

function renderProfile() {
  const form = document.getElementById("profile-form");
  if (!form) return;
  form.fullname.value = currentUser.fullname || "";
  form.email.value = currentUser.email || "";
  form.phone.value = currentUser.phone || "";
}

async function loadBookings() {
  bookings = await listBookings({ userId: currentUser.uid });
  renderOverview();
  renderBookings();
}

function initTabs() {
  const tabs = document.querySelectorAll("[data-tab]");
  const panels = document.querySelectorAll("[data-tab-panel]");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((item) => item.classList.toggle("active", item === tab));
      panels.forEach((panel) => panel.classList.toggle("hidden", panel.dataset.tabPanel !== tab.dataset.tab));
      refreshIcons();
    });
  });
}

function initProfileForm() {
  const form = document.getElementById("profile-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("button[type='submit']");
    setButtonLoading(submit, true, "Saving");
    try {
      currentUser = await updateProfileData(Object.fromEntries(new FormData(form)));
      showToast("Profile updated.");
      renderOverview();
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setButtonLoading(submit, false);
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  currentUser = await guardPage("client");
  if (!currentUser) return;
  initTabs();
  initProfileForm();
  renderProfile();
  await loadBookings();
  refreshIcons();
});
