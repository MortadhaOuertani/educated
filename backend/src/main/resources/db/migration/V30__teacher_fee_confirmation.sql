-- Teacher fees are paid once per semester, after the teacher confirms his sheet or after his claims are fixed.
ALTER TABLE finances.teacher_payment ADD COLUMN academic_period_id uuid;
ALTER TABLE finances.teacher_payment ADD COLUMN confirmed_at timestamp(6) with time zone;
ALTER TABLE finances.teacher_payment ADD COLUMN claimed_at timestamp(6) with time zone;
-- The teacher's comment on a line he says is wrong (réclamation).
ALTER TABLE finances.teacher_payment_line ADD COLUMN claim_comment varchar(1000);
