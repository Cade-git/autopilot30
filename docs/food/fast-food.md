# EasyLean fast-food bailout list

Checked 2026-12-29 (America/Chicago). 90 orders across 23 chains. Every order is under 700 kcal; all but one have at least 30 g protein (Jimmy John's Turkey Tom Unwich + turkey has 29 g and is kept only because it is on the current list).

## Summary: best order per chain (highest protein per calorie)

| Chain | Best order | kcal | Protein (g) |
|---|---|---|---|
| Chick-fil-A | Grilled Nuggets (30 ct) (As served; no dipping sauce) | 510 | 98 |
| McDonald's | McCrispy Strips (3 Piece) (No dipping sauce) | 400 | 31 |
| Taco Bell | 2 Protein Tacos - Indulgent (35 g shell) (Order two) | 552.4 | 50.2 |
| Wendy's | Parmesan Caesar Salad (Grilled chicken; no dressing (entree only)) | 270 | 31 |
| Subway | 6" Oven Roasted Turkey on Hearty Multigrain (Fresh Fit) (Double turkey; all fresh vegetables; mustard) | 330 | 31 |
| Chipotle | Double Chicken Bowl (Double chicken, black beans, fajita veggies, fresh tomato salsa, romaine lettuce; no rice, no cheese, no sour cream) | 540 | 73 |
| Starbucks | Egg White & Roasted Red Pepper Egg Bites + Spinach, Feta & Egg White Wrap (As served) | 460 | 32 |
| Burger King | Bacon Double Cheeseburger (As served) | 500 | 30 |
| Panera Bread | Green Goddess Chicken Wrap (As served) | 460 | 32 |
| Panda Express | 2 Grilled Teriyaki Chicken entrees (Two entrees, no side) | 560 | 76 |
| Sonic | Chicken Tenders (5 pc.) (No dipping sauce) | 550 | 34 |
| Whataburger | Garden Salad with Grilled Chicken (No dressing) | 290 | 34 |
| Culver's | Garden Fresco Salad (Grilled chicken; dressing on the side / none) | 337 | 39.7 |
| Five Guys | Double burger in a lettuce wrap (No bun (lettuce wrap); two hamburger patties; lettuce and tomatoes) | 615 | 32 |
| Jersey Mike's | #16 Chicken Philly - Sub in a Tub (Regular; served in a tub (no bread)) | 380 | 37 |
| Raising Cane's | 5 Chicken Fingers (Chicken fingers only; no sauce, fries, toast or coleslaw) | 650 | 65 |
| Popeyes | Blackened Tenders (5 pc) (No dipping sauce) | 280 | 47 |
| Arby's | Steak Nuggets (9) (No dipping sauce) | 240 | 36 |
| Dunkin' | Bacon & Cheddar Omelet Bites (Order two servings (4 bites)) | 560 | 34 |
| Sweetgreen | Kale Caesar Salad (With chicken, as served) | 545 | 41 |
| CAVA | Greens + Grains bowl: Super Greens, double Grilled Chicken (Super Greens base; double grilled chicken; no dressing) | 535 | 59 |
| Jimmy John's | Turkey Tom Unwich (Unwich; add turkey (regular 8" add-on portion)) | 310 | 29 |
| Qdoba | Double Protein Bowl - Chicken (As served) | 690 | 51 |

## Orders

Each order is one YAML block. Keys are in the same order in every block. kcal, protein, carbs, fat and fiber are for the order as customized. Extra fields after checked: slot, main_protein, item_math, notes.

```yaml
chain: "Chick-fil-A"
menu_item: "Grilled Nuggets (12 ct) + Kale Crunch Side"
customizations: "As served; no dipping sauce"
kcal: 370
protein: 42
carbs: 15
fat: 16.5
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chick-fil-a.com/nutrition-allergens"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "12 ct Grilled Nuggets 200 kcal/38 P/2 C/4.5 F/0 fib + Kale Crunch Side 170/4/13/12/4"
notes: "Current f01: matches."
```

```yaml
chain: "Chick-fil-A"
menu_item: "Grilled Nuggets (30 ct)"
customizations: "As served; no dipping sauce"
kcal: 510
protein: 98
carbs: 4
fat: 11
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chick-fil-a.com/nutrition-allergens"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "30 ct Grilled Nuggets 510/98/4/11/1"
notes: ""
```

```yaml
chain: "Chick-fil-A"
menu_item: "Grilled Chicken Club"
customizations: "No cheese (official 'Grilled Chicken Club w/ No Cheese' row)"
kcal: 440
protein: 31
carbs: 45
fat: 15
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.chick-fil-a.com/nutrition-allergens"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Grilled Chicken Club w/ No Cheese 440/31/45/15/3"
notes: "Club includes bacon, so contains pork."
```

```yaml
chain: "Chick-fil-A"
menu_item: "Cobb Salad with Grilled Nuggets"
customizations: "No dressing (dressing not included in listed salad values unless added)"
kcal: 630
protein: 39
carbs: 16
fat: 45
fiber: 5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.chick-fil-a.com/nutrition-allergens"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Cobb Salad w/ Grilled Nuggets 630/39/16/45/5"
notes: "Cobb includes bacon."
```

```yaml
chain: "Chick-fil-A"
menu_item: "Hash Brown Scramble Bowl with Grilled Filet"
customizations: "As served"
kcal: 410
protein: 30
carbs: 15
fat: 26
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "yes"
source_url: "https://www.chick-fil-a.com/nutrition-allergens"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "chicken"
item_math: "Hash Brown Scramble Bowl w/ Grilled Filet 410/30/15/26/2"
notes: ""
```

```yaml
chain: "McDonald's"
menu_item: "Quarter Pounder with Cheese"
customizations: "As served"
kcal: 520
protein: 30
carbs: 42
fat: 26
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.mcdonalds.com/us/en-us/about-our-food/nutrition-calculator.html"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Quarter Pounder with Cheese 520/30/42/26/2"
notes: ""
```

```yaml
chain: "McDonald's"
menu_item: "Bacon Quarter Pounder with Cheese"
customizations: "As served"
kcal: 630
protein: 36
carbs: 43
fat: 35
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.mcdonalds.com/us/en-us/about-our-food/nutrition-calculator.html"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Bacon Quarter Pounder with Cheese 630/36/43/35/3"
notes: ""
```

```yaml
chain: "McDonald's"
menu_item: "McCrispy Strips (3 Piece)"
customizations: "No dipping sauce"
kcal: 400
protein: 31
carbs: 24
fat: 20
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.mcdonalds.com/us/en-us/about-our-food/nutrition-calculator.html"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "McCrispy Strips (3 Piece) 400/31/24/20/2"
notes: ""
```

```yaml
chain: "McDonald's"
menu_item: "Steak, Egg & Cheese Bagel"
customizations: "As served"
kcal: 680
protein: 34
carbs: 57
fat: 35
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "yes"
source_url: "https://www.mcdonalds.com/us/en-us/about-our-food/nutrition-calculator.html"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "beef"
item_math: "Steak, Egg & Cheese Bagel 680/34/57/35/3"
notes: ""
```

```yaml
chain: "McDonald's"
menu_item: "2 Egg McMuffins + Apple Slices"
customizations: "As served (keep Canadian bacon)"
kcal: 635
protein: 34
carbs: 64
fat: 26
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "yes"
source_url: "https://www.mcdonalds.com/us/en-us/about-our-food/nutrition-calculator.html"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "pork"
item_math: "2 x Egg McMuffin 310/17/30/13/2 + Apple Slices 15/0/4/0/0"
notes: "Canadian bacon is pork."
```

```yaml
chain: "Taco Bell"
menu_item: "Cantina Chicken Rolled Quesadilla"
customizations: "As served"
kcal: 566
protein: 32.9
carbs: 46.1
fat: 27.8
fiber: 5.4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.tacobell.com/nutrition/info (nutrition calculator data)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Creamy Chipotle Sauce 66.9/0.1 + Flour Tortilla 204.6/5.4 + Slow Roasted Shredded Chicken 116.0/14.9 + Three Cheese Blend 178.6/12.4 = 566.0 kcal/32.9 P"
notes: ""
```

```yaml
chain: "Taco Bell"
menu_item: "Cantina Chicken Quesadilla"
customizations: "Extra Chicken (official calculator item 'Cantina Chicken Quesadilla with Extra Chicken')"
kcal: 610.7
protein: 36
carbs: 47.8
fat: 30.6
fiber: 5.8
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.tacobell.com/nutrition/info (nutrition calculator data)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Calculator item 474201 total 610.7/36.0/47.8/30.6/5.8"
notes: ""
```

```yaml
chain: "Taco Bell"
menu_item: "2 Protein Tacos - Indulgent (35 g shell)"
customizations: "Order two"
kcal: 552.4
protein: 50.2
carbs: 32.2
fat: 24.2
fiber: 6
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.tacobell.com/nutrition/info (nutrition calculator data)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "2 x Protein Taco - Indulgent (35 g) 276.2/25.1/16.1/12.1/3.0"
notes: "Confirm the Protein Taco is on the menu at the location."
```

```yaml
chain: "Wendy's"
menu_item: "Dave's Single"
customizations: "As served"
kcal: 560
protein: 31
carbs: 37
fat: 34
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Dave's Single 560/31/37/34/2"
notes: ""
```

```yaml
chain: "Wendy's"
menu_item: "4 PC. Chicken Tenders"
customizations: "No dipping sauce"
kcal: 560
protein: 44
carbs: 29
fat: 30
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "4 PC Tenders 560/44/29/30/1"
notes: ""
```

```yaml
chain: "Wendy's"
menu_item: "3 PC. Chicken Tenders"
customizations: "No dipping sauce"
kcal: 420
protein: 33
carbs: 22
fat: 22
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "3 PC Tenders 420/33/22/22/1"
notes: ""
```

```yaml
chain: "Wendy's"
menu_item: "Cobb Salad"
customizations: "Grilled chicken; no dressing (entree only)"
kcal: 410
protein: 37
carbs: 16
fat: 23
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Cobb Salad entree 410/37/16/23/3 (dressing packet 250 kcal not included)"
notes: "Cobb includes bacon."
```

```yaml
chain: "Wendy's"
menu_item: "Parmesan Caesar Salad"
customizations: "Grilled chicken; no dressing (entree only)"
kcal: 270
protein: 31
carbs: 12
fat: 11
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Parmesan Caesar Salad entree 270/31/12/11/3 (dressing packet 240 kcal not included)"
notes: ""
```

```yaml
chain: "Wendy's"
menu_item: "Apple Pecan Salad"
customizations: "Grilled chicken; no dressing (entree only)"
kcal: 420
protein: 30
carbs: 27
fat: 22
fiber: 5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Apple Pecan Salad entree 420/30/27/22/5 (dressing packet 90 kcal not included)"
notes: "Current f25 lists 420/32; official entree protein is 30 g."
```

```yaml
chain: "Wendy's"
menu_item: "Breakfast Baconator"
customizations: "As served"
kcal: 630
protein: 30
carbs: 36
fat: 42
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "yes"
source_url: "https://order.wendys.com/us/en/national/menu (item pages, Nutritional Value)"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "beef"
item_math: "Breakfast Baconator 630/30/36/42/1"
notes: ""
```

```yaml
chain: "Subway"
menu_item: "Protein Bowl - Grilled Chicken"
customizations: "No dressing, no cheese (bowl values exclude both)"
kcal: 620
protein: 48
carbs: 11
fat: 15
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://media.subway.com/dam/urn:aaid:aem:f20a4541-8c88-496b-940d-4aa8318cae26/original/as/us-nutrition-en.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Protein Bowl Grilled Chicken 620/48/11/15/3"
notes: ""
```

```yaml
chain: "Subway"
menu_item: "Protein Bowl - Roast Beef"
customizations: "No dressing, no cheese"
kcal: 590
protein: 46
carbs: 14
fat: 13
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://media.subway.com/dam/urn:aaid:aem:f20a4541-8c88-496b-940d-4aa8318cae26/original/as/us-nutrition-en.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Protein Bowl Roast Beef 590/46/14/13/3"
notes: ""
```

```yaml
chain: "Subway"
menu_item: "Protein Bowl - Oven-Roasted Turkey"
customizations: "No dressing, no cheese"
kcal: 540
protein: 37
carbs: 10
fat: 12
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://media.subway.com/dam/urn:aaid:aem:f20a4541-8c88-496b-940d-4aa8318cae26/original/as/us-nutrition-en.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "Protein Bowl Oven-Roasted Turkey 540/37/10/12/3"
notes: "Turkey tagged as 'turkey' (not one of beef/chicken/seafood/pork/vegetarian); treat as poultry."
```

```yaml
chain: "Subway"
menu_item: "6\" Steak, Egg & Cheese on Artisan Italian"
customizations: "As served"
kcal: 530
protein: 30
carbs: 43
fat: 26
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "yes"
source_url: "https://media.subway.com/dam/urn:aaid:aem:f20a4541-8c88-496b-940d-4aa8318cae26/original/as/us-nutrition-en.pdf"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "beef"
item_math: "6\" Steak, Egg & Cheese 530/30/43/26/2"
notes: ""
```

```yaml
chain: "Subway"
menu_item: "6\" Oven Roasted Turkey on Hearty Multigrain (Fresh Fit)"
customizations: "Double turkey; all fresh vegetables; mustard"
kcal: 330
protein: 31
carbs: 42
fat: 5
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://media.subway.com/dam/urn:aaid:aem:f20a4541-8c88-496b-940d-4aa8318cae26/original/as/us-nutrition-en.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "Fresh Fit 6\" Oven Roasted Turkey 270/20/40/4/4 + Oven-Roasted Turkey 6\" portion 50/11/1/0/0 + Mustard, Yellow 10/0/1/1/0"
notes: "Current f07 lists 315/31; official sum is 330 kcal."
```

```yaml
chain: "Chipotle"
menu_item: "Chicken Bowl"
customizations: "White rice, black beans, fajita veggies, fresh tomato salsa, romaine lettuce; no cheese, no sour cream"
kcal: 570
protein: 45
carbs: 72
fat: 12.5
fiber: 11
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chipotle.com/nutrition-calculator"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Chicken 180/32/0/7/0 + White Rice 210/4/40/4/1 + Black Beans 130/8/22/1.5/7 + Fajita Veggies 20/1/5/0/1 + Fresh Tomato Salsa 25/0/4/0/1 + Romaine 5/0/1/0/1"
notes: "Current f02: matches."
```

```yaml
chain: "Chipotle"
menu_item: "Double Chicken Bowl"
customizations: "Double chicken, black beans, fajita veggies, fresh tomato salsa, romaine lettuce; no rice, no cheese, no sour cream"
kcal: 540
protein: 73
carbs: 32
fat: 15.5
fiber: 10
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chipotle.com/nutrition-calculator"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "2 x Chicken 360/64/0/14/0 + Black Beans 130/8/22/1.5/7 + Fajita Veggies 20/1/5/0/1 + Fresh Tomato Salsa 25/0/4/0/1 + Romaine 5/0/1/0/1"
notes: "Double protein counted as 2 x standard portion; the 'Extra Chicken' row lists protein 0, so it was not used."
```

```yaml
chain: "Chipotle"
menu_item: "Double Steak Bowl"
customizations: "Double steak, black beans, fajita veggies, fresh tomato salsa, romaine lettuce; no rice, no cheese, no sour cream"
kcal: 480
protein: 51
carbs: 34
fat: 13.5
fiber: 12
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chipotle.com/nutrition-calculator"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "2 x Steak 300/42/2/12/2 + Black Beans 130/8/22/1.5/7 + Fajita Veggies 20/1/5/0/1 + Fresh Tomato Salsa 25/0/4/0/1 + Romaine 5/0/1/0/1"
notes: ""
```

```yaml
chain: "Chipotle"
menu_item: "Double Barbacoa Bowl"
customizations: "Double barbacoa, black beans, fajita veggies, fresh tomato salsa, romaine lettuce; no rice, no cheese, no sour cream"
kcal: 520
protein: 57
carbs: 36
fat: 15.5
fiber: 12
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chipotle.com/nutrition-calculator"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "2 x Barbacoa 340/48/4/14/2 + Black Beans 130/8/22/1.5/7 + Fajita Veggies 20/1/5/0/1 + Fresh Tomato Salsa 25/0/4/0/1 + Romaine 5/0/1/0/1"
notes: ""
```

```yaml
chain: "Chipotle"
menu_item: "Double Sofritas Bowl"
customizations: "Double sofritas, black beans, cheese, fajita veggies, fresh tomato salsa, romaine lettuce; no rice, no sour cream"
kcal: 590
protein: 31
carbs: 51
fat: 29.5
fiber: 16
contains_meat: "no"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.chipotle.com/nutrition-calculator"
checked: "2026-12-29"
slot: "lunch"
main_protein: "vegetarian"
item_math: "2 x Sofritas 300/16/18/20/6 + Black Beans 130/8/22/1.5/7 + Cheese 110/6/1/8/0 + Fajita Veggies 20/1/5/0/1 + Fresh Tomato Salsa 25/0/4/0/1 + Romaine 5/0/1/0/1"
notes: "Vegetarian option. Double sofritas counted as 2 x standard portion."
```

```yaml
chain: "Starbucks"
menu_item: "Egg White & Roasted Red Pepper Egg Bites + Spinach, Feta & Egg White Wrap"
customizations: "As served"
kcal: 460
protein: 32
carbs: 45
fat: 16
fiber: 3
contains_meat: "no"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.starbucks.com/menu/nutrition"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "vegetarian"
item_math: "Egg White & Roasted Red Pepper Egg Bites 170/12/11/8/0 + Spinach, Feta & Egg White Wrap 290/20/34/8/3"
notes: "Current f06: matches. Vegetarian."
```

```yaml
chain: "Starbucks"
menu_item: "2 Spinach, Feta & Egg White Wraps"
customizations: "As served"
kcal: 580
protein: 40
carbs: 68
fat: 16
fiber: 6
contains_meat: "no"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.starbucks.com/menu/nutrition"
checked: "2026-12-29"
slot: "lunch"
main_protein: "vegetarian"
item_math: "2 x Spinach, Feta & Egg White Wrap 290/20/34/8/3"
notes: "Vegetarian."
```

```yaml
chain: "Starbucks"
menu_item: "Chicken & Bacon Protein Pocket + Egg White & Roasted Red Pepper Egg Bites"
customizations: "As served"
kcal: 480
protein: 32
carbs: 40
fat: 21
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.starbucks.com/menu/nutrition"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "chicken"
item_math: "Chicken Bacon Protein Pocket 310/20/29/13/4 + Egg White & Roasted Red Pepper Egg Bites 170/12/11/8/0"
notes: ""
```

```yaml
chain: "Starbucks"
menu_item: "Bacon & Gruyère Egg Bites + Egg White & Roasted Red Pepper Egg Bites"
customizations: "As served"
kcal: 470
protein: 31
carbs: 20
fat: 28
fiber: 0
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.starbucks.com/menu/nutrition"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "pork"
item_math: "Bacon & Gruyère Egg Bites 300/19/9/20/0 + Egg White & Roasted Red Pepper Egg Bites 170/12/11/8/0"
notes: ""
```

```yaml
chain: "Burger King"
menu_item: "Bacon Double Cheeseburger"
customizations: "As served"
kcal: 500
protein: 30
carbs: 31
fat: 29
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.bk.com/nutrition-explorer"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Bacon Double Cheeseburger 500/30/31/29/2"
notes: ""
```

```yaml
chain: "Burger King"
menu_item: "Royal Crispy Chicken"
customizations: "As served"
kcal: 600
protein: 31
carbs: 54
fat: 31
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.bk.com/nutrition-explorer"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Royal Crispy Chicken 600/31/54/31/4"
notes: ""
```

```yaml
chain: "Burger King"
menu_item: "Fully Loaded Croissan'wich"
customizations: "As served"
kcal: 620
protein: 30
carbs: 31
fat: 43
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "yes"
source_url: "https://www.bk.com/nutrition-explorer"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "pork"
item_math: "Fully Loaded Croissan'wich 620/30/31/43/3"
notes: "Breakfast item; includes bacon and sausage."
```

```yaml
chain: "Burger King"
menu_item: "Impossible Whopper"
customizations: "As served"
kcal: 670
protein: 32
carbs: 64
fat: 35
fiber: 8
contains_meat: "no"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.bk.com/nutrition-explorer"
checked: "2026-12-29"
slot: "lunch"
main_protein: "vegetarian"
item_math: "Impossible Whopper 670/32/64/35/8"
notes: "Plant-based patty; mayo is egg-based, so vegetarian but not vegan."
```

```yaml
chain: "Panera Bread"
menu_item: "Green Goddess Cobb Salad with Chicken"
customizations: "Whole; dressing on the side (included in whole value)"
kcal: 580
protein: 40
carbs: 30
fat: 34
fiber: 7
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Green Goddess Cobb Salad with Chicken - Whole 580/40/30/34/7"
notes: "Cobb includes bacon."
```

```yaml
chain: "Panera Bread"
menu_item: "Caesar Salad with Chicken"
customizations: "Whole"
kcal: 670
protein: 35
carbs: 27
fat: 47
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Caesar with Chicken Salad - Whole 670/35/27/47/4"
notes: ""
```

```yaml
chain: "Panera Bread"
menu_item: "Chicken Caesar Wrap"
customizations: "As served"
kcal: 480
protein: 32
carbs: 41
fat: 22
fiber: 14
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Chicken Caesar Wrap 480/32/41/22/14"
notes: ""
```

```yaml
chain: "Panera Bread"
menu_item: "Green Goddess Chicken Wrap"
customizations: "As served"
kcal: 460
protein: 32
carbs: 46
fat: 18
fiber: 14
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Green Goddess Chicken Wrap 460/32/46/18/14"
notes: ""
```

```yaml
chain: "Panera Bread"
menu_item: "Steak & Wake on Ciabatta"
customizations: "As served"
kcal: 520
protein: 32
carbs: 53
fat: 20
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "yes"
source_url: "https://www.panerabread.com/content/dam/panerabread/documents/c10-26-nutrition-guide.pdf"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "beef"
item_math: "Steak & Wake on Ciabatta 520/32/53/20/2"
notes: ""
```

```yaml
chain: "Panda Express"
menu_item: "Bowl: Grilled Teriyaki Chicken + Super Greens"
customizations: "Super Greens as the side"
kcal: 460
protein: 46
carbs: 30
fat: 18
fiber: 8
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://web.archive.org/web/20261209003727/https://www.pandaexpress.com/nutritioninformation"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Grilled Teriyaki Chicken 280/38/13/9/0 + Super Greens (side) 180/8/17/9/8"
notes: "Current f09: matches archived official page (Dec 9, 2026). Live page returned 403."
```

```yaml
chain: "Panda Express"
menu_item: "2 Grilled Teriyaki Chicken entrees"
customizations: "Two entrees, no side"
kcal: 560
protein: 76
carbs: 26
fat: 18
fiber: 0
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://web.archive.org/web/20261209003727/https://www.pandaexpress.com/nutritioninformation"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "2 x Grilled Teriyaki Chicken 280/38/13/9/0"
notes: ""
```

```yaml
chain: "Panda Express"
menu_item: "Plate: Grilled Teriyaki Chicken + Broccoli Beef"
customizations: "Two entrees, no side"
kcal: 470
protein: 55
carbs: 27
fat: 16
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://web.archive.org/web/20261209003727/https://www.pandaexpress.com/nutritioninformation"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Grilled Teriyaki Chicken 280/38/13/9/0 + Broccoli Beef 190/17/14/7/2"
notes: ""
```

```yaml
chain: "Sonic"
menu_item: "Original Sonic Smasher (Double)"
customizations: "As served"
kcal: 600
protein: 35
carbs: 30
fat: 37
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/whnlxz6bna9d/2t0wjUJKlwky4nFwktRCvA/43e0371acd4397dfe8e27e0d563c7040/61692-2_FEE_1226_NUTBRO_DECEMBER_FA_rg_WCAG.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Original Sonic Smasher (Double) 600/35/30/37/1"
notes: ""
```

```yaml
chain: "Sonic"
menu_item: "All-American Sonic Smasher (Double)"
customizations: "As served"
kcal: 610
protein: 35
carbs: 32
fat: 37
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/whnlxz6bna9d/2t0wjUJKlwky4nFwktRCvA/43e0371acd4397dfe8e27e0d563c7040/61692-2_FEE_1226_NUTBRO_DECEMBER_FA_rg_WCAG.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "All-American Sonic Smasher (Double) 610/35/32/37/2"
notes: ""
```

```yaml
chain: "Sonic"
menu_item: "Chicken Tenders (5 pc.)"
customizations: "No dipping sauce"
kcal: 550
protein: 34
carbs: 44
fat: 26
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/whnlxz6bna9d/2t0wjUJKlwky4nFwktRCvA/43e0371acd4397dfe8e27e0d563c7040/61692-2_FEE_1226_NUTBRO_DECEMBER_FA_rg_WCAG.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Chicken Tenders (5 pc.) 550/34/44/26/3"
notes: ""
```

```yaml
chain: "Sonic"
menu_item: "Chicken Club Toaster"
customizations: "As served"
kcal: 670
protein: 33
carbs: 55
fat: 36
fiber: 5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/whnlxz6bna9d/2t0wjUJKlwky4nFwktRCvA/43e0371acd4397dfe8e27e0d563c7040/61692-2_FEE_1226_NUTBRO_DECEMBER_FA_rg_WCAG.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Chicken Club Toaster 670/33/55/36/5"
notes: "Club includes bacon."
```

```yaml
chain: "Whataburger"
menu_item: "Grilled Chicken Sandwich with Whatasauce"
customizations: "As served"
kcal: 430
protein: 32
carbs: 44
fat: 14
fiber: 4
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://wbimageserver.whataburger.com/Nutrition.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "#11 Grilled Chicken Sandwich with Whatasauce 430/32/44/14/4"
notes: "Official PDF is dated Feb 2021; Nutritionix mirror shows the same values."
```

```yaml
chain: "Whataburger"
menu_item: "Grilled Chicken Melt"
customizations: "As served"
kcal: 390
protein: 33
carbs: 39
fat: 11
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://wbimageserver.whataburger.com/Nutrition.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Grilled Chicken Melt 390/33/39/11/3"
notes: "PDF dated Feb 2021; Nutritionix matches."
```

```yaml
chain: "Whataburger"
menu_item: "Garden Salad with Grilled Chicken"
customizations: "No dressing"
kcal: 290
protein: 34
carbs: 12
fat: 12
fiber: 6
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://wbimageserver.whataburger.com/Nutrition.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Garden Salad with Grilled Chicken 290/34/12/12/6"
notes: "PDF dated Feb 2021; Nutritionix matches."
```

```yaml
chain: "Whataburger"
menu_item: "Cobb Salad with Grilled Chicken"
customizations: "No dressing"
kcal: 430
protein: 44
carbs: 10
fat: 23
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://wbimageserver.whataburger.com/Nutrition.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Cobb Salad with Grilled Chicken 430/44/10/23/3"
notes: "Cobb includes bacon. PDF dated Feb 2021; Nutritionix matches."
```

```yaml
chain: "Culver's"
menu_item: "Garden Fresco Salad"
customizations: "Grilled chicken; dressing on the side / none"
kcal: 337
protein: 39.7
carbs: 19.9
fat: 12.4
fiber: 4.5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.culvers.com/nutrition-and-allergens (embeds Nutritionix: https://r.nutritionix.com/culvers/landing)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Garden Fresco Salad 337/39.7/19.9/12.4/4.5"
notes: "From the Nutritionix menu embedded on Culver's official nutrition page (generated 2026-11-30)."
```

```yaml
chain: "Culver's"
menu_item: "Cranberry Bacon Bleu Salad"
customizations: "Grilled chicken; dressing on the side / none"
kcal: 398
protein: 45.9
carbs: 19.5
fat: 15.7
fiber: 4.7
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.culvers.com/nutrition-and-allergens (embeds Nutritionix: https://r.nutritionix.com/culvers/landing)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Cranberry Bacon Bleu Salad 398/45.9/19.5/15.7/4.7"
notes: "Includes bacon."
```

```yaml
chain: "Culver's"
menu_item: "Chicken Cashew Salad"
customizations: "Grilled chicken; dressing on the side / none"
kcal: 437
protein: 41.7
carbs: 17.9
fat: 23.4
fiber: 5.5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.culvers.com/nutrition-and-allergens (embeds Nutritionix: https://r.nutritionix.com/culvers/landing)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Chicken Cashew Salad 437/41.7/17.9/23.4/5.5"
notes: ""
```

```yaml
chain: "Culver's"
menu_item: "Beef Pot Roast Sandwich"
customizations: "As served"
kcal: 410
protein: 31
carbs: 40
fat: 13
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.culvers.com/nutrition-and-allergens (embeds Nutritionix: https://r.nutritionix.com/culvers/landing)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Beef Pot Roast 410/31/40/13/1"
notes: ""
```

```yaml
chain: "Culver's"
menu_item: "ButterBurger, Double"
customizations: "As served"
kcal: 560
protein: 34
carbs: 38
fat: 30
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.culvers.com/nutrition-and-allergens (embeds Nutritionix: https://r.nutritionix.com/culvers/landing)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "ButterBurger, Double 560/34/38/30/1"
notes: ""
```

```yaml
chain: "Five Guys"
menu_item: "Double burger in a lettuce wrap"
customizations: "No bun (lettuce wrap); two hamburger patties; lettuce and tomatoes"
kcal: 615
protein: 32
carbs: 3
fat: 34
fiber: "not totaled (components listed as <1)"
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.fiveguys.com/wp-content/uploads/2026/09/Five-Guys-US-Nutrition-Allergen-Guide-English-September-2026.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "2 x Hamburger Patty 302/16/0/17/0 + Lettuce 3/0/1/0/<1 + Tomatoes 8/<1/2/0/<1"
notes: "Fiber not totaled because lettuce and tomato fiber are listed as <1. With the bun it would be 844+ kcal."
```

```yaml
chain: "Jersey Mike's"
menu_item: "#16 Chicken Philly - Sub in a Tub"
customizations: "Regular; served in a tub (no bread)"
kcal: 380
protein: 37
carbs: 14
fat: 19
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/lkal9b5unnor/4yCqomJo5gMpiUqaIrrqaD/65d392fba3b86d012e94644712de9774/Jersey_Mikes_Master_Menu_Label_Report_V2_final.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "#16 Hot Regular Chicken Philly Sub in a Tub 380/37/14/19/1"
notes: ""
```

```yaml
chain: "Jersey Mike's"
menu_item: "#17 Steak Philly - Sub in a Tub"
customizations: "Regular; served in a Tub"
kcal: 440
protein: 34
carbs: 15
fat: 27
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/lkal9b5unnor/4yCqomJo5gMpiUqaIrrqaD/65d392fba3b86d012e94644712de9774/Jersey_Mikes_Master_Menu_Label_Report_V2_final.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "#17 Hot Regular Steak Philly Sub in a Tub 440/34/15/27/1"
notes: ""
```

```yaml
chain: "Jersey Mike's"
menu_item: "#7 Turkey & Provolone - Sub in a Tub"
customizations: "Regular Mike's Way; Sub in a Tub"
kcal: 510
protein: 34
carbs: 7
fat: 38
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/lkal9b5unnor/4yCqomJo5gMpiUqaIrrqaD/65d392fba3b86d012e94644712de9774/Jersey_Mikes_Master_Menu_Label_Report_V2_final.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "#7 Regular Mike's Way Cold Sub in a Tub 510/34/7/38/2"
notes: ""
```

```yaml
chain: "Jersey Mike's"
menu_item: "#6 Roast Beef & Provolone - Sub in a Tub"
customizations: "Regular Mike's Way; Sub in a Tub"
kcal: 600
protein: 45
carbs: 7
fat: 43
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/lkal9b5unnor/4yCqomJo5gMpiUqaIrrqaD/65d392fba3b86d012e94644712de9774/Jersey_Mikes_Master_Menu_Label_Report_V2_final.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "#6 Regular Mike's Way Cold Sub in a Tub 600/45/7/43/2"
notes: ""
```

```yaml
chain: "Jersey Mike's"
menu_item: "#5 Breakfast Sandwich (Roast Beef, Egg & American)"
customizations: "As served"
kcal: 510
protein: 40
carbs: 41
fat: 20
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "yes"
source_url: "https://assets.ctfassets.net/lkal9b5unnor/4yCqomJo5gMpiUqaIrrqaD/65d392fba3b86d012e94644712de9774/Jersey_Mikes_Master_Menu_Label_Report_V2_final.pdf"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "beef"
item_math: "#5 Breakfast Sandwich 510/40/41/20/2"
notes: ""
```

```yaml
chain: "Raising Cane's"
menu_item: "5 Chicken Fingers"
customizations: "Chicken fingers only; no sauce, fries, toast or coleslaw"
kcal: 650
protein: 65
carbs: 25
fat: 35
fiber: "not totaled (components listed as <1)"
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://raisingcanes.cdn.prismic.io/raisingcanes/aHquuUMqNJQqIHQh_35074AllergenNutritionInfo_ALL_ENGLISH_DIGITAL.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "5 x Chicken Finger 130/13/5/7/<1"
notes: "Fiber listed as <1 per finger, so not totaled."
```

```yaml
chain: "Popeyes"
menu_item: "Blackened Tenders (5 pc)"
customizations: "No dipping sauce"
kcal: 280
protein: 47
carbs: 4
fat: 9
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://plk-use1-prod.sites.rbictg.com/nutrition/PLK_Nutrition.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Blackened Tenders 5 Pieces 280/47/4/9/1"
notes: ""
```

```yaml
chain: "Popeyes"
menu_item: "Tenders, Classic or Spicy (3 pc)"
customizations: "No dipping sauce"
kcal: 390
protein: 35
carbs: 25
fat: 19
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://plk-use1-prod.sites.rbictg.com/nutrition/PLK_Nutrition.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Tenders Classic or Spicy 3 Pieces 390/35/25/19/1"
notes: ""
```

```yaml
chain: "Popeyes"
menu_item: "Tenders, Classic or Spicy (5 pc)"
customizations: "No dipping sauce"
kcal: 650
protein: 58
carbs: 41
fat: 32
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://plk-use1-prod.sites.rbictg.com/nutrition/PLK_Nutrition.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Tenders Classic or Spicy 5 Pieces 650/58/41/32/2"
notes: ""
```

```yaml
chain: "Arby's"
menu_item: "Double Roast Beef"
customizations: "As served"
kcal: 510
protein: 38
carbs: 38
fat: 24
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/30q5w5l98nbx/6ubqYmmYZSZbgX6Lpbn1CR/eae74fe083923a510caacae2f8033125/Arbys_Nutritional_and_Allergen_JAN_2027.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Double Roast Beef 510/38/38/24/2"
notes: ""
```

```yaml
chain: "Arby's"
menu_item: "Half Pound Roast Beef"
customizations: "As served"
kcal: 610
protein: 48
carbs: 38
fat: 30
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/30q5w5l98nbx/6ubqYmmYZSZbgX6Lpbn1CR/eae74fe083923a510caacae2f8033125/Arbys_Nutritional_and_Allergen_JAN_2027.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Half Pound Roast Beef 610/48/38/30/2"
notes: ""
```

```yaml
chain: "Arby's"
menu_item: "Steak Nuggets (9)"
customizations: "No dipping sauce"
kcal: 240
protein: 36
carbs: 3
fat: 10
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/30q5w5l98nbx/6ubqYmmYZSZbgX6Lpbn1CR/eae74fe083923a510caacae2f8033125/Arbys_Nutritional_and_Allergen_JAN_2027.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "beef"
item_math: "Steak Nuggets (9) 240/36/3/10/2"
notes: ""
```

```yaml
chain: "Arby's"
menu_item: "Classic French Dip & Swiss"
customizations: "As served, with au jus"
kcal: 530
protein: 34
carbs: 50
fat: 21
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/30q5w5l98nbx/6ubqYmmYZSZbgX6Lpbn1CR/eae74fe083923a510caacae2f8033125/Arbys_Nutritional_and_Allergen_JAN_2027.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Classic French Dip & Swiss/Au Jus 530/34/50/21/2"
notes: ""
```

```yaml
chain: "Dunkin'"
menu_item: "Sourdough Breakfast Sandwich"
customizations: "As served"
kcal: 630
protein: 30
carbs: 58
fat: 10
fiber: 3
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/ubkcphxhphh0/6eWteuQMjRtyQjxnYls5a1/978d4208c77de257455362434eb59b90/DD_W9_nutrition_guide.pdf"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "pork"
item_math: "Sourdough Breakfast Sandwich 630/30/58/10/3"
notes: "Contains pork (breakfast meat). Dunkin' serves breakfast all day."
```

```yaml
chain: "Dunkin'"
menu_item: "Bacon & Cheddar Omelet Bites"
customizations: "Order two servings (4 bites)"
kcal: 560
protein: 34
carbs: 14
fat: 20
fiber: 0
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/ubkcphxhphh0/6eWteuQMjRtyQjxnYls5a1/978d4208c77de257455362434eb59b90/DD_W9_nutrition_guide.pdf"
checked: "2026-12-29"
slot: "breakfast"
main_protein: "pork"
item_math: "2 x Bacon & Cheddar Omelet Bites (2) 280/17/7/10/0"
notes: ""
```

```yaml
chain: "Sweetgreen"
menu_item: "Chicken Pesto Parm Bowl"
customizations: "As served"
kcal: 510
protein: 38
carbs: 30
fat: 24
fiber: 6
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.sweetgreen.com/nutrition/bentonville"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Chicken Pesto Parm Bowl 510/38/30/24/6"
notes: "Location nutrition table (Bentonville); values can vary by location."
```

```yaml
chain: "Sweetgreen"
menu_item: "Kale Caesar Salad"
customizations: "With chicken, as served"
kcal: 545
protein: 41
carbs: 18
fat: 35
fiber: 5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.sweetgreen.com/nutrition/bentonville"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Kale Caesar 545/41/18/35/5"
notes: "Location table; may vary."
```

```yaml
chain: "Sweetgreen"
menu_item: "Buffalo Chicken Salad"
customizations: "As served"
kcal: 580
protein: 37
carbs: 30
fat: 35
fiber: 8
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.sweetgreen.com/nutrition/bentonville"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Buffalo Chicken Salad 580/37/30/35/8"
notes: "Location table; may vary."
```

```yaml
chain: "Sweetgreen"
menu_item: "Steak Honey Crunch Bowl"
customizations: "As served"
kcal: 605
protein: 32
carbs: 43
fat: 33
fiber: 5
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.sweetgreen.com/nutrition/bentonville"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Steak Honey Crunch Bowl 605/32/43/33/5"
notes: "Location table; may vary."
```

```yaml
chain: "CAVA"
menu_item: "Greek Salad Bowl"
customizations: "As served (curated bowl)"
kcal: 580
protein: 37
carbs: 19
fat: 40
fiber: 8
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/kugm9fp9ib18/6MogUPDXpVxP9BN37ZsK8C/0431e524827fed0e1b75dd9dba2969e2/WI_27_AN_MKTAN12018_NC.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Greek Salad Bowl 580/37/19/40/8"
notes: ""
```

```yaml
chain: "CAVA"
menu_item: "Steak + Harissa Bowl"
customizations: "As served (curated bowl)"
kcal: 620
protein: 37
carbs: 41
fat: 35
fiber: 7
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/kugm9fp9ib18/6MogUPDXpVxP9BN37ZsK8C/0431e524827fed0e1b75dd9dba2969e2/WI_27_AN_MKTAN12018_NC.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Steak + Harissa Bowl 620/37/41/35/7"
notes: ""
```

```yaml
chain: "CAVA"
menu_item: "Greens + Grains bowl: Super Greens, double Grilled Chicken"
customizations: "Super Greens base; double grilled chicken; no dressing"
kcal: 535
protein: 59
carbs: 12
fat: 26.5
fiber: 6
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/kugm9fp9ib18/6MogUPDXpVxP9BN37ZsK8C/0431e524827fed0e1b75dd9dba2969e2/WI_27_AN_MKTAN12018_NC.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Super Greens 35/3/6/0.5/4 + 2 x Grilled Chicken 250/28/3/13/1"
notes: ""
```

```yaml
chain: "CAVA"
menu_item: "Greens + Grains bowl: Super Greens, double Glazed Salmon"
customizations: "Super Greens base; double glazed salmon; no dressing"
kcal: 675
protein: 49
carbs: 16
fat: 46.5
fiber: 4
contains_meat: "yes"
contains_seafood: "yes"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/kugm9fp9ib18/6MogUPDXpVxP9BN37ZsK8C/0431e524827fed0e1b75dd9dba2969e2/WI_27_AN_MKTAN12018_NC.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "seafood"
item_math: "Super Greens 35/3/6/0.5/4 + 2 x Glazed Salmon 320/23/5/23/0"
notes: ""
```

```yaml
chain: "Jimmy John's"
menu_item: "Hunter's Club Unwich"
customizations: "Unwich (lettuce wrap), as served"
kcal: 480
protein: 42
carbs: 5
fat: 32
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.jimmyjohns.com/nutrition (official Jimmy John's nutrition PDFs, effective 8.4.2025 and Unwich 11.24.2025)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "Hunter's Club Unwich 480/42/5/32/2"
notes: "Hunter's Club is roast beef and turkey."
```

```yaml
chain: "Jimmy John's"
menu_item: "Billy Club Unwich"
customizations: "Unwich (lettuce wrap), as served"
kcal: 460
protein: 37
carbs: 7
fat: 30
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.jimmyjohns.com/nutrition (official Jimmy John's nutrition PDFs, effective 8.4.2025 and Unwich 11.24.2025)"
checked: "2026-12-29"
slot: "dinner"
main_protein: "beef"
item_math: "Billy Club Unwich 460/37/7/30/2"
notes: "Club includes pork meats; marked pork to be safe."
```

```yaml
chain: "Jimmy John's"
menu_item: "Country Club Unwich"
customizations: "Unwich (lettuce wrap), as served"
kcal: 430
protein: 35
carbs: 8
fat: 28
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "yes"
breakfast_hours_only: "no"
source_url: "https://www.jimmyjohns.com/nutrition (official Jimmy John's nutrition PDFs, effective 8.4.2025 and Unwich 11.24.2025)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "Country Club Unwich 430/35/8/28/2"
notes: "Includes ham."
```

```yaml
chain: "Jimmy John's"
menu_item: "Turkey Tom Unwich"
customizations: "Unwich; add turkey (regular 8\" add-on portion)"
kcal: 310
protein: 29
carbs: 6
fat: 17.5
fiber: 2
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://www.jimmyjohns.com/nutrition (official Jimmy John's nutrition PDFs, effective 8.4.2025 and Unwich 11.24.2025)"
checked: "2026-12-29"
slot: "lunch"
main_protein: "turkey"
item_math: "Turkey Tom Unwich 250/15/5/17/2 + Turkey REG add-on (8\"/Unwich) 60/14/1/0.5/0"
notes: "Current f10: matches, but 29 g protein is just under 30."
```

```yaml
chain: "Qdoba"
menu_item: "Double Protein Bowl - Chicken"
customizations: "As served"
kcal: 690
protein: 51
carbs: 42
fat: 38
fiber: 7
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/0tc4847zqy12/bQFJBCmsAk4ww4qzdfAOm/770521b9d06cfd25c2171f39dc94cbca/Nutrition_Guide_12.16.26.pdf"
checked: "2026-12-29"
slot: "dinner"
main_protein: "chicken"
item_math: "Double Protein Bowl - Chicken 690/51/42/38/7"
notes: ""
```

```yaml
chain: "Qdoba"
menu_item: "Citrus Lime Chicken Salad"
customizations: "As served"
kcal: 520
protein: 31
carbs: 46
fat: 26
fiber: 1
contains_meat: "yes"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/0tc4847zqy12/bQFJBCmsAk4ww4qzdfAOm/770521b9d06cfd25c2171f39dc94cbca/Nutrition_Guide_12.16.26.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "chicken"
item_math: "Citrus Lime Chicken Salad 520/31/46/26/1"
notes: ""
```

```yaml
chain: "Qdoba"
menu_item: "Impossible Taco Salad"
customizations: "As served (select locations)"
kcal: 510
protein: 31
carbs: 46
fat: 23
fiber: 5
contains_meat: "no"
contains_seafood: "no"
contains_pork: "no"
breakfast_hours_only: "no"
source_url: "https://assets.ctfassets.net/0tc4847zqy12/bQFJBCmsAk4ww4qzdfAOm/770521b9d06cfd25c2171f39dc94cbca/Nutrition_Guide_12.16.26.pdf"
checked: "2026-12-29"
slot: "lunch"
main_protein: "vegetarian"
item_math: "Impossible Taco Salad 510/31/46/23/5"
notes: "Vegetarian; select locations only."
```

## Current list (lib/data/fastFood.ts, 25 orders) re-checked

| id | Current | Official re-check | Status |
|---|---|---|---|
| f01 | Chick-fil-A Grilled Nuggets 12 ct + Kale Crunch, 370/42 | 200+170=370, 38+4=42 | Match |
| f02 | Chipotle Chicken Bowl, 570/45 | 180+210+130+20+25+5=570, P 45 | Match |
| f03 | McDonald's Egg McMuffin + apple slices, 325/17 | 310+15=325, P 17 | Match, but only 17 g protein |
| f04 | Taco Bell Cantina Chicken Bowl, no sour cream, 560/26 | 578.5-18.3=560.2 kcal, P about 25.3 | Calories match; protein about 25, not 26. Under 30 g |
| f05 | Wendy's Grilled Chicken Ranch Wrap, 410/27 | Official item page 410/27 | Match, but 27 g protein |
| f06 | Starbucks egg bites + spinach wrap, 460/32 | 170+290=460, 12+20=32 | Match |
| f07 | Subway 6" turkey, double turkey, mustard, 315/31 | 270+50+10=330, P 31 | Calories off (330) |
| f08 | Panera Greek Salad with Chicken, whole, half dressing, 540/30 | Whole 760/30; Greek dressing half 220 | Matches only if "use half" means half the dressing: 760-220=540 |
| f09 | Panda Grilled Teriyaki Chicken + Super Greens, 460/46 | 280+180=460, 38+8=46 | Match (archived official page, Dec 9, 2026) |
| f10 | Jimmy John's Turkey Tom Unwich, add turkey, 310/29 | 250+60=310, 15+14=29 | Match, but 29 g protein |
| f11 | Chipotle Double Chicken Salad, 430/64 | 360+20+25+5=410 without a greens row | Does not match; salad greens are not listed separately in current data |
| f12 | Chipotle Sofritas Bowl, 525/24 | No rice 330; with white rice 540 | Does not match either way |
| f13 | Chick-fil-A Grilled Chicken Sandwich, no mayo, + fruit cup, 440/29 | 390+60=450 as served; mayo not listed separately | Does not match (450 as served) |
| f14 | Chick-fil-A Egg White Grill + fruit cup, 360/26 | 300+60=360, 27+1=28 | Protein off (28) |
| f15 | Starbucks Chicken & Maple Butter Egg Bites + ..., 340/24 | Item not on current Starbucks food menu | Possibly discontinued |
| f16 | Starbucks oatmeal + egg white bites, 340/17 | 160+170=330, P 17 | Calories off (330) |
| f17 | Panera Mediterranean Bowl with chicken, 510/32 | Not in the 11/4/2026 guide | Not found; possibly discontinued |
| f18 | Panera Greek Salad no chicken + Ten Vegetable Soup, 430/16 | Ten Vegetable Soup not in current guide | Not found |
| f19 | Subway 6" rotisserie chicken, double, 380/40 | 310+90+10=410, P 39 | Off (410/39) |
| f20 | Subway Veggie Delite salad, extra cheese, avocado, 280/14 | 140+110+45+10=305, P 17 | Off (305/17) |
| f21 | Panda String Bean Chicken Breast + Super Greens, 310/24 | 210+180=390, 15+8=23 | Off (390/23) |
| f22 | Panda Eggplant Tofu + Super Greens, 360/14 | 310+180=490, 8+8=16 | Off (490/16) |
| f23 | McDonald's 2 Egg McMuffins, no Canadian bacon, + apple, 490/26 | 2x310 - 2x15 + 15 = 605 kcal | Calories off; Canadian bacon protein is not listed separately, so customized protein can't be computed |
| f24 | Wendy's Grilled Chicken Sandwich, no mayo + apple bites, 430/35 | No Grilled Chicken Sandwich on the current Wendy's menu | Not found; possibly discontinued |
| f25 | Wendy's Apple Pecan Salad, grilled chicken, light dressing, 420/32 | Entree 420/30; dressing packet 90/0 | Protein off (30) |

## Gaps and caveats

- Five Guys: only one qualifying order, a double burger in a lettuce wrap (no bun). With the bun it is over 700 kcal.
- Raising Cane's: only 5 chicken fingers with no sauce or sides qualifies (650/65). Combos are over 700.
- Dunkin': only two qualifying orders. Most sandwiches are under 30 g protein.
- Panda Express: the live nutrition page returned 403, so values come from the official page archived Dec 9, 2026. Current Nutritionix values differ and were not used.
- Whataburger: the official PDF is dated Feb 2021. The Nutritionix mirror shows the same values for the items used.
- Culver's: values come from the Nutritionix menu embedded on Culver's official nutrition page (generated Nov 30, 2026).
- Taco Bell and Jimmy John's: official nutrition pages link to or embed Nutritionix, so those values are treated as official.
- Sweetgreen: values are from one location's nutrition table and can vary by location.
- Turkey orders are tagged main_protein "turkey" rather than forced into beef/chicken/seafood/pork/vegetarian.
- Fiber is left as "not totaled" where components are listed as "<1".
- Breakfast coverage: 13 breakfast orders. Chains without a breakfast order either have no breakfast menu or no breakfast item reaching 30 g protein under 700 kcal.
- No chain is still pending, but seafood is thin: only one seafood order (CAVA double glazed salmon on super greens).
