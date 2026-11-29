-- A subject's label on the report card, its nature and its usual hours.
ALTER TABLE pedagogie.subject ADD COLUMN report_label varchar(255);
ALTER TABLE pedagogie.subject ADD COLUMN nature varchar(40);
ALTER TABLE pedagogie.subject ADD COLUMN default_hours integer;

-- How a subject of a unit shows on report cards and counts in averages.
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN report_order integer;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN report_label varchar(255);
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN optional_group varchar(80);
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN no_grade boolean NOT NULL DEFAULT false;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN internship boolean NOT NULL DEFAULT false;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN max_students integer;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN excluded_before_internship boolean NOT NULL DEFAULT false;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN ignore_if_no_grade boolean NOT NULL DEFAULT false;
ALTER TABLE pedagogie.study_plan_subject ADD COLUMN hidden_in_report boolean NOT NULL DEFAULT false;
