-- Records the back office can deactivate, and activate again.
ALTER TABLE parametrage.cycle ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE parametrage.diploma ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE pedagogie.teacher_grade ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE emploidutemps.session_kind ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE vieetablissement.access_point ADD COLUMN active boolean NOT NULL DEFAULT true;
