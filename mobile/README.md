# 360Auto Android CRM

The Android client uses React Native screens and calls the existing Node/Express API. The backend remains responsible for authentication, role permissions, branch and book scope, finance calculations, and database writes. The Android app never connects directly to MySQL.

## Configure the API

The default API origin is `https://360auto.harixtechsolutions.com`. Set `EXPO_PUBLIC_API_URL` before creating a build when the CRM backend is hosted elsewhere.

For an Android emulator running the backend on the development computer, use `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`. A physical device must use a reachable LAN address or HTTPS host. The backend and database must be running for CRM data and write operations.

## Run on Android

```bash
npm install
npm start
```

Press `a` in the Expo terminal to launch an Android emulator. Build an installable APK with:

```bash
npx eas login
npm run build:apk
```

The API URL is captured in the APK at build time. Build a new APK after changing `EXPO_PUBLIC_API_URL`.

## Native app structure

- `App.js` restores the mobile session and starts login or the CRM shell.
- `src/screens/MobileCrmShell.js` provides the mobile navigation and CRM module views.
- `src/screens/CollectionScreen.js` handles EMI collection, receipt creation, UPI QR, PTP entry, and offline receipt queueing.
- `src/services/api.js` calls the authenticated backend API and refreshes sessions.
- `src/services/offlineQueue.js` stores mobile collection events for later synchronization.

Use HTTPS for client deployments. The HTTP emulator URL is for local development only.
