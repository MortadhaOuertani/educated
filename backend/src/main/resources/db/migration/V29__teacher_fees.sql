-- Teacher fees (honoraires) are priced by grade: invigilation by day and evening, PFE jury (president or member)
-- and PFE rapporteur, next to the existing day, evening and supervision rates.
ALTER TABLE pedagogie.teacher_grade ADD COLUMN invigilation_rate numeric(14,3);
ALTER TABLE pedagogie.teacher_grade ADD COLUMN evening_invigilation_rate numeric(14,3);
ALTER TABLE pedagogie.teacher_grade ADD COLUMN jury_rate numeric(14,3);
ALTER TABLE pedagogie.teacher_grade ADD COLUMN reporter_rate numeric(14,3);

-- A teacher is permanent or vacataire: the contractual type goes away.
UPDATE pedagogie.teacher SET employment_type = 'VISITING' WHERE employment_type = 'CONTRACT';

-- A fee line is one piece of paid work: a taught hour, an invigilation, a PFE student or a jury seat.
ALTER TABLE finances.teacher_payment_line ALTER COLUMN teacher_attendance_id DROP NOT NULL;
ALTER TABLE finances.teacher_payment_line ADD COLUMN kind varchar(40);
ALTER TABLE finances.teacher_payment_line ADD COLUMN source_id uuid;
ALTER TABLE finances.teacher_payment_line ADD COLUMN rate numeric(14,3);
ALTER TABLE finances.teacher_payment_line ADD COLUMN label varchar(255);
UPDATE finances.teacher_payment_line SET kind = 'TEACHING_DAY', source_id = teacher_attendance_id;
ALTER TABLE finances.teacher_payment_line ALTER COLUMN kind SET NOT NULL;
ALTER TABLE finances.teacher_payment_line ALTER COLUMN source_id SET NOT NULL;
ALTER TABLE finances.teacher_payment_line RENAME COLUMN session_date TO work_date;
ALTER TABLE finances.teacher_payment_line RENAME COLUMN hours TO quantity;
CREATE INDEX ix_teacher_payment_line_source ON finances.teacher_payment_line (source_id);
