-- A deleted account keeps its row (what it wrote still refers to it) but disappears from the lists.
ALTER TABLE administration.user_account ADD COLUMN deleted_at timestamp(6) with time zone;

-- A deleted internship nature gives its code back, like the other records (see V27).
DROP INDEX stages.uq_internship_nature_1;
CREATE UNIQUE INDEX uq_internship_nature_1 ON stages.internship_nature (establishment_id, code) WHERE archived_at IS NULL;
