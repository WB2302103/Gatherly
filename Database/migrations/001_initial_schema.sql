CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
    slug text NOT NULL UNIQUE,
    category text NOT NULL CHECK (category IN ('Music', 'Business', 'Workshop', 'Sports', 'Technology')),
    description text NOT NULL,
    starts_at timestamptz NOT NULL,
    location text NOT NULL,
    price numeric(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    currency char(3) NOT NULL DEFAULT 'BDT',
    capacity integer CHECK (capacity IS NULL OR capacity > 0),
    image_url text,
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX events_category_starts_at_idx ON events (category, starts_at);
CREATE INDEX events_starts_at_idx ON events (starts_at);

CREATE TABLE bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 10),
    status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, event_id)
);

CREATE INDEX bookings_event_status_idx ON bookings (event_id, status);
CREATE INDEX bookings_user_created_at_idx ON bookings (user_id, created_at DESC);

CREATE TABLE saved_events (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, event_id)
);

CREATE TABLE contact_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    email text NOT NULL,
    message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
    created_at timestamptz NOT NULL DEFAULT now()
);
