-- Request sessions, mentions, payment tranches, teacher statements, units and unit subjects get their own rights in
-- the role editor. Each role keeps what it could do before: it gets the rights it had on the object these sections
-- were checked against until now.
INSERT INTO administration.type_permission (id, created_at, version, establishment_id, target_type, can_read, can_write,
                                            can_create, can_delete, can_navigate, role_id)
SELECT gen_random_uuid(), now(), 0, p.establishment_id, m.new_type, p.can_read, p.can_write, p.can_create,
       p.can_delete, p.can_navigate, p.role_id
FROM administration.type_permission p
JOIN (VALUES ('Internship', 'InternshipCampaign'),
             ('Defense', 'DefenseMention'),
             ('PaymentMode', 'PaymentPeriod'),
             ('TeacherPayment', 'TeacherStatement'),
             ('StudyPlan', 'TeachingUnit'),
             ('StudyPlan', 'StudyPlanSubject')) AS m(old_type, new_type) ON p.target_type = m.old_type
WHERE p.archived_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM administration.type_permission q
                  WHERE q.role_id = p.role_id AND q.target_type = m.new_type);
