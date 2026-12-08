-- Module Réunions: every back-office role shows it, since anyone may be invited to a meeting, has their own
-- meetings and actions, and answers invitations. What each role may do beyond that stays in its rights.
INSERT INTO administration.role_module_access (id, created_at, version, establishment_id, module, visible, role_id)
SELECT gen_random_uuid(), now(), 0, r.establishment_id, 'REUNIONS', true, r.id
FROM administration.role r
WHERE r.archived_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM administration.role_module_access a
                  WHERE a.role_id = r.id AND a.module = 'REUNIONS');
