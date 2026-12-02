# Maono Log Keeper

Visitor check-in for multiple offices. Administrators set up offices, build check-in forms and create receptionist accounts; receptionists sign in to check visitors in and out. Every change is recorded in an activity log.

Built with Next.js (App Router), shadcn/ui and Firebase (Authentication and Cloud Firestore).

## Run it

Requires Node.js 24 (22.12 or later also works locally; the Firebase Admin SDK does not load on Node 20).

```bash
npm install
npm run dev      # http://localhost:3000
```

`npm run build` then `npm start` runs the production build.

### Environment

Set these in `.env` (already present for local development):

| Variable | Purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID` | The Firebase project. |
| `FIREBASE_API_KEY` | Web API key, used on the server to check passwords. |
| `FIREBASE_ADMIN_UIDS` | Comma-separated Firebase Auth UIDs that become administrators the first time they sign in. Only needed to get the first administrator in. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to a service-account key. Not needed where the host supplies credentials (Google Cloud, Firebase App Hosting). |
| `FIREBASE_SERVICE_ACCOUNT` | The service-account key itself (the JSON, or base64 of it), for hosts with no key file such as Vercel. Takes priority over the path above. |

The service account needs the **Cloud Datastore User** and **Firebase Authentication Admin** roles.

### First administrator

Create a user under **Authentication → Users** in the Firebase Console, then run `npm run set-admin -- their@email.com`. That person signs in at `/login` and creates everything else, including other administrators, from inside the app.

### Demo data

`npm run seed` creates three offices, four forms, three receptionists and about ten weeks of visits, and prints the receptionists' sign-in details. `npm run seed:visits` replaces only the demo visits with a fresh set. `npm run seed:clean` removes all of it, along with anything recorded at the demo offices.

## Who can do what

| | Administrator | Receptionist |
| --- | --- | --- |
| Create, edit and delete offices | Yes | No |
| Create and delete form templates, assign them to offices | Yes | No |
| Edit a form's name, description and fields | Any template, or any office's version | Their own office's version |
| Create, move, disable and delete receptionists | Yes | No |
| Create, disable and delete other administrators | Yes | No |
| Check visitors in and out | At any office | At their own office |
| See visitors and a visitor's history | All offices | Their own office |
| See reports | All offices, or one at a time | Their own office |
| See the activity log | Yes | No |

## Forms: templates and office versions

A form is a shared template that an administrator assigns to offices. The first time a form is edited *for an office* (which is what a receptionist's edit always is), that office gets its own version; the template and every other office are untouched. "Reset to standard" discards an office's version. Assignment and active/inactive always belong to the template, and unassigning an office removes its version.

## Visitor history and reports

Each form field can be marked with what it means in **Used in reports as**: the visitor's name, the reason for the visit, their company, or who they are visiting. Left on automatic, the field's label decides (a field called "Reason for visit" is the reason). Those answers are stored on every visit.

- **Visitor history** (open a visit on the Visitors page, or pick a name under Reports) lists every visit recorded under that name, with the reason, who they came to see and how long they stayed. Visitors are matched by name, so two people with the same name appear together.
- **Reports** covers the last 7, 30 or 90 days: visits per day, reasons for visit, new and returning visitors, arrivals by hour and by weekday, busy times, length of stay, forms used, most frequent visitors, companies and who is being visited. Administrators also see visits by office and check-ins by receptionist. Every chart has a table view.

Visits recorded before these fields existed can be filled in with `npm run backfill-visits`.

## How it works

There is no separate backend. The browser never talks to Firebase directly:

- **Sign-in** is a Server Action. It checks the password with Firebase Authentication and sets an HTTP-only session cookie (12 hours).
- **Roles are Firebase custom claims** (`role: "admin"` or `role: "receptionist"`) on the account. The `users` collection holds the profile: name, office, disabled.
- **Every page and every Server Action** verifies that cookie with the Firebase Admin SDK and reads the role claim before doing anything (`src/lib/session.ts`, `src/lib/action-helpers.ts`).
- **Firestore** is reached only through the Admin SDK, so `firestore.rules` denies all client access.
- **The activity log** entry for a database change is written in the same batch or transaction as the change (`src/lib/audit.ts`), so the change cannot be saved without it. Account actions handled by Firebase Authentication (sign-in, password resets) are logged straight after they succeed.

### Firestore collections

| Collection | Contents |
| --- | --- |
| `users` | Profile for each account: `name`, `officeId`, `disabled`, and a copy of the role for listing. |
| `offices` | `name`, `location`. |
| `forms` | Templates: `name`, `description`, `fields[]`, `officeIds[]`, `active`. |
| `formOverrides` | An office's own version of a template: `formId`, `officeId`, `name`, `description`, `fields[]`. |
| `visits` | The answers given, office, form name, arrival and departure times, who recorded them, and the visitor's name, reason, company and host picked out of the answers. |
| `logs` | Activity log: who did what, when, with a list of what changed. |

No composite indexes are required.

### Project layout

```
src/app/(app)/      Signed-in pages (dashboard, offices, forms, receptionists, admins, check-in, visitors, reports, logs, profile, settings)
src/app/actions/    Server Actions: every write goes through these
src/app/login/      Sign-in page
src/components/     App shell (sidebar, header, user menu) and feature views; ui/ holds shadcn components
src/lib/            Firebase Admin setup, session, data queries, validation, audit log
scripts/            set-admin, demo-data and backfill scripts
legacy/             The previous plain Node server, kept for reference; not used by the app
```

## Deploying

Any host that runs Next.js on Node 22.12 or later works; `package.json` asks for Node 24, which Vercel picks up automatically. On Firebase App Hosting or Cloud Run the service account is provided automatically, so leave `GOOGLE_APPLICATION_CREDENTIALS` unset there. On Vercel, set `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_ADMIN_UIDS` and `FIREBASE_SERVICE_ACCOUNT` as environment variables. Serve over HTTPS: the session cookie is marked `Secure` in production.
