-- When the teacher of an assignment teaches it (from / to) and for which group of the class.
ALTER TABLE pedagogie.teaching_assignment ADD COLUMN teacher_from date;
ALTER TABLE pedagogie.teaching_assignment ADD COLUMN teacher_to date;
ALTER TABLE pedagogie.teaching_assignment ADD COLUMN group_code varchar(20);
