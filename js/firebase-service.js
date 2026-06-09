import { auth, db, storage, isFirebaseConfigured } from "../firebase/firebase-config.js";
import { sampleGallery, sampleServices } from "./data.js";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
  getDownloadURL,
  ref,
  uploadBytes
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";

export const usingFirebase = isFirebaseConfigured;

const STORE = {
  users: "luxestudio_users",
  services: "luxestudio_services",
  gallery: "luxestudio_gallery",
  bookings: "luxestudio_bookings",
  messages: "luxestudio_messages",
  currentUser: "luxestudio_current_user"
};

const activeStatuses = ["Pending", "Approved"];
const inactiveStatuses = ["Rejected", "Completed", "Cancelled"];
const authListeners = new Set();
const defaultServiceImage =
  "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=85";

function todayISO(offsetDays = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readStore(key) {
  return JSON.parse(localStorage.getItem(key) || "[]");
}

function writeStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function stripPassword(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
}

function normalizeTimestamp(value) {
  if (!value) return value;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  return value;
}

function normalizeDoc(snapshot) {
  const data = snapshot.data();
  return Object.fromEntries(
    Object.entries({ id: snapshot.id, ...data }).map(([key, value]) => [key, normalizeTimestamp(value)])
  );
}

function notifyLocalAuth() {
  const user = getLocalCurrentUser();
  authListeners.forEach((listener) => listener(user));
}

function getLocalCurrentUser() {
  const uid = localStorage.getItem(STORE.currentUser);
  if (!uid) return null;
  return stripPassword(readStore(STORE.users).find((user) => user.uid === uid));
}

function initializeDemoStore() {
  const createdAt = new Date().toISOString();

  if (!localStorage.getItem(STORE.users)) {
    writeStore(STORE.users, [
      {
        uid: "demo-admin",
        fullname: "Studio Administrator",
        email: "admin@luxestudio.com",
        phone: "0800 111 2222",
        role: "admin",
        password: "Admin123!",
        createdAt
      },
      {
        uid: "demo-client",
        fullname: "Demo Client",
        email: "client@luxestudio.com",
        phone: "0800 333 4444",
        role: "client",
        password: "Client123!",
        createdAt
      }
    ]);
  }

  if (!localStorage.getItem(STORE.services)) {
    writeStore(
      STORE.services,
      sampleServices.map((service) => ({ ...service, createdAt }))
    );
  }

  if (!localStorage.getItem(STORE.gallery)) {
    writeStore(
      STORE.gallery,
      sampleGallery.map((image) => ({ ...image, uploadedAt: createdAt }))
    );
  }

  if (!localStorage.getItem(STORE.bookings)) {
    writeStore(STORE.bookings, [
      {
        id: "booking-demo-1",
        userId: "demo-client",
        userName: "Demo Client",
        userEmail: "client@luxestudio.com",
        serviceId: "svc-bridal-makeup",
        serviceName: "Bridal Makeup",
        serviceCategory: "Make-Up",
        bookingDate: todayISO(7),
        bookingTime: "10:00",
        status: "Pending",
        price: 95000,
        createdAt
      },
      {
        id: "booking-demo-2",
        userId: "demo-client",
        userName: "Demo Client",
        userEmail: "client@luxestudio.com",
        serviceId: "svc-studio-photo",
        serviceName: "Studio Photography",
        serviceCategory: "Photography",
        bookingDate: todayISO(14),
        bookingTime: "14:00",
        status: "Approved",
        price: 50000,
        createdAt
      }
    ]);
  }

  if (!localStorage.getItem(STORE.messages)) {
    writeStore(STORE.messages, []);
  }
}

if (!usingFirebase) {
  initializeDemoStore();
}

export function onUserChange(callback) {
  if (usingFirebase) {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        callback(null);
        return;
      }
      const userSnap = await getDoc(doc(db, "users", firebaseUser.uid));
      const profile = userSnap.exists()
        ? normalizeDoc(userSnap)
        : {
            uid: firebaseUser.uid,
            fullname: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Client",
            email: firebaseUser.email,
            role: "client"
          };
      callback(profile);
    });
  }

  authListeners.add(callback);
  callback(getLocalCurrentUser());
  return () => authListeners.delete(callback);
}

export async function getCurrentUser() {
  if (usingFirebase) {
    return new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        unsubscribe();
        if (!firebaseUser) {
          resolve(null);
          return;
        }
        const userSnap = await getDoc(doc(db, "users", firebaseUser.uid));
        resolve(userSnap.exists() ? normalizeDoc(userSnap) : null);
      });
    });
  }

  return getLocalCurrentUser();
}

export async function registerUser({ fullname, email, phone, password }) {
  const cleanEmail = email.trim().toLowerCase();

  if (usingFirebase) {
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    await updateProfile(credential.user, { displayName: fullname.trim() });
    const profile = {
      uid: credential.user.uid,
      fullname: fullname.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      role: "client",
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, "users", credential.user.uid), profile);
    return { ...profile, createdAt: new Date().toISOString() };
  }

  const users = readStore(STORE.users);
  if (users.some((user) => user.email.toLowerCase() === cleanEmail)) {
    throw new Error("An account with this email already exists.");
  }

  const user = {
    uid: generateId("user"),
    fullname: fullname.trim(),
    email: cleanEmail,
    phone: phone.trim(),
    role: "client",
    password,
    createdAt: new Date().toISOString()
  };
  users.push(user);
  writeStore(STORE.users, users);
  localStorage.setItem(STORE.currentUser, user.uid);
  notifyLocalAuth();
  return stripPassword(user);
}

export async function loginUser(email, password) {
  const cleanEmail = email.trim().toLowerCase();

  if (usingFirebase) {
    await signInWithEmailAndPassword(auth, cleanEmail, password);
    return getCurrentUser();
  }

  const user = readStore(STORE.users).find(
    (item) => item.email.toLowerCase() === cleanEmail && item.password === password
  );

  if (!user) {
    throw new Error("Invalid email or password.");
  }

  localStorage.setItem(STORE.currentUser, user.uid);
  notifyLocalAuth();
  return stripPassword(user);
}

export async function logoutUser() {
  if (usingFirebase) {
    await signOut(auth);
    return;
  }

  localStorage.removeItem(STORE.currentUser);
  notifyLocalAuth();
}

export async function updateProfileData(data) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please login to update your profile.");

  const payload = {
    fullname: data.fullname.trim(),
    phone: data.phone.trim(),
    updatedAt: usingFirebase ? serverTimestamp() : new Date().toISOString()
  };

  if (usingFirebase) {
    await updateDoc(doc(db, "users", user.uid), payload);
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: payload.fullname });
    }
    return { ...user, ...payload, updatedAt: new Date().toISOString() };
  }

  const users = readStore(STORE.users).map((item) => (item.uid === user.uid ? { ...item, ...payload } : item));
  writeStore(STORE.users, users);
  notifyLocalAuth();
  return getLocalCurrentUser();
}

export async function listUsers() {
  if (usingFirebase) {
    const snapshot = await getDocs(collection(db, "users"));
    return snapshot.docs.map(normalizeDoc).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  return readStore(STORE.users).map(stripPassword);
}

export async function listServices() {
  if (usingFirebase) {
    const snapshot = await getDocs(collection(db, "services"));
    return snapshot.docs.map(normalizeDoc).sort((a, b) => a.name.localeCompare(b.name));
  }

  return readStore(STORE.services).sort((a, b) => a.name.localeCompare(b.name));
}

async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

async function uploadImage(file, folder = "services") {
  if (!file) return "";

  if (usingFirebase) {
    const safeName = file.name.replace(/[^a-z0-9._-]/gi, "-").toLowerCase();
    const imageRef = ref(storage, `${folder}/${Date.now()}-${safeName}`);
    const result = await uploadBytes(imageRef, file);
    return getDownloadURL(result.ref);
  }

  return fileToDataUrl(file);
}

function servicePayload(data, imageUrl = "") {
  return {
    name: data.name.trim(),
    description: data.description.trim(),
    price: Number(data.price),
    duration: data.duration.trim(),
    category: data.category,
    imageUrl: imageUrl || data.imageUrl?.trim() || defaultServiceImage,
    updatedAt: usingFirebase ? serverTimestamp() : new Date().toISOString()
  };
}

export async function createService(data, file) {
  const imageUrl = await uploadImage(file, "services");
  const payload = {
    ...servicePayload(data, imageUrl),
    createdAt: usingFirebase ? serverTimestamp() : new Date().toISOString()
  };

  if (usingFirebase) {
    const refDoc = await addDoc(collection(db, "services"), payload);
    return { id: refDoc.id, ...payload, createdAt: new Date().toISOString() };
  }

  const services = readStore(STORE.services);
  const service = { id: generateId("svc"), ...payload };
  services.push(service);
  writeStore(STORE.services, services);
  return service;
}

export async function updateService(serviceId, data, file) {
  const current = (await listServices()).find((service) => service.id === serviceId);
  if (!current) throw new Error("Service not found.");

  const imageUrl = file ? await uploadImage(file, "services") : data.imageUrl || current.imageUrl;
  const payload = servicePayload({ ...data, imageUrl }, imageUrl);

  if (usingFirebase) {
    await updateDoc(doc(db, "services", serviceId), payload);
    return { id: serviceId, ...current, ...payload, updatedAt: new Date().toISOString() };
  }

  const services = readStore(STORE.services).map((service) =>
    service.id === serviceId ? { ...service, ...payload } : service
  );
  writeStore(STORE.services, services);
  return services.find((service) => service.id === serviceId);
}

export async function deleteService(serviceId) {
  if (usingFirebase) {
    await deleteDoc(doc(db, "services", serviceId));
    return;
  }

  writeStore(
    STORE.services,
    readStore(STORE.services).filter((service) => service.id !== serviceId)
  );
}

export async function listGallery() {
  if (usingFirebase) {
    const snapshot = await getDocs(collection(db, "gallery"));
    const items = snapshot.docs.map(normalizeDoc);
    return items.length ? items : sampleGallery;
  }

  return readStore(STORE.gallery);
}

export async function sendMessage(data) {
  const payload = {
    fullname: data.fullname.trim(),
    email: data.email.trim().toLowerCase(),
    subject: data.subject.trim(),
    message: data.message.trim(),
    createdAt: usingFirebase ? serverTimestamp() : new Date().toISOString()
  };

  if (usingFirebase) {
    const messageRef = await addDoc(collection(db, "messages"), payload);
    return { id: messageRef.id, ...payload, createdAt: new Date().toISOString() };
  }

  const messages = readStore(STORE.messages);
  const message = { id: generateId("msg"), ...payload };
  messages.push(message);
  writeStore(STORE.messages, messages);
  return message;
}

export async function listMessages() {
  if (usingFirebase) {
    const snapshot = await getDocs(collection(db, "messages"));
    return snapshot.docs.map(normalizeDoc).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  return readStore(STORE.messages).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function slotId(serviceId, bookingDate, bookingTime) {
  return `${serviceId}_${bookingDate}_${bookingTime.replace(":", "")}`;
}

export async function checkAvailability(serviceId, bookingDate, bookingTime) {
  if (usingFirebase) {
    const snapshot = await getDoc(doc(db, "bookingSlots", slotId(serviceId, bookingDate, bookingTime)));
    if (!snapshot.exists()) return true;
    return inactiveStatuses.includes(snapshot.data().status);
  }

  return !readStore(STORE.bookings).some((booking) => {
    return (
      booking.serviceId === serviceId &&
      booking.bookingDate === bookingDate &&
      booking.bookingTime === bookingTime &&
      activeStatuses.includes(booking.status)
    );
  });
}

export async function createBooking({ serviceId, bookingDate, bookingTime }) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please login before booking an appointment.");

  const bookingDay = new Date(`${bookingDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (bookingDay < today) throw new Error("Please select today or a future date.");

  const services = await listServices();
  const service = services.find((item) => item.id === serviceId);
  if (!service) throw new Error("Selected service was not found.");

  if (usingFirebase) {
    const bookingRef = doc(collection(db, "bookings"));
    const bookingSlotRef = doc(db, "bookingSlots", slotId(serviceId, bookingDate, bookingTime));

    await runTransaction(db, async (transaction) => {
      const slot = await transaction.get(bookingSlotRef);
      if (slot.exists() && activeStatuses.includes(slot.data().status)) {
        throw new Error("This date and time is already booked.");
      }

      const booking = {
        userId: user.uid,
        userName: user.fullname,
        userEmail: user.email,
        serviceId,
        serviceName: service.name,
        serviceCategory: service.category,
        bookingDate,
        bookingTime,
        status: "Pending",
        price: Number(service.price),
        createdAt: serverTimestamp()
      };

      transaction.set(bookingRef, booking);
      transaction.set(bookingSlotRef, {
        bookingId: bookingRef.id,
        userId: user.uid,
        serviceId,
        bookingDate,
        bookingTime,
        status: "Pending",
        updatedAt: serverTimestamp()
      });
    });

    return { id: bookingRef.id };
  }

  const available = await checkAvailability(serviceId, bookingDate, bookingTime);
  if (!available) throw new Error("This date and time is already booked.");

  const bookings = readStore(STORE.bookings);
  const booking = {
    id: generateId("booking"),
    userId: user.uid,
    userName: user.fullname,
    userEmail: user.email,
    serviceId,
    serviceName: service.name,
    serviceCategory: service.category,
    bookingDate,
    bookingTime,
    status: "Pending",
    price: Number(service.price),
    createdAt: new Date().toISOString()
  };
  bookings.push(booking);
  writeStore(STORE.bookings, bookings);
  return booking;
}

export async function listBookings({ userId } = {}) {
  if (usingFirebase) {
    const bookingQuery = userId
      ? query(collection(db, "bookings"), where("userId", "==", userId))
      : collection(db, "bookings");
    const snapshot = await getDocs(bookingQuery);
    const bookings = snapshot.docs.map(normalizeDoc);
    return bookings
      .filter((booking) => !userId || booking.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  return readStore(STORE.bookings)
    .filter((booking) => !userId || booking.userId === userId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function updateBookingStatus(bookingId, status) {
  if (usingFirebase) {
    const bookingRef = doc(db, "bookings", bookingId);
    const snapshot = await getDoc(bookingRef);
    if (!snapshot.exists()) throw new Error("Booking not found.");

    const booking = normalizeDoc(snapshot);
    await updateDoc(bookingRef, { status, updatedAt: serverTimestamp() });
    await setDoc(
      doc(db, "bookingSlots", slotId(booking.serviceId, booking.bookingDate, booking.bookingTime)),
      {
        bookingId,
        userId: booking.userId,
        serviceId: booking.serviceId,
        bookingDate: booking.bookingDate,
        bookingTime: booking.bookingTime,
        status,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return { ...booking, status };
  }

  const bookings = readStore(STORE.bookings).map((booking) =>
    booking.id === bookingId ? { ...booking, status, updatedAt: new Date().toISOString() } : booking
  );
  writeStore(STORE.bookings, bookings);
  return bookings.find((booking) => booking.id === bookingId);
}

export async function cancelBooking(bookingId) {
  const user = await getCurrentUser();
  const visibleBookings = user?.role === "admin" ? await listBookings() : await listBookings({ userId: user?.uid });
  const booking = visibleBookings.find((item) => item.id === bookingId);
  if (!booking) throw new Error("Booking not found.");
  if (user?.role !== "admin" && booking.userId !== user?.uid) throw new Error("You cannot cancel this booking.");
  if (booking.status === "Completed") throw new Error("Completed bookings cannot be cancelled.");
  return updateBookingStatus(bookingId, "Cancelled");
}

export async function getDashboardStats() {
  const [users, bookings] = await Promise.all([listUsers().catch(() => []), listBookings().catch(() => [])]);
  return {
    users: users.length,
    bookings: bookings.length,
    pending: bookings.filter((booking) => booking.status === "Pending").length,
    approved: bookings.filter((booking) => booking.status === "Approved").length,
    completed: bookings.filter((booking) => booking.status === "Completed").length
  };
}

export async function seedSampleData() {
  if (usingFirebase) {
    await Promise.all(
      sampleServices.map((service) => {
        const { id, ...payload } = service;
        return setDoc(doc(db, "services", id), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      })
    );
    await Promise.all(
      sampleGallery.map((image) => {
        const { id, ...payload } = image;
        return setDoc(doc(db, "gallery", id), { ...payload, uploadedAt: serverTimestamp() });
      })
    );
    return;
  }

  localStorage.removeItem(STORE.services);
  localStorage.removeItem(STORE.gallery);
  initializeDemoStore();
}
