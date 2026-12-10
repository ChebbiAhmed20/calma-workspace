DROP DATABASE IF EXISTS calma_workspace;  -- erases local data
CREATE DATABASE calma_workspace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE calma_workspace;
-- Requires MySQL 8.0.16+ (older versions silently ignore CHECK constraints)
-- Max duration and buffer time are center-wide settings in the backend config, not in the DB

CREATE TABLE `user` (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    first_name    VARCHAR(50)  NOT NULL,
    last_name     VARCHAR(50)  NOT NULL,
    email         VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone         VARCHAR(20),
    role          ENUM('MANAGER','TRACKING_AGENT','PAYMENT_AGENT','CLIENT') NOT NULL,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    email_verified_at DATETIME NULL  -- NULL until the 6-digit code is confirmed
);

-- Pending email code of an unverified user (deleted once verified). The code is stored hashed.
CREATE TABLE email_verification (
    user_id    INT PRIMARY KEY,
    code_hash  VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    sent_at    DATETIME NOT NULL,
    attempts   INT NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE
);

CREATE TABLE client (
    user_id INT PRIMARY KEY,
    profil  ENUM('STUDENT','SECONDARY_STUDENT','DEVELOPER','ENTREPRENEUR') NOT NULL,
    FOREIGN KEY (user_id) REFERENCES `user`(id) ON DELETE CASCADE
);

CREATE TABLE salle (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    type        ENUM('INDIVIDUAL','GROUP','MEETING','TRAINING') NOT NULL,
    capacity    INT NOT NULL,
    hourly_rate DECIMAL(10,2) NOT NULL,
    daily_rate  DECIMAL(10,2) NOT NULL,
    photo_url   VARCHAR(500) NULL,               -- link to the room's photo, set by the manager
    CHECK (capacity > 0),
    CHECK (hourly_rate >= 0 AND daily_rate >= 0)
);

CREATE TABLE equipment (
    id   INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE salle_equipment (
    salle_id     INT NOT NULL,
    equipment_id INT NOT NULL,
    PRIMARY KEY (salle_id, equipment_id),
    FOREIGN KEY (salle_id)     REFERENCES salle(id)     ON DELETE CASCADE,
    FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE
);

CREATE TABLE reservation (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    client_id        INT NOT NULL,              -- the organizer
    salle_id         INT NOT NULL,
    purpose          ENUM('PERSONAL_REVISION','PERSONAL_TASK','MEETING','GROUP_TRAINING') NOT NULL,
    reservation_date DATE NOT NULL,
    start_time       TIME NOT NULL,
    end_time         TIME NOT NULL,
    nb_people        INT  NOT NULL DEFAULT 1,
    billing_mode     ENUM('HOURLY','DAILY') NOT NULL DEFAULT 'HOURLY',
    total_price      DECIMAL(10,2) NOT NULL DEFAULT 0,  -- price at booking time, computed by the server
    status           ENUM('PENDING','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
    created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (end_time > start_time),
    CHECK (nb_people > 0),
    FOREIGN KEY (client_id) REFERENCES client(user_id),
    FOREIGN KEY (salle_id)  REFERENCES salle(id),
    INDEX idx_res_salle_date (salle_id, reservation_date)
);

-- US 3.5: several accounts linked to one group reservation
CREATE TABLE reservation_participant (
    reservation_id INT NOT NULL,
    client_id      INT NOT NULL,
    PRIMARY KEY (reservation_id, client_id),
    FOREIGN KEY (reservation_id) REFERENCES reservation(id) ON DELETE CASCADE,
    FOREIGN KEY (client_id)      REFERENCES client(user_id)
);

CREATE TABLE payment (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    reservation_id INT NOT NULL UNIQUE,
    recorded_by    INT NOT NULL,               -- the payment agent (US 4.2)
    amount         DECIMAL(10,2) NOT NULL,
    method         ENUM('ONLINE_CARD','CASH','TRANSFER') NOT NULL DEFAULT 'CASH',
    status         ENUM('PENDING','PAID','REFUNDED') NOT NULL DEFAULT 'PENDING',
    paid_at        DATETIME NULL,
    receipt_number VARCHAR(30) NULL UNIQUE,     -- generated with the receipt (US 4.3)
    receipt_path   VARCHAR(255) NULL,           -- the saved receipt file (US 4.3)
    created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (amount > 0),
    FOREIGN KEY (reservation_id) REFERENCES reservation(id),
    FOREIGN KEY (recorded_by)    REFERENCES `user`(id)
);
