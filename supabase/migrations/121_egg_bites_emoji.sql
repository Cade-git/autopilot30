-- The two egg bites recipes showed a bagel. Needs 110_meal_library.sql and 117_dairy_free_meals.sql. Safe to run again.
-- It doesn't depend on 118 to 120, so it can run before them.

update public.meals set emoji = '🥚' where id in ('el177', 'el247') and emoji = '🥯';
