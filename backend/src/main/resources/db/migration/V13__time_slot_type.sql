-- emploidutemps: a time slot is either a day slot (cours du jour) or an evening slot (cours du jour aménagé).
ALTER TABLE emploidutemps.time_slot_template ADD COLUMN slot_type varchar(40) NOT NULL DEFAULT 'DAY';
