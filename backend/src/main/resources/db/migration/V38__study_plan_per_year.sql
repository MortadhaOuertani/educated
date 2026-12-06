-- A study plan belongs to one academic year: each year keeps its own units, subjects, hours and coefficients, so a
-- change of programme does not rewrite the grades and report cards of past years. The plans made so far become the
-- plans of the establishment's current year (or of its latest year when none is current).
ALTER TABLE pedagogie.study_plan ADD COLUMN academic_year_id uuid;

UPDATE pedagogie.study_plan p
SET academic_year_id = (SELECT y.id
                        FROM parametrage.academic_year y
                        WHERE y.establishment_id = p.establishment_id AND y.archived_at IS NULL
                        ORDER BY y.current DESC, y.start_date DESC
                        LIMIT 1);

CREATE INDEX ix_study_plan_year_level ON pedagogie.study_plan (academic_year_id, study_level_id, semester_number);
