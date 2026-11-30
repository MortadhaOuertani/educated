-- A reminder to approve a month, sent by the staff and not read by the teacher yet.
ALTER TABLE finances.teacher_statement ADD COLUMN reminder_sent_at timestamp(6) with time zone;
