# Maono Log Keeper

A responsive visitor desk and password-protected administration for multiple branches. The server can use local SQLite or Cloud Firestore with Firebase Authentication.

## Run locally

Requires Node.js 24 or later. Run `npm ci` to install the Firebase dependency.

1. Set `ADMIN_PASSWORD` to a password of at least 12 characters in a local `.env` file or export it in your shell.
2. Run `npm start`.
3. Open `http://127.0.0.1:3000`. Choose **Admin** to configure branches and forms or review the visitor log.

The default Main office includes a starter check-in form. Admins can add branches and give each branch its own forms. Fields support short text, long text, email, phone, number and date. Visitors receive a checkout code only when their branch enables checkout. Outstanding codes remain usable after checkout is disabled; historic log entries retain the form and answers used when the visit was recorded.

The server binds to loopback by default. For shared access, serve it behind HTTPS, set `SECURE_COOKIES=1`, and configure `HOST` and `PORT` as needed for your host and proxy. Keep the SQLite data directory private and persistent. The default database path is `data/log-keeper.sqlite`; use `LOG_DB` to override it.

## Firebase mode

The Firebase project is `maono-log-keeper`. Its default Cloud Firestore database is in Johannesburg (`africa-south1`) and starts with client reads and writes denied. Email/password sign-in is enabled. The Node server serves the website and handles check-in, checkout and admin requests over the same origin. Run it on your chosen Node hosting service when you are ready.

1. Create the intended administrator in the Firebase Console under **Authentication → Users**. Copy the account's UID.
2. Configure Application Default Credentials for the Node server. On Google Cloud, attach a dedicated service account. On an external host, configure workload identity or inject the credentials through the host's secret manager. For a credentials file, `GOOGLE_APPLICATION_CREDENTIALS` points to its path on the server. Grant the server identity the **Cloud Datastore User** and **Firebase Authentication Admin** roles in the Log Keeper project.
3. Set `LOG_BACKEND=firebase`, `FIREBASE_PROJECT_ID=maono-log-keeper`, `FIREBASE_API_KEY` from the registered web configuration and `FIREBASE_ADMIN_UIDS` to the administrator UID. For more than one administrator, separate UIDs with commas. Set `SECURE_COOKIES=1` on the HTTPS host.
4. Run `npm start` and use the Firebase account's email and password under **Admin**.

Firebase mode seeds the starter Main office on its first run. The local SQLite database remains usable in the default SQLite mode. Existing SQLite visits are not automatically copied to Firestore.

Run `npm test` for the local integration tests.
