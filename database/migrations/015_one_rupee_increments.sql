DELETE FROM increment_rules;
INSERT INTO increment_rules (min_price, max_price, increment_amount) VALUES
  (0, 999999999, 1)
ON CONFLICT DO NOTHING;
