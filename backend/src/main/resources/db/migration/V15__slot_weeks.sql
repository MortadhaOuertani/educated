-- A weekly slot can be limited to some weeks of the semester (numbers "1,2,5"); empty = every week of the timetable.
ALTER TABLE emploidutemps.timetable_slot ADD COLUMN weeks VARCHAR(255);
