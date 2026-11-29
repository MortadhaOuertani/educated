-- The rules of a subject inside a teaching unit: eliminatory mark, deferred to another semester, optional.
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN eliminatory_mark numeric(5,2);
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN deferred boolean NOT NULL DEFAULT false;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN deferred_semester integer;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN optional boolean NOT NULL DEFAULT false;
