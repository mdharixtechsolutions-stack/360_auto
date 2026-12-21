# 360Auto Companion Android APK (Pure JavaScript)

This repository uses **100% pure JavaScript (`.js` / `.jsx`) — zero TypeScript (`.ts` / `.tsx`)**.
A single signed Android APK automatically switches between **Admin / Superadmin / Manager** and **Collection Staff / Agent** screens based on login role.

## Option A (Recommended): React Native (Expo JS) + EAS Build
Supports offline SQLite queue sync (`expo-sqlite`), GPS check-in, camera KYC uploads, and Bluetooth 58mm/80mm thermal receipt printing.

```bash
cd mobile
npm install
npx eas login
# Preview / internal signed APK (android.buildType: "apk")
npx eas build --platform android --profile preview
# Production signed APK
npm run build:apk:prod
```

Files:
- `mobile/app.config.js` (dynamic Expo JS config)
- `mobile/eas.json` (APK build profiles)
- `mobile/babel.config.js` (Metro/Babel JS config)
- `mobile/src/services/offlineQueue.js` (SQLite + AsyncStorage fallback + Force Update check)

## Option B (Web Wrapper): Capacitor JS
Wraps the existing 360Auto React (`.jsx`) build from `dist/` directly into an Android APK.

```bash
# From repo root
npm install
npm install --save-dev @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleRelease
```

Files:
- `capacitor.config.js`
- `capacitor.config.json`

## Hosting the Signed APK for the Web Download Button
The Web UI (**Settings → Mobile App (APK)**) hits `/api/app-releases/latest/download`:
1. **Direct file hosting**: Place the signed binary at `server/releases/360Auto.apk` (or set `APP_APK_FILE_PATH`).
2. **External URL hosting**: Set `APP_APK_DOWNLOAD_URL` in `.env`, or paste the HTTPS artifact URL inside **Settings → Mobile App (APK)**.
3. Verify the checksum before publishing:
   ```bash
   sha256sum server/releases/360Auto.apk
   ```
