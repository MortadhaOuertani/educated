-- The Monday a vacataire's permanent contract starts: his work before it is paid as a vacataire's.
ALTER TABLE pedagogie.teacher ADD COLUMN permanent_since date;
