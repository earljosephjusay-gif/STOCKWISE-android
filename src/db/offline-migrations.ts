/**
 * Initial on-device STOCKWISE schema.
 *
 * Keep this migration append-only: future schema changes should be added as
 * new versions in OFFLINE_MIGRATIONS rather than editing an already released
 * migration. Numeric precision and table relationships mirror schema.ts.
 */
export type OfflineMigration = { version: number; sql: string };

export const OFFLINE_MIGRATIONS: OfflineMigration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE
      );

      CREATE TABLE IF NOT EXISTS packaging_units (
        code TEXT PRIMARY KEY,
        label TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS suppliers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        contact TEXT,
        phone TEXT,
        notes TEXT,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        category_id INTEGER REFERENCES categories(id),
        brand TEXT,
        variant TEXT,
        sku TEXT UNIQUE,
        family TEXT NOT NULL,
        base_unit TEXT NOT NULL,
        purchase_unit TEXT NOT NULL,
        purchase_factor NUMERIC(18,3) NOT NULL,
        selling_unit TEXT NOT NULL,
        selling_factor NUMERIC(18,3) NOT NULL,
        stock NUMERIC(18,3) NOT NULL DEFAULT 0,
        avg_cost NUMERIC(18,6) NOT NULL DEFAULT 0,
        purchase_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
        selling_price NUMERIC(14,2) NOT NULL DEFAULT 0,
        min_stock NUMERIC(18,3) NOT NULL DEFAULT 0,
        track_expiry BOOLEAN NOT NULL DEFAULT FALSE,
        is_supply BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT products_stock_nonneg CHECK (stock >= 0),
        CONSTRAINT products_factors_positive CHECK (purchase_factor > 0 AND selling_factor > 0)
      );
      CREATE INDEX IF NOT EXISTS products_name_idx ON products(name);

      CREATE TABLE IF NOT EXISTS purchases (
        id SERIAL PRIMARY KEY,
        purchase_date DATE NOT NULL,
        supplier_id INTEGER REFERENCES suppliers(id),
        total NUMERIC(14,2) NOT NULL DEFAULT 0,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'confirmed',
        void_reason TEXT,
        voided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS batches (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id),
        purchase_id INTEGER REFERENCES purchases(id),
        qty_received NUMERIC(18,3) NOT NULL,
        qty_remaining NUMERIC(18,3) NOT NULL,
        date_received DATE NOT NULL,
        expiry_date DATE NOT NULL,
        unit_cost NUMERIC(18,6) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT batches_remaining_range CHECK (qty_remaining >= 0 AND qty_remaining <= qty_received)
      );
      CREATE INDEX IF NOT EXISTS batches_product_idx ON batches(product_id, expiry_date);

      CREATE TABLE IF NOT EXISTS purchase_items (
        id SERIAL PRIMARY KEY,
        purchase_id INTEGER NOT NULL REFERENCES purchases(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        qty_entered NUMERIC(18,3) NOT NULL,
        unit_entered TEXT NOT NULL,
        base_qty NUMERIC(18,3) NOT NULL,
        unit_cost_entered NUMERIC(14,4) NOT NULL,
        line_total NUMERIC(14,2) NOT NULL,
        unit_cost_base NUMERIC(18,6) NOT NULL,
        expiry_date DATE,
        batch_id INTEGER
      );

      CREATE TABLE IF NOT EXISTS sales (
        id SERIAL PRIMARY KEY,
        sale_date DATE NOT NULL,
        total NUMERIC(14,2) NOT NULL DEFAULT 0,
        discount_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        cogs NUMERIC(14,2) NOT NULL DEFAULT 0,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'completed',
        void_reason TEXT,
        voided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sale_items (
        id SERIAL PRIMARY KEY,
        sale_id INTEGER NOT NULL REFERENCES sales(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        qty_entered NUMERIC(18,3) NOT NULL,
        unit_entered TEXT NOT NULL,
        base_qty NUMERIC(18,3) NOT NULL,
        unit_price NUMERIC(14,2) NOT NULL,
        discount NUMERIC(14,2) NOT NULL DEFAULT 0,
        line_total NUMERIC(14,2) NOT NULL,
        unit_cost_base NUMERIC(18,6) NOT NULL,
        cogs NUMERIC(14,2) NOT NULL,
        returned_base_qty NUMERIC(18,3) NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS batch_allocations (
        id SERIAL PRIMARY KEY,
        sale_item_id INTEGER NOT NULL REFERENCES sale_items(id),
        batch_id INTEGER NOT NULL REFERENCES batches(id),
        base_qty NUMERIC(18,3) NOT NULL,
        restored_qty NUMERIC(18,3) NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sale_returns (
        id SERIAL PRIMARY KEY,
        sale_id INTEGER NOT NULL REFERENCES sales(id),
        sale_item_id INTEGER NOT NULL REFERENCES sale_items(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        base_qty NUMERIC(18,3) NOT NULL,
        resalable BOOLEAN NOT NULL,
        refund NUMERIC(14,2) NOT NULL,
        cogs_reversed NUMERIC(14,2) NOT NULL,
        reason TEXT NOT NULL,
        return_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id SERIAL PRIMARY KEY,
        category TEXT NOT NULL,
        amount NUMERIC(14,2) NOT NULL,
        expense_date DATE NOT NULL,
        description TEXT NOT NULL,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        void_reason TEXT,
        voided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS waste_records (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id),
        batch_id INTEGER REFERENCES batches(id),
        base_qty NUMERIC(18,3) NOT NULL,
        reason TEXT NOT NULL,
        cost NUMERIC(14,2) NOT NULL,
        waste_date DATE NOT NULL,
        notes TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        void_reason TEXT,
        voided_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS stock_adjustments (
        id SERIAL PRIMARY KEY,
        group_ref TEXT NOT NULL,
        product_id INTEGER NOT NULL REFERENCES products(id),
        previous_qty NUMERIC(18,3) NOT NULL,
        counted_qty NUMERIC(18,3) NOT NULL,
        difference NUMERIC(18,3) NOT NULL,
        reason TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS inventory_movements (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id),
        batch_id INTEGER,
        type TEXT NOT NULL,
        qty_change NUMERIC(18,3) NOT NULL,
        prev_qty NUMERIC(18,3) NOT NULL,
        new_qty NUMERIC(18,3) NOT NULL,
        ref_type TEXT,
        ref_id INTEGER,
        reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS movements_product_idx ON inventory_movements(product_id, created_at);
    `,
  },
];
