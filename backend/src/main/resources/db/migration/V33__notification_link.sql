-- The screen a notification opens in the recipient's app ("/etats?mois=2026-11").
ALTER TABLE communication.notification ADD COLUMN link varchar(300);
