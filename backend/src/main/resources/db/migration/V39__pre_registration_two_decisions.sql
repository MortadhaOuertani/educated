-- A pre-registration is waiting (SUBMITTED), accepted or refused: « en examen » and « inscrit » are gone. Payment mode
-- and class are now set later, from the student's file.
UPDATE scolarite.pre_registration_request SET status = 'SUBMITTED' WHERE status = 'UNDER_REVIEW';
UPDATE scolarite.pre_registration_request SET status = 'ACCEPTED' WHERE status = 'CONVERTED';
