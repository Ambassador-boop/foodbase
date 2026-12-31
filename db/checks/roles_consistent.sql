-- Lists users whose two role stores disagree. Read only.
WITH held AS (
  SELECT u.id,
         u.email,
         u.role::text AS users_role,
         COALESCE(array_agg(ur.role::text ORDER BY ur.role::text)
                    FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::text[]) AS user_roles
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
   GROUP BY u.id, u.email, u.role
)
SELECT id,
       email,
       users_role,
       user_roles,
       CASE
         WHEN cardinality(user_roles) = 0 THEN 'no user_roles row'
         WHEN users_role <> ALL (user_roles) THEN 'users.role is not held'
         WHEN cardinality(user_roles) = 1 AND user_roles[1] <> users_role
           THEN 'the only user_roles row disagrees'
         ELSE 'consistent'
       END AS problem
  FROM held
 WHERE cardinality(user_roles) = 0
    OR users_role <> ALL (user_roles)
    OR (cardinality(user_roles) = 1 AND user_roles[1] <> users_role)
 ORDER BY email;
