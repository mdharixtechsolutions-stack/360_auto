# 360Auto Signed APK Release Directory

Place your signed Admin release APK built via Expo EAS (`cd mobile && npm run build:apk`) or Capacitor (`npm run cap:build:apk`) in this directory. Preferred names are `360Auto-Admin.apk` and `360Auto.apk`; other `.apk` files are also inspected.

```
server/releases/360Auto-Admin.apk
```

Set `APK_STORAGE_DIR` to use another directory (relative to the project root or an absolute path). `APP_APK_FILE_PATH`, when set, is inspected first. `GET /api/apk-releases/latest` reports verified file metadata; `GET /api/apk-releases/latest/download` streams a verified local file with its actual size and SHA-256 headers. A valid local APK takes precedence. If no valid local file exists, a valid HTTPS `APP_APK_DOWNLOAD_URL` (or release URL) receives a 302 redirect. Missing or invalid files without an HTTPS fallback return an uncached `APK_NOT_READY` JSON response.

Verify a release candidate before installing it:

```powershell
npm run verify:apk -- "C:\path\to\360Auto-signed.apk"
npm run verify:apk -- "C:\path\to\360Auto-signed.apk" --install
```

The helper prints the candidate's SHA-256. `--install` copies a verified file into the configured APK directory; if a destination already exists, add `--replace` to preserve the previous APK as a timestamped backup. The checks cover the required ZIP magic, file size, and SHA-256; have your signing/build pipeline verify the APK signing certificate as well.
