CREATE TABLE IF NOT EXISTS products (
    id text PRIMARY KEY,
    name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS product_sizes (
    product_id text NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    size_ml integer NOT NULL CHECK (size_ml > 0),
    price_kzt integer NOT NULL CHECK (price_kzt > 0),
    PRIMARY KEY (product_id, size_ml)
);

CREATE TABLE IF NOT EXISTS orders (
    order_number text PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    customer jsonb NOT NULL,
    delivery jsonb NOT NULL,
    payment text NOT NULL CHECK (payment IN ('upon-delivery', 'online-demo')),
    items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
    total_kzt integer NOT NULL CHECK (total_kzt > 0),
    status text NOT NULL DEFAULT 'pending'
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);

INSERT INTO products (id, name) VALUES
    ('nishane-ani', 'Nishane Ani'),
    ('layton', 'Parfums de Marly Layton'),
    ('cedrat-boise', 'Cedrat Boise')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, is_active = true;

INSERT INTO product_sizes (product_id, size_ml, price_kzt) VALUES
    ('nishane-ani', 5, 13000),
    ('nishane-ani', 15, 25000),
    ('nishane-ani', 50, 42000),
    ('nishane-ani', 100, 70000),
    ('layton', 5, 13000),
    ('layton', 15, 25000),
    ('layton', 50, 42000),
    ('layton', 100, 70000),
    ('cedrat-boise', 5, 13000),
    ('cedrat-boise', 15, 25000),
    ('cedrat-boise', 50, 42000),
    ('cedrat-boise', 100, 70000)
ON CONFLICT (product_id, size_ml) DO UPDATE SET price_kzt = EXCLUDED.price_kzt;
