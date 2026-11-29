-- Diplomas (code + title) and the diploma each filière leads to.
CREATE TABLE parametrage.diploma (
    id uuid PRIMARY KEY,
    created_at timestamp(6) with time zone NOT NULL,
    created_by_user_id uuid,
    updated_at timestamp(6) with time zone,
    updated_by_user_id uuid,
    version bigint,
    establishment_id uuid NOT NULL,
    archived_at timestamp(6) with time zone,
    code varchar(20) NOT NULL,
    name varchar(255) NOT NULL
);
CREATE INDEX ix_diploma_establishment ON parametrage.diploma (establishment_id);

ALTER TABLE parametrage.program ADD COLUMN diploma_id uuid REFERENCES parametrage.diploma(id);

-- Each filière that had a diploma title gets a diploma of that title, coded like the filière.
INSERT INTO parametrage.diploma (id, created_at, version, establishment_id, code, name)
SELECT gen_random_uuid(), now(), 0, establishment_id, code, diploma_title
FROM parametrage.program WHERE diploma_title IS NOT NULL AND diploma_title <> '';
UPDATE parametrage.program p SET diploma_id = d.id
FROM parametrage.diploma d
WHERE d.establishment_id = p.establishment_id AND d.code = p.code AND d.name = p.diploma_title;

-- A spécialité can be switched off without being deleted.
ALTER TABLE parametrage.specialization ADD COLUMN active boolean NOT NULL DEFAULT true;
