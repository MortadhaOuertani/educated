-- What a grade sets for its teachers: evening rate, supervision rate per student, students to supervise and
-- hours per semester (hourly_rate stays the day rate).
ALTER TABLE pedagogie.teacher_grade ADD COLUMN evening_hourly_rate numeric(14,3);
ALTER TABLE pedagogie.teacher_grade ADD COLUMN supervision_rate numeric(14,3);
ALTER TABLE pedagogie.teacher_grade ADD COLUMN students_to_supervise integer;
ALTER TABLE pedagogie.teacher_grade ADD COLUMN semester_hours integer;

ALTER TABLE pedagogie.teacher ADD COLUMN evening_hourly_rate numeric(14,3);
ALTER TABLE pedagogie.teacher ADD COLUMN supervision_rate numeric(14,3);
ALTER TABLE pedagogie.teacher ADD COLUMN students_to_supervise integer;
ALTER TABLE pedagogie.teacher ADD COLUMN semester_hours integer;
