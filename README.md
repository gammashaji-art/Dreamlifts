# DreamLifts Ops (your own app)

One app, two ways to open it, same records:
- **Website**: `https://YOUR-GITHUB-NAME.github.io/dreamlifts/` on any computer or phone browser
- **Android APK**: opens the same website full screen, with GPS pins and WhatsApp invoice attach

Records live in **your Firebase project** (Google). Everyone signs in with email + password.
The owner sees everything. Operators see **Jobs** and **Customers** only, and can't delete or see costs.

## One-time setup

### 1. Firebase (console.firebase.google.com)
1. Create project `dreamlifts` (Analytics off).
2. **Authentication** → Get started → Email/Password → Enable. Users tab → Add user (your email + password).
3. **Firestore Database** → Create database → nearest location → Production mode.
4. **Firestore → Rules**: paste everything from `firestore.rules`, replace `PASTE_OWNER_EMAIL` with your email (lowercase), **Publish**.
5. Project settings ⚙️ → Your apps → Web (</>) → register `DreamLifts Ops` → copy the `firebaseConfig` values into `firebase-config.js`, and put your email in `DL_OWNER`.

### 2. GitHub (github.com)
1. New repository named **dreamlifts**, **Public** (free website hosting needs public; your records are NOT in it, only the app code).
2. Upload every file and folder from this zip (keep the folders, including `.github`).
3. Repository **Settings → Pages → Source: GitHub Actions**.
4. **Actions** tab → "Build website and APK" → Run workflow (it also runs on every upload).
5. When it's green: the website link is shown on the run page; the APK is under **Artifacts → DreamLifts-APK** (a zip with the .apk inside).

### 3. Move your records in
1. In the current claude.ai app: **Fleet → Backup → Download backup (.json)**.
2. Open the new website on your computer, sign in, tap the **DreamLifts logo** (top left) → **Load data file** → choose that file.

### 4. Add operators
Tap the logo → **Team logins** → add each operator's email as *Operator*.
Each operator installs the APK (or opens the website), taps **New operator? Set up login**, enters that email and chooses a password.

## Everyday
- **Account menu**: tap the logo (top left): sign out, change password, team logins, backup.
- **Backups**: download one at month end and keep it on Google Drive.
- **Offline**: the app keeps working with weak signal; changes sync when the phone is back online.
- **Updates**: when Claude sends a new `index.html`, upload it to the repository; the website and the APK both get it automatically (no reinstall).

## Files
| File | What it is |
|---|---|
| `index.html` | The app |
| `dl-firebase.js` | Login screen, team logins, backup, database link |
| `firebase-config.js` | Your Firebase project settings + owner email |
| `firestore.rules` | Who can read/change what (paste into Firebase) |
| `android/` | The Android app project (built by GitHub) |
| `android/app/dreamlifts.keystore` | Signing key so new APKs install over old ones. Keep it. |

Free limits (Firebase Spark plan): 50,000 reads and 20,000 writes per day, 1 GB stored. DreamLifts uses a tiny fraction.
