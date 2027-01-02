-- Thumbs up and down on meals, one small value per account. Apply after 119 and after the app is deployed.
alter table public.food_state drop constraint if exists food_state_key_check;
alter table public.food_state add constraint food_state_key_check
  check (key ~ '^(stock:.{1,80}|portion:.{1,80}|eatingStyle|quickMeals|followedBefore|household|sharedDinners|taste)$');
