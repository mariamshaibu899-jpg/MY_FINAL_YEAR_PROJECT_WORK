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
import {
  createService,
  deleteService,
  getDashboardStats,
  listBookings,
  listMessages,
  listServices,
  listUsers,
  seedSampleData,
  updateBookingStatus,
  updateService,
  usingFirebase
} from "./firebase-service.js";

let adminUser = null;
let services = [];
let bookings = [];
let users = [];
let messages = [];
let editingServiceId = null;

function renderStats(stats) {
  const map = {
    "admin-total-users": stats.users,
    "admin-total-bookings": stats.bookings,
    "admin-pending": stats.pending,
    "admin-approved": stats.approved,
    "admin-completed": stats.completed
  };
  Object.entries(map).forEach(([id, value]) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  });
}

function bookingRow(booking) {
  const nextActions = [];
  if (booking.status === "Pending") {
    nextActions.push(["Approved", "check"], ["Rejected", "x"]);
  }
  if (booking.status === "Approved") {
    nextActions.push(["Completed", "badge-check"]);
  }
  return `
    <tr>
      <td>
        <strong>${escapeHTML(booking.serviceName || "Service")}</strong>
        <div class="table-muted">${escapeHTML(booking.userName || booking.userEmail || "Client")}</div>
      </td>
      <td>${readableDate(booking.bookingDate)}</td>
      <td>${escapeHTML(booking.bookingTime)}</td>
      <td><span class="status-badge ${statusClass(booking.status)}">${escapeHTML(booking.status)}</span></td>
      <td>${money(booking.price)}</td>
      <td>
        <div class="status-actions">
          ${nextActions
            .map(
              ([status, icon]) => `
                <button class="btn btn-outline btn-small" type="button" data-booking-status="${status}" data-booking-id="${escapeHTML(booking.id)}">
                  <i data-lucide="${icon}"></i><span>${status}</span>
                </button>
              `
            )
            .join("")}
        </div>
      </td>
    </tr>
  `;
}

function renderBookings() {
  const tbody = document.getElementById("booking-table-body");
  if (!tbody) return;
  const statusFilter = document.getElementById("booking-status-filter")?.value || "All";
  const filtered = bookings.filter((booking) => statusFilter === "All" || booking.status === statusFilter);

  tbody.innerHTML = filtered.length
    ? filtered.map(bookingRow).join("")
    : `<tr><td colspan="6">${emptyState("calendar-x", "No bookings found", "Bookings will appear here after clients submit appointments.")}</td></tr>`;

  tbody.querySelectorAll("[data-booking-status]").forEach((button) => {
    button.addEventListener("click", async () => {
      setButtonLoading(button, true, "Updating");
      try {
        await updateBookingStatus(button.dataset.bookingId, button.dataset.bookingStatus);
        showToast(`Booking marked ${button.dataset.bookingStatus}.`);
        await loadDashboardData();
      } catch (error) {
        showToast(error.message, "error");
        setButtonLoading(button, false);
      }
    });
  });
  refreshIcons();
}

function serviceRow(service) {
  return `
    <tr>
      <td>
        <strong>${escapeHTML(service.name)}</strong>
        <div class="table-muted">${escapeHTML(service.category)} · ${escapeHTML(service.duration)}</div>
      </td>
      <td>${money(service.price)}</td>
      <td>
        <div class="status-actions">
          <button class="btn btn-outline btn-small" type="button" data-edit-service="${escapeHTML(service.id)}"><i data-lucide="pencil"></i><span>Edit</span></button>
          <button class="btn btn-danger btn-small" type="button" data-delete-service="${escapeHTML(service.id)}"><i data-lucide="trash-2"></i><span>Delete</span></button>
        </div>
      </td>
    </tr>
  `;
}

function renderServices() {
  const tbody = document.getElementById("service-table-body");
  if (!tbody) return;
  tbody.innerHTML = services.length
    ? services.map(serviceRow).join("")
    : `<tr><td colspan="3">${emptyState("sparkles", "No services yet", "Create or seed services for clients to book.")}</td></tr>`;

  tbody.querySelectorAll("[data-edit-service]").forEach((button) => {
    button.addEventListener("click", () => fillServiceForm(button.dataset.editService));
  });
  tbody.querySelectorAll("[data-delete-service]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!window.confirm("Delete this service?")) return;
      setButtonLoading(button, true, "Deleting");
      try {
        await deleteService(button.dataset.deleteService);
        showToast("Service deleted.");
        await loadDashboardData();
      } catch (error) {
        showToast(error.message, "error");
        setButtonLoading(button, false);
      }
    });
  });
  refreshIcons();
}

function renderUsers() {
  const host = document.getElementById("users-list");
  if (!host) return;
  const query = document.getElementById("user-search")?.value.toLowerCase() || "";
  const filtered = users.filter((user) => `${user.fullname} ${user.email} ${user.phone}`.toLowerCase().includes(query));
  host.innerHTML = filtered.length
    ? filtered
        .map(
          (user) => `
            <article class="user-card">
              <div class="booking-head">
                <div>
                  <h3>${escapeHTML(user.fullname || "User")}</h3>
                  <p>${escapeHTML(user.email || "")} · ${escapeHTML(user.phone || "No phone")}</p>
                </div>
                <span class="role-badge">${escapeHTML(user.role || "client")}</span>
              </div>
            </article>
          `
        )
        .join("")
    : emptyState("users", "No users found", "Registered users will appear here.");
}

function renderMessages() {
  const host = document.getElementById("message-list");
  if (!host) return;
  host.innerHTML = messages.length
    ? messages
        .map(
          (message) => `
            <article class="message-card">
              <div class="booking-head">
                <div>
                  <h3>${escapeHTML(message.subject)}</h3>
                  <p>${escapeHTML(message.fullname)} · ${escapeHTML(message.email)}</p>
                </div>
                <span class="table-muted">${readableDate(message.createdAt)}</span>
              </div>
              <p>${escapeHTML(message.message)}</p>
            </article>
          `
        )
        .join("")
    : emptyState("mail", "No messages yet", "Contact form messages will appear here.");
}

function fillServiceForm(serviceId) {
  const form = document.getElementById("service-form");
  const service = services.find((item) => item.id === serviceId);
  if (!form || !service) return;

  editingServiceId = serviceId;
  form.name.value = service.name;
  form.category.value = service.category;
  form.price.value = service.price;
  form.duration.value = service.duration;
  form.imageUrl.value = service.imageUrl;
  form.description.value = service.description;
  document.getElementById("service-form-title").textContent = "Edit Service";
  document.getElementById("service-submit-label").textContent = "Save Changes";
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetServiceForm() {
  const form = document.getElementById("service-form");
  editingServiceId = null;
  form?.reset();
  document.getElementById("service-form-title").textContent = "Add Service";
  document.getElementById("service-submit-label").textContent = "Add Service";
}

async function loadDashboardData() {
  [services, bookings, users, messages] = await Promise.all([listServices(), listBookings(), listUsers(), listMessages()]);
  renderStats(await getDashboardStats());
  renderBookings();
  renderServices();
  renderUsers();
  renderMessages();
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

function initServiceForm() {
  const form = document.getElementById("service-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("button[type='submit']");
    const data = Object.fromEntries(new FormData(form));
    const file = form.imageFile.files[0];
    setButtonLoading(submit, true, "Saving");

    try {
      if (editingServiceId) {
        await updateService(editingServiceId, data, file);
        showToast("Service updated.");
      } else {
        await createService(data, file);
        showToast("Service added.");
      }
      resetServiceForm();
      await loadDashboardData();
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setButtonLoading(submit, false);
    }
  });

  document.getElementById("reset-service-form")?.addEventListener("click", resetServiceForm);
}

function initFilters() {
  document.getElementById("booking-status-filter")?.addEventListener("change", renderBookings);
  document.getElementById("user-search")?.addEventListener("input", renderUsers);
  document.getElementById("seed-data")?.addEventListener("click", async (event) => {
    setButtonLoading(event.currentTarget, true, "Loading samples");
    try {
      await seedSampleData();
      showToast(usingFirebase ? "Sample services and gallery have been written to Firestore." : "Demo data has been restored.");
      await loadDashboardData();
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setButtonLoading(event.currentTarget, false);
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  adminUser = await guardPage("admin");
  if (!adminUser) return;

  document.getElementById("admin-name").textContent = adminUser.fullname || "Administrator";
  initTabs();
  initServiceForm();
  initFilters();
  await loadDashboardData();
  refreshIcons();
});
