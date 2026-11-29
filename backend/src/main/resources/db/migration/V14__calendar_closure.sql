-- University calendar: public holidays and vacations. Publishing a timetable creates no session on these days.
CREATE TABLE emploidutemps.calendar_closure (
    id uuid PRIMARY KEY,
    created_at timestamp(6) with time zone NOT NULL,
    created_by_user_id uuid,
    updated_at timestamp(6) with time zone,
    updated_by_user_id uuid,
    version bigint,
    establishment_id uuid NOT NULL,
    archived_at timestamp(6) with time zone,
    label varchar(255) NOT NULL,
    closure_type varchar(40) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    CONSTRAINT ck_calendar_closure_dates CHECK (end_date >= start_date)
);

CREATE INDEX ix_calendar_closure_establishment_dates ON emploidutemps.calendar_closure (establishment_id, start_date);
