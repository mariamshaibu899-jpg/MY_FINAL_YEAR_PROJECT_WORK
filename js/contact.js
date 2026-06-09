import { setButtonLoading, showToast } from "./app.js";
import { sendMessage } from "./firebase-service.js";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("contact-form");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector("button[type='submit']");
    const data = Object.fromEntries(new FormData(form));

    if (data.message.trim().length < 10) {
      showToast("Please enter a message with at least 10 characters.", "warning");
      return;
    }

    setButtonLoading(submit, true, "Sending message");
    try {
      await sendMessage(data);
      form.reset();
      showToast("Your message has been sent to the studio.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setButtonLoading(submit, false);
    }
  });
});
