# Allergen tags to review

Made by `UPDATE_ALLERGENS=1 npx vitest run tests/personalization.test.ts` from `lib/data/recipeFacts.ts`. A test fails when this list is out of date.

68 recipes, all tagged. "Depends on brand" means the ingredient is often made with or near the allergen, so we block the meal too.

## Not certain: 51 recipes

| Recipe | Depends on brand |
| --- | --- |
| Greek Yogurt Power Bowl (m01) | Peanuts, Tree nuts, Wheat / gluten, Soy, Sesame |
| Protein Overnight Oats (m02) | Peanuts, Tree nuts, Eggs, Wheat / gluten, Soy |
| Microwave Egg White & Turkey Sausage Scramble (m03) | Wheat / gluten, Soy |
| Egg & Cheese Breakfast Wrap (m05) | Soy, Sesame |
| Protein Shake & Banana (m06) | Peanuts, Tree nuts, Eggs, Wheat / gluten, Soy |
| Rotisserie Chicken Rice Bowl (m07) | Dairy, Sesame |
| Tuna Salad Whole-Wheat Wrap (m08) | Dairy, Soy, Sesame |
| Microwave Chicken Quesadilla (m09) | Eggs, Soy, Sesame |
| Chickpea & Feta Power Salad (m10) | Eggs, Soy, Fish |
| Turkey & Cheese Roll-Up Box (m11) | Soy, Sesame |
| Microwave Black Bean Burrito Bowl (m12) | Soy |
| Air-Fryer Chicken Tenders & Veggies (m13) | Dairy, Eggs, Soy |
| Microwave Teriyaki Chicken Bowl (m14) | Dairy, Sesame |
| Salmon Rice & Green Beans (m15) | Soy |
| Turkey Meatballs & Marinara Pasta (m16) | Dairy, Eggs, Soy |
| Shrimp Corn Tacos (m18) | Wheat / gluten |
| Sheet-Pan Chicken Sausage & Peppers (m19) | Dairy, Wheat / gluten, Soy |
| Protein Shake (m21) | Peanuts, Tree nuts, Soy |
| String Cheese & Turkey Jerky (m22) | Wheat / gluten |
| Cheesy Marinara Egg Bake (m26) | Soy |
| Egg White, Spinach & Feta Wrap (m28) | Soy, Sesame |
| Peanut Butter Banana Protein Toast (m30) | Tree nuts, Eggs, Soy, Sesame |
| Turkey Sausage Breakfast Burrito (m31) | Dairy, Soy, Sesame |
| Berry Almond Protein Smoothie (m32) | Peanuts, Eggs, Wheat / gluten, Soy |
| Chicken Sausage, Egg & Spinach Plate (m34) | Dairy, Wheat / gluten, Soy |
| Greek Yogurt Peanut Butter Crunch Bowl (m35) | Tree nuts, Wheat / gluten, Soy, Sesame |
| Chicken Hummus Veggie Wrap (m36) | Dairy, Eggs, Soy |
| Tuna White Bean Salad Bowl (m37) | Soy |
| BBQ Chicken Sweet Potato Bowl (m38) | Dairy, Wheat / gluten, Soy, Fish |
| Buffalo Chicken Rice Bowl (m39) | Wheat / gluten, Soy, Fish |
| Tofu Peanut Rice Bowl (m40) | Tree nuts |
| Cottage Cheese Chicken Salad Plate (m41) | Soy, Sesame |
| Egg & Avocado Protein Toast (m42) | Tree nuts, Dairy, Soy, Sesame |
| Turkey Taco Rice Bowl (m44) | Soy |
| Air-Fryer Chicken Fajita Bowl (m45) | Wheat / gluten, Soy |
| Turkey Meatball Zucchini Marinara Bowl (m47) | Eggs, Soy |
| Tofu Veggie Peanut Stir-Fry (m48) | Tree nuts |
| Chickpea Spinach Egg Curry Bowl (m49) | Dairy, Wheat / gluten, Soy |
| Apple Peanut Butter Protein Plate (m50) | Tree nuts |
| Hummus Turkey Roll-Ups (m51) | Dairy, Wheat / gluten, Soy |
| Chocolate Protein Yogurt Pudding (m52) | Peanuts, Tree nuts, Eggs, Wheat / gluten, Soy |
| Tuna Cucumber Bites (m54) | Soy |
| Cottage Cheese Everything Bagel Bowl (m55) | Wheat / gluten |
| Jerky Almond Trail Mix Cup (m56) | Peanuts, Wheat / gluten |
| Banana Cinnamon Protein Oats (m57) | Peanuts, Tree nuts, Eggs, Wheat / gluten, Soy |
| Chicken Avocado Lettuce Bowl (m60) | Dairy, Wheat / gluten, Soy |
| Hummus Chickpea Veggie Wrap (m62) | Dairy, Eggs, Soy |
| Garlic Cod Rice Bowl (m64) | Soy |
| Turkey Stick Apple Plate (m66) | Wheat / gluten |
| Chocolate Banana Protein Smoothie (m67) | Peanuts, Tree nuts, Eggs, Wheat / gluten, Soy |
| Rice Cake Peanut Butter Crunch (m68) | Tree nuts, Wheat / gluten, Sesame |

## Ingredients behind that

| Ingredient | Depends on brand |
| --- | --- |
| Vanilla protein powder | Soy, Eggs, Wheat / gluten, Peanuts, Tree nuts |
| Chocolate protein powder | Soy, Eggs, Wheat / gluten, Peanuts, Tree nuts |
| Ready-to-drink protein shake | Soy, Peanuts, Tree nuts |
| Rotisserie chicken | Soy, Wheat / gluten, Dairy |
| Canned chicken | Soy |
| Deli turkey breast | Soy, Wheat / gluten, Dairy |
| Frozen grilled chicken strips | Soy, Wheat / gluten, Dairy |
| Frozen breaded chicken tenders | Eggs, Dairy, Soy |
| Frozen turkey meatballs | Eggs, Dairy, Soy |
| Pre-cooked turkey sausage links | Soy, Wheat / gluten, Dairy |
| Pre-cooked chicken sausage links | Soy, Wheat / gluten, Dairy |
| Turkey jerky | Wheat / gluten |
| Tuna pouch (5 oz) | Soy |
| Teriyaki sauce | Sesame |
| Peanut butter | Tree nuts |
| Almonds | Peanuts |
| Hummus | Soy |
| Everything bagel seasoning | Wheat / gluten |
| High-protein tortilla | Soy, Dairy, Eggs, Sesame |
| Whole-wheat tortilla | Soy, Dairy, Sesame |
| Whole-wheat bread | Soy, Dairy, Eggs, Sesame, Tree nuts |
| Whole-grain crackers | Soy, Dairy, Sesame |
| Protein or whole-wheat pasta | Eggs, Soy |
| Corn tortillas | Wheat / gluten |
| Granola | Peanuts, Tree nuts, Wheat / gluten, Soy, Dairy, Sesame |
| Rolled oats | Wheat / gluten |
| Rice cakes | Sesame, Wheat / gluten |
| Microwave rice cup | Soy |
| Light mayo | Soy |
| Ranch dressing | Soy, Fish |
| Greek dressing | Dairy, Eggs, Soy, Fish |
| Marinara sauce | Dairy, Soy |
| Barbecue sauce | Soy, Wheat / gluten, Fish |
| Buffalo sauce | Dairy, Soy |
| Fajita seasoning | Wheat / gluten, Soy |
| Curry powder | Wheat / gluten |
| Frozen stir-fry vegetables | Soy |

## All recipes

| Recipe | Contains | Minutes | Cost tier |
| --- | --- | --- | --- |
| Greek Yogurt Power Bowl (m01) | Dairy | 3 | 2 |
| Protein Overnight Oats (m02) | Dairy | 5 | 1 |
| Microwave Egg White & Turkey Sausage Scramble (m03) | Dairy, Eggs | 5 | 2 |
| Cottage Cheese & Berry Bowl (m04) | Dairy | 2 | 1 |
| Egg & Cheese Breakfast Wrap (m05) | Dairy, Eggs, Wheat / gluten | 7 | 1 |
| Protein Shake & Banana (m06) | Dairy | 2 | 2 |
| Rotisserie Chicken Rice Bowl (m07) | Wheat / gluten, Soy | 5 | 2 |
| Tuna Salad Whole-Wheat Wrap (m08) | Eggs, Wheat / gluten, Fish | 5 | 1 |
| Microwave Chicken Quesadilla (m09) | Dairy, Wheat / gluten | 6 | 1 |
| Chickpea & Feta Power Salad (m10) | Dairy | 6 | 1 |
| Turkey & Cheese Roll-Up Box (m11) | Dairy, Wheat / gluten | 4 | 2 |
| Microwave Black Bean Burrito Bowl (m12) | Dairy | 6 | 1 |
| Air-Fryer Chicken Tenders & Veggies (m13) | Wheat / gluten | 10 | 2 |
| Microwave Teriyaki Chicken Bowl (m14) | Wheat / gluten, Soy | 6 | 2 |
| Salmon Rice & Green Beans (m15) | Fish | 8 | 3 |
| Turkey Meatballs & Marinara Pasta (m16) | Wheat / gluten | 10 | 2 |
| Veggie Egg Fried Rice (m17) | Eggs, Wheat / gluten, Soy | 9 | 1 |
| Shrimp Corn Tacos (m18) | Dairy, Shellfish | 8 | 3 |
| Sheet-Pan Chicken Sausage & Peppers (m19) | None | 10 | 2 |
| Greek Yogurt Protein Cup (m20) | Dairy | 1 | 1 |
| Protein Shake (m21) | Dairy | 1 | 2 |
| String Cheese & Turkey Jerky (m22) | Dairy, Soy | 1 | 3 |
| Hard-Boiled Eggs & Apple (m23) | Eggs | 2 | 1 |
| Cottage Cheese & Pineapple Cup (m24) | Dairy | 2 | 1 |
| Edamame & Egg White Rice Bowl (m25) | Eggs, Wheat / gluten, Soy | 7 | 2 |
| Cheesy Marinara Egg Bake (m26) | Dairy, Eggs | 9 | 1 |
| Tofu, Edamame & Broccoli Stir-Fry (m27) | Wheat / gluten, Soy | 10 | 2 |
| Egg White, Spinach & Feta Wrap (m28) | Dairy, Eggs, Wheat / gluten | 6 | 1 |
| Cottage Cheese Egg White Scramble Bowl (m29) | Dairy, Eggs | 5 | 1 |
| Peanut Butter Banana Protein Toast (m30) | Peanuts, Dairy, Wheat / gluten | 4 | 1 |
| Turkey Sausage Breakfast Burrito (m31) | Eggs, Wheat / gluten | 6 | 2 |
| Berry Almond Protein Smoothie (m32) | Tree nuts, Dairy | 3 | 2 |
| Smoky Black Bean Breakfast Bowl (m33) | Eggs | 6 | 1 |
| Chicken Sausage, Egg & Spinach Plate (m34) | Eggs | 9 | 2 |
| Greek Yogurt Peanut Butter Crunch Bowl (m35) | Peanuts, Dairy | 2 | 1 |
| Chicken Hummus Veggie Wrap (m36) | Wheat / gluten, Sesame | 5 | 2 |
| Tuna White Bean Salad Bowl (m37) | Fish | 5 | 1 |
| BBQ Chicken Sweet Potato Bowl (m38) | None | 7 | 2 |
| Buffalo Chicken Rice Bowl (m39) | Dairy, Eggs | 6 | 2 |
| Tofu Peanut Rice Bowl (m40) | Peanuts, Wheat / gluten, Soy | 9 | 2 |
| Cottage Cheese Chicken Salad Plate (m41) | Dairy, Wheat / gluten | 5 | 2 |
| Egg & Avocado Protein Toast (m42) | Eggs, Wheat / gluten | 6 | 1 |
| Honey Garlic Salmon & Broccoli (m43) | Wheat / gluten, Soy, Fish | 10 | 3 |
| Turkey Taco Rice Bowl (m44) | Dairy | 10 | 2 |
| Air-Fryer Chicken Fajita Bowl (m45) | None | 10 | 2 |
| Shrimp Fried Rice (m46) | Eggs, Wheat / gluten, Soy, Shellfish | 8 | 3 |
| Turkey Meatball Zucchini Marinara Bowl (m47) | Dairy, Wheat / gluten | 8 | 2 |
| Tofu Veggie Peanut Stir-Fry (m48) | Peanuts, Wheat / gluten, Soy | 10 | 2 |
| Chickpea Spinach Egg Curry Bowl (m49) | Eggs | 8 | 1 |
| Apple Peanut Butter Protein Plate (m50) | Peanuts, Dairy | 2 | 1 |
| Hummus Turkey Roll-Ups (m51) | Sesame | 3 | 2 |
| Chocolate Protein Yogurt Pudding (m52) | Dairy | 2 | 2 |
| Edamame Sea Salt Snack Cup (m53) | Soy | 4 | 2 |
| Tuna Cucumber Bites (m54) | Eggs, Fish | 4 | 2 |
| Cottage Cheese Everything Bagel Bowl (m55) | Dairy, Sesame | 2 | 1 |
| Jerky Almond Trail Mix Cup (m56) | Tree nuts, Soy | 1 | 3 |
| Banana Cinnamon Protein Oats (m57) | Dairy | 4 | 1 |
| Smoked Salmon Cucumber Plate (m58) | Fish | 4 | 3 |
| Tofu Scramble Breakfast Bowl (m59) | Soy | 8 | 2 |
| Chicken Avocado Lettuce Bowl (m60) | None | 5 | 2 |
| Lean Beef Rice Power Bowl (m61) | Wheat / gluten, Soy | 9 | 3 |
| Hummus Chickpea Veggie Wrap (m62) | Wheat / gluten, Sesame | 5 | 1 |
| Lemon Herb Chicken & Potatoes (m63) | None | 10 | 2 |
| Garlic Cod Rice Bowl (m64) | Fish | 9 | 3 |
| Black Bean Sweet Potato Bowl (m65) | None | 8 | 1 |
| Turkey Stick Apple Plate (m66) | Dairy, Soy | 2 | 3 |
| Chocolate Banana Protein Smoothie (m67) | Dairy | 3 | 2 |
| Rice Cake Peanut Butter Crunch (m68) | Peanuts | 2 | 1 |
