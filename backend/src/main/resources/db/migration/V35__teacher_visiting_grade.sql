-- The grade a vacataire had before his permanent contract: his weeks as a vacataire are paid at its prices.
ALTER TABLE pedagogie.teacher ADD COLUMN visiting_grade_id uuid REFERENCES pedagogie.teacher_grade (id);
