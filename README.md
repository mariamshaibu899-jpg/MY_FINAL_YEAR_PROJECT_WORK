# LuxeStudio Booking

Photoshoot and Make-Up Booking System built with HTML5, CSS3, vanilla JavaScript, Firebase Authentication, Firestore, Storage, and Hosting.

## Features

- Public pages: Home, About, Services, Gallery, Contact, Login, Register
- Client features: registration, login, profile management, booking creation, booking history, cancellation, status tracking
- Admin features: dashboard statistics, manage bookings, manage services, view users, view contact messages
- Booking statuses: Pending, Approved, Rejected, Completed, Cancelled
- Double-booking prevention with deterministic `bookingSlots` documents
- Light and dark mode, responsive layouts, toast notifications, loading states, empty states, and confirmation prompts
- Demo mode with seeded local data when Firebase credentials are not configured

## Demo Accounts

- Admin: `admin@luxestudio.com` / `Admin123!`
- Client: `client@luxestudio.com` / `Client123!`

These accounts work in local demo mode. In Firebase mode, create real accounts and assign the first admin role in Firestore.

## Firebase Setup

1. Create a Firebase project.
2. Enable Authentication with Email/Password provider.
3. Create a Firestore database.
4. Enable Firebase Storage.
5. Copy the web app config into `firebase/firebase-config.js`.
6. Register your first admin user through the app.
7. In Firestore, open `users/{uid}` for that user and change `role` from `client` to `admin`.
8. Login as admin and click `Load Sample Data` to seed services and gallery.

## Firestore Collections

- `users`: `uid`, `fullname`, `email`, `phone`, `role`, `createdAt`
- `services`: `name`, `description`, `price`, `duration`, `category`, `imageUrl`
- `bookings`: `userId`, `serviceId`, `bookingDate`, `bookingTime`, `status`, `createdAt`
- `bookingSlots`: internal collection for slot availability
- `gallery`: `imageUrl`, `category`, `uploadedAt`
- `messages`: `fullname`, `email`, `subject`, `message`, `createdAt`

## Deploy

```bash
firebase login
firebase init hosting firestore storage
firebase deploy
```

The project already includes `firebase.json`, `firestore.rules`, `firestore.indexes.json`, and `storage.rules`.

## Local Preview

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`.
