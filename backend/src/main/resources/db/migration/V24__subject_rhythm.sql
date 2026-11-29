-- How often a subject of a unit is taught: WEEKLY, FORTNIGHTLY, WEEKLY_THEN_FORTNIGHTLY (weekly in P1, one week out
-- of two in P2); empty = worked out from its hours when the timetable is spread over the semester.
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN rhythm varchar(30);
