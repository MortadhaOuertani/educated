-- Messagerie: a message names its recipients as targets (a group, a level, a class or a person) and can be a draft.
ALTER TABLE communication.message ADD COLUMN targets text;
ALTER TABLE communication.message ADD COLUMN draft boolean NOT NULL DEFAULT false;
CREATE INDEX ix_message_created_by ON communication.message (created_by_user_id);

UPDATE communication.message SET targets = CASE audience
    WHEN 'STUDENTS' THEN 'etu:all'
    WHEN 'TEACHERS' THEN 'ens:all'
    WHEN 'STAFF' THEN 'staff:all'
    ELSE 'staff:all,ens:all,etu:all' END;

-- Actualités: who sees them (targets), when (start and end dates), a YouTube video, a notification text, and the
-- actualité republished from an expired one.
ALTER TABLE communication.news ADD COLUMN targets text;
ALTER TABLE communication.news ADD COLUMN start_date date;
ALTER TABLE communication.news ADD COLUMN end_date date;
ALTER TABLE communication.news ADD COLUMN video_url varchar(500);
ALTER TABLE communication.news ADD COLUMN notification_text varchar(140);
ALTER TABLE communication.news ADD COLUMN notify boolean NOT NULL DEFAULT true;
ALTER TABLE communication.news ADD COLUMN republished_as_id uuid REFERENCES communication.news(id);

UPDATE communication.news SET targets = CASE audience
    WHEN 'STUDENTS' THEN 'etu:all'
    WHEN 'TEACHERS' THEN 'ens:all'
    WHEN 'STAFF' THEN 'staff:all'
    ELSE 'staff:all,ens:all,etu:all' END;
UPDATE communication.news SET start_date = coalesce(published_at, created_at)::date,
    end_date = coalesce(published_at, created_at)::date + 30;
