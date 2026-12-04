ALTER TABLE users DROP CONSTRAINT IF EXISTS users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check
  CHECK (status IN (
    'pending',
    'active',
    'restricted',
    'suspended',
    'inactive',
    'blacklisted',
    'under_review'
  ));

DO $$ BEGIN
  ALTER TABLE account_actions DROP CONSTRAINT IF EXISTS account_actions_action_check;
  ALTER TABLE account_actions ADD CONSTRAINT account_actions_action_check
    CHECK (action IN ('warn', 'restrict', 'suspend', 'restore', 'inactive', 'under_review', 'blacklist'));
EXCEPTION WHEN undefined_table THEN NULL;
WHEN duplicate_object THEN NULL;
END $$;
