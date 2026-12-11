BEGIN;

ALTER TABLE operations ADD COLUMN updated_at TIMESTAMPTZ;

UPDATE operations SET updated_at = received_at;

ALTER TABLE operations
    ALTER COLUMN updated_at SET DEFAULT clock_timestamp(),
    ALTER COLUMN updated_at SET NOT NULL;

CREATE FUNCTION set_operation_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER operations_updated_at_on_cancel
BEFORE UPDATE OF is_cancelled ON operations
FOR EACH ROW
WHEN (OLD.is_cancelled IS DISTINCT FROM NEW.is_cancelled)
EXECUTE FUNCTION set_operation_updated_at();

CREATE INDEX operations_updated_at_op_id_idx
    ON operations (updated_at, op_id);

COMMIT;