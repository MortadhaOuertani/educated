-- A class's head teacher (enseignant principal), default room and identifier in another system.
ALTER TABLE parametrage.school_class ADD COLUMN head_teacher_id uuid;
ALTER TABLE parametrage.school_class ADD COLUMN default_room_id uuid REFERENCES parametrage.room(id);
ALTER TABLE parametrage.school_class ADD COLUMN external_id varchar(80);
