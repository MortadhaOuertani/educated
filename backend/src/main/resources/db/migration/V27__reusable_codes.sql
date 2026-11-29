-- A deleted (archived) record no longer keeps its code for itself: the unique indexes of the tables the back office
-- deletes from only look at the rows still there.
DO $$
DECLARE
    i record;
BEGIN
    FOR i IN
        SELECT n.nspname AS schema_name, c.relname AS index_name, pg_get_indexdef(x.indexrelid) AS definition
        FROM pg_index x
        JOIN pg_class c ON c.oid = x.indexrelid
        JOIN pg_class t ON t.oid = x.indrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE x.indisunique AND NOT x.indisprimary AND x.indpred IS NULL
          AND c.relname LIKE 'uq\_%'
          AND t.relname IN ('academic_year', 'cycle', 'diploma', 'specialization', 'program', 'study_level',
              'school_class', 'room', 'subject', 'study_plan', 'teaching_unit', 'study_plan_subject',
              'teaching_assignment', 'teacher', 'exam_session', 'exam', 'fee_schedule', 'company', 'defense_session',
              'jury', 'defense', 'access_point', 'canteen_menu', 'session_kind', 'teacher_grade', 'student',
              'document_type', 'internship')
          AND EXISTS (SELECT 1 FROM information_schema.columns k
              WHERE k.table_schema = n.nspname AND k.table_name = t.relname AND k.column_name = 'archived_at')
          AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = x.indexrelid)
    LOOP
        EXECUTE format('DROP INDEX %I.%I', i.schema_name, i.index_name);
        EXECUTE i.definition || ' WHERE archived_at IS NULL';
    END LOOP;
END $$;
