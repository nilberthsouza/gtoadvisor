-- Sample entries to try the library. They describe spots only: no strategy, and never solver,
-- benchmark or imported data. A single statement, so loading is all or nothing.
INSERT INTO solutions (id, name, origin, classification, status, metadata_json, game_type,
  table_size, stack_bb, rake_percent, rake_cap_bb, open_size_bb, preflop_sizes_json,
  postflop_sizes_json, cold_call, cash_drop, is_sample)
VALUES
  ('sample-1', 'Sample: 6-max cash, 100 bb', 'user_created', 'custom_strategy', 'completed',
   '{}', 'cash', 6, 100, 5, 3, 2.5, '[8,22]', '[33,75]', 0, 0, 1),
  ('sample-2', 'Sample: 6-max cash with cold calls', 'user_created', 'custom_strategy',
   'completed', '{}', 'cash', 6, 100, 5, 3, 2.5, '[9,23]', '[33,75,125]', 1, 0, 1),
  ('sample-3', 'Sample: heads-up cash, 200 bb', 'user_created', 'custom_strategy', 'draft',
   '{}', 'cash', 2, 200, 3, 1, 2, '[9,24]', '[50,100]', 1, 0, 1),
  ('sample-4', 'Sample: 8-max tournament, 40 bb', 'ai_generated', 'heuristic', 'completed',
   '{"generation":{"generated_at":"2026-12-08T00:00:00Z","configuration":{"note":"sample entry, nothing was generated"}}}',
   'mtt', 8, 40, 0, 0, 2.2, '[6.5]', '[33,66]', 0, 0, 1),
  ('sample-5', 'Sample: 9-max tournament, 20 bb', 'ai_generated', 'heuristic', 'partial',
   '{"generation":{"generated_at":"2026-12-08T00:00:00Z","configuration":{"note":"sample entry, nothing was generated"}}}',
   'mtt', 9, 20, 0, 0, 2, '[5]', '[33]', 0, 0, 1),
  ('sample-6', 'Sample: spin, 3-handed, 25 bb', 'user_created', 'custom_strategy', 'draft',
   '{}', 'spin', 3, 25, NULL, NULL, 2, NULL, NULL, NULL, 0, 1),
  ('sample-7', 'Sample: cash drop, 6-max', 'user_created', 'custom_strategy', 'completed',
   '{}', 'cash', 6, 100, 5, 3, 3, '[10,25]', '[50]', 0, 1, 1)
ON CONFLICT (id) DO NOTHING
