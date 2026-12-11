BEGIN;

DROP INDEX operations_updated_at_op_id_idx;
DROP TRIGGER operations_updated_at_on_cancel ON operations;
DROP FUNCTION set_operation_updated_at();
ALTER TABLE operations DROP COLUMN updated_at;

COMMIT;