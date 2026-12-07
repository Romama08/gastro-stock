USE gastro_stock;
ALTER TABLE batches MODIFY cost DECIMAL(12,6) NOT NULL;
ALTER TABLE movements MODIFY cost DECIMAL(12,6) NOT NULL;
ALTER TABLE batches ADD COLUMN IF NOT EXISTS initial_quantity DECIMAL(12,3) NULL;
UPDATE batches b SET initial_quantity = quantity + COALESCE((SELECT SUM(m.quantity) FROM movements m WHERE m.batch_id=b.id),0) WHERE initial_quantity IS NULL;
