# calma-workspace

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
