-- The hourly rate of a teacher grade (TND), given to the teachers created with that grade.
ALTER TABLE pedagogie.teacher_grade ADD COLUMN hourly_rate numeric(14,3);
