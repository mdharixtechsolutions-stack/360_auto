<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# 360Auto ERP

This contains everything you need to run your app locally.

## Run Locally

**Prerequisites:** Node.js and MySQL 8.0. The backend entry point is `server/index.js`; `npm run dev` already starts that file.

Run these commands from the project root in **Command Prompt**:

```bat
net start MySQL80
if not exist .env copy .env.example .env
notepad .env
npm install
mysql -u root -p < server\db\schema.sql
mysql -u root -p < server\db\seed.sql
mysql -u root -p auto360_erp < server\db\migrations\001_branch_book_scope.sql
mysql -u root -p auto360_erp < server\db\migrations\002_vehicle_condition_fields.sql
mysql -u root -p auto360_erp < server\db\migrations\003_loan_import_batches.sql
node server\syntax-check.js
npm run build
npm run dev
```

`002_vehicle_condition_fields.sql` adds the normalized new/used vehicle columns for databases created before this workflow. `003_loan_import_batches.sql` adds branch/book-scoped import idempotency records. The canonical schema includes both for fresh installs.

Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and a stable `JWT_SECRET` in `.env` before starting the server. If the Windows MySQL service has a different name, use that service name with `net start`. The first backend start bootstraps the application collections in MySQL and imports an existing v7 `server\data\db.json` once, if present.

If MySQL is not installed, install MySQL Server 8.0 and then start its service from an elevated Command Prompt with `net start MySQL80`. With XAMPP, install it, open `C:\xampp\xampp-control.exe`, click **Start** beside **MySQL**, and import using `C:\xampp\mysql\bin\mysql.exe -u root -p < server\db\schema.sql` followed by the same command with `seed.sql`. If the MySQL root account has no password, press Enter at the password prompt.

The mobile app source and SQLite offline queue are under `mobile\`. A signed APK is not checked in; build one with `cd mobile && npm run build:apk` or `npm run cap:build:apk` from the project root.

## Web App Installation and Company Branding

The web app includes a PWA manifest, offline app-shell service worker, and an in-app install prompt. Install prompts are available in supported browsers when served from HTTPS or `localhost`; the service worker is registered by the production build. For a local production-mode run after building, use PowerShell:

```powershell
$env:NODE_ENV = "production"
npm start
```

Admins can update the display name and upload a PNG, JPEG, or WebP logo (up to 2 MB) from **Settings → Company Profile**. The image is stored under `server\uploads\company\`; its URL is saved with the company profile in the MySQL-backed application data.

## Loan Import, Filters, and Exports

On the Vehicle Loans or Mortgage Loans screen, choose **Import Loans** to download a CSV/XLSX template, run a dry-run validation, and commit a valid batch. Imports are limited to 500 rows, must reference customers in the active branch and accounting book, and are committed atomically. Imported balances create loans and schedules without creating disbursement vouchers or ledger postings. The server stores a branch/book-scoped idempotency key in `loan_import_batches`; apply migration `003_loan_import_batches.sql` to an existing database before using imports.

Loan and customer date ranges are queried from MySQL using the active branch/book scope. New customer records receive a creation timestamp. Legacy customers without a stored creation timestamp are omitted from bounded customer date ranges until their date is backfilled. CSV and XLSX exports include the active search, date, loan-type, and vehicle-condition filters.

## Verification

From the project root, run the full local verification set:

```powershell
node server\syntax-check.js
npm run build
npm test
```

`npm test` includes unit tests and frontend artifact/print-export smoke checks. MySQL integration tests are skipped unless a disposable test database is configured with `MYSQL_TEST_DB_HOST`, `MYSQL_TEST_DB_USER`, and `MYSQL_TEST_DB_NAME` (optionally `MYSQL_TEST_DB_PORT`, `MYSQL_TEST_DB_PASSWORD`, and `MYSQL_TEST_JWT_SECRET`). Then run:

```powershell
$env:MYSQL_TEST_DB_HOST = "127.0.0.1"
$env:MYSQL_TEST_DB_PORT = "3306"
$env:MYSQL_TEST_DB_USER = "root"
$env:MYSQL_TEST_DB_PASSWORD = ""
$env:MYSQL_TEST_DB_NAME = "auto360_erp_test"
npm run test:integration
```

Use only a disposable test database; integration tests create and restore test records. Start the server separately and check database connectivity with:

```powershell
npm run dev
Invoke-RestMethod http://127.0.0.1:3000/api/health
```
