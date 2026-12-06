-- A student's scholarship (bourse) is decided as a share of the year's fees; the amount is kept beside it.
alter table finances.student_fee_plan add column scholarship_percent numeric(5, 2) not null default 0;
