-- Types de séance (e.g. Cours intégré): a name, a colour for the calendar and the kind of session it is.
CREATE TABLE emploidutemps.session_kind (
    id uuid PRIMARY KEY,
    created_at timestamp(6) with time zone NOT NULL,
    created_by_user_id uuid,
    updated_at timestamp(6) with time zone,
    updated_by_user_id uuid,
    version bigint,
    establishment_id uuid NOT NULL,
    archived_at timestamp(6) with time zone,
    name varchar(80) NOT NULL,
    color varchar(7) NOT NULL,
    category varchar(40) NOT NULL
);
CREATE INDEX ix_session_kind_establishment ON emploidutemps.session_kind (establishment_id);
