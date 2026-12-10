# calma-workspace

## Getting started

Requirements: Python 3.13, Node 22, MySQL 8.0.16+.

### Database
Run [`database/schema.sql`](database/schema.sql) in MySQL (e.g. MySQL Workbench). It **drops and recreates** `calma_workspace`.

Already have data? Add email verification without erasing anything with [`database/migration-email-verification.sql`](database/migration-email-verification.sql) (existing accounts are marked verified), and the receipt file column (US 4.3) with [`database/migration-receipt.sql`](database/migration-receipt.sql).

### Backend (FastAPI)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\pip install -r requirements.txt
copy .env.example .env   # then set your MySQL user/password, a JWT_SECRET and the SMTP_* email settings
.\venv\Scripts\uvicorn app.main:app --reload
```
API docs (Swagger): http://localhost:8000/docs

New clients get a 6-digit code by email and must enter it before they can log in, so the backend needs a real SMTP account (it does not start without `SMTP_*` in `.env`). With Gmail: turn on 2-step verification, create an app password at https://myaccount.google.com/apppasswords and put it in `SMTP_PASSWORD`.

Staff accounts can't sign up on the website (it always creates clients). Create the manager, and agents if needed, from `backend/`. The password is typed hidden in the terminal:
```powershell
.\venv\Scripts\python seed.py MANAGER manager@calma.tn
.\venv\Scripts\python seed.py TRACKING_AGENT suivi@calma.tn --first-name Sami --last-name Trabelsi
.\venv\Scripts\python seed.py PAYMENT_AGENT caisse@calma.tn --first-name Nadia --last-name "Ben Ali"
```
The payment agent lands on Paiements (record a payment, print the receipt; each receipt is also saved in `backend/receipts/`). The tracking agent lands on Planning du jour.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the backend and frontend lint and tests on every push.

Tests (no database needed) and lint:
```powershell
.\venv\Scripts\pytest
.\venv\Scripts\ruff check .
```

### Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
App: http://localhost:5173 (calls to `/api` are forwarded to the backend on port 8000).

Tests, lint, type check and build:
```powershell
npm test
npm run lint
npm run build
```

End-to-end tests (real backend and MySQL; stop your own backend first, emails go to a local fake SMTP server, never to a real inbox):
```powershell
npm run e2e
```

---

## techImp CW8 — Done

SQL schema: [`database/schema.sql`](database/schema.sql)

![Relational Tables Diagram](docs/Diagramme%20ER%20avec%20cardinalit%C3%A9s%20actualis%C3%A9es.png)

### Tables
- **`user`**: Core user accounts (name, email, password, phone, role: manager, tracking agent, payment agent or client).
- **`client`**: Client profile linked to `user` (client type).
- **`salle`**: Available rooms (name, type, capacity, hourly and daily rate).
- **`equipment`** / **`salle_equipment`**: Equipment catalogue and which rooms have it.
- **`reservation`**: Room bookings by clients (date, time slot, people count, billing mode, price, status).
- **`reservation_participant`**: Extra client accounts linked to a group reservation.
- **`payment`**: Payment for a reservation, recorded by a payment agent (amount, method, status, receipt).

Max reservation duration and buffer time are center-wide values in the backend config (480 min and 15 min by default).

### Relationships
- `user` → `client`: `1` to `0..1` client profile.
- `client` → `reservation`: `1` to `0..*` bookings.
- `salle` → `reservation`: `1` to `0..*` bookings.
- `salle` ↔ `equipment`: `0..*` to `0..*` (via `salle_equipment`).
- `reservation` ↔ `client`: `0..*` to `0..*` participants (via `reservation_participant`).
- `reservation` → `payment`: `1` to `0..1` payment.
- `user` (payment agent) → `payment`: `1` to `0..*` recorded payments.

---

## CW10-US2.2

### Use Case Diagram
![CW10-US2.2 Use Case Diagram](docs/CW10-US2.2_UC.png)

A `Client` consults available rooms by specifying the number of people, a date, and a time slot.

### Class Diagram
![CW10-US2.2 Class Diagram](docs/CW10-US2.2_class.png)

Shows the `Client` and `Salle` classes, their attributes and methods (`saisirCriteres`, `rechercher`, `getSallesWithSchedules`), and the `0..*` `consulte` association.

### Sequence Diagram
![CW10-US2.2 Sequence Diagram](docs/CW10-US2.2_seq.png)

Illustrates the availability search flow from `Client` and UI through `SalleController`, `SalleService`, and the database, filtering by date/time slot and capacity before returning matching rooms or an empty message.
