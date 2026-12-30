export const SEAFOOD = "fish|seafood|salmon|tuna|shrimp|prawn|cod|tilapia|halibut|haddock|trout|snapper|mahi[- ]mahi|sea ?bass|swordfish|sardine|mackerel|herring|catfish|clam|mussel|oyster(?! mushroom)|squid|calamari|octopus|crab|lobster|crayfish|crawfish|scallop|anchov(?:y|ie)|caviar|surimi";
export const PORK_FOODS = "pork|bacon|ham|sausage|prosciutto|pancetta|guanciale|chorizo|lard|pepperoni|salami|mortadella|bratwurst|kielbasa|soppressata|frankfurter|hot dog(?! buns?)";
export const BEEF_FOODS = "beef|steak|brisket|sirloin|rib-?eye|ground chuck|hamburger(?! buns?)|pastrami|chuck roast|top round|short rib";
export const foods = (list: string) => new RegExp(`\\b(?:${list})(?:e?s)?\\b`, "i");
const PORK = foods(PORK_FOODS);
const NOT_PORK = /\b(turkey|chicken|beef|vegan|vegetarian|plant[- ]based)\b/i;

/**
 * The foods behind each choice on the avoid list, sauces and mixes included: soy sauce has wheat, Worcestershire has fish.
 * When a brand might go either way it counts, because leaving out one meal costs less than planning the wrong one.
 */
const ALSO: [chip: string, typed: RegExp, foods: RegExp][] = [
  ["fish_seafood", /^(?:fish|seafood|shellfish)$/, foods(`${SEAFOOD}|worcestershire sauce`)],
  ["pork", /^pork$/, PORK],
  ["beef", /^beef$/, foods(BEEF_FOODS)],
  ["nuts", /^nut$/, foods("almond|peanut|walnut|cashew|pecan|pistachio|hazelnut|macadamia|pine nut|brazil nut|praline|marzipan|nutella|granola")],
  ["gluten", /^(?:gluten|wheat|celiac)$/, foods("(?<!(?:almond|coconut|rice|corn|chickpea|tapioca|cassava|gluten[- ]free|oat) )flour|bread|tortilla|pasta|bagel|pita|bun|cracker|spaghetti|macaroni|penne|linguine|fettuccine|lasagna|lasagne|orzo|rigatoni|ravioli|tortellini|gnocchi|(?<!rice )noodle|granola|oat|crouton|tortilla chip|breadcrumb|soy sauce|teriyaki sauce|worcestershire sauce|enchilada sauce|seasoning mix|couscous|bulgur|barley|rye|seitan|tempeh|high[- ]protein pasta|panko|bread ?crumb|baguette|croissant|naan|ciabatta|sourdough|pie crust|puff pastry|phyllo")],
  ["dairy", /^(?:dairy|lactose)$/, foods("milk|(?<!(?:peanut|almond|nut|cashew|apple) )butter|cheese|yogurt|whey|ranch dressing|(?<!coconut )cream(?! of tartar)|half[- ]and[- ]half|buttermilk|ricotta|cheddar|mozzarella|parmesan|gruyere|brie|gouda|provolone|mascarpone|cr[eè]me fra[iî]che|ghee|paneer|halloumi|queso|kefir")],
  ["eggs", /^egg$/, foods("egg|yolk|mayonnaise|mayo|meringue|ranch dressing|high[- ]protein pasta")],
  ["tofu_soy", /^(?:tofu|soy)$/, foods("tofu|teriyaki sauce|soy|soybean|edamame|tempeh|miso|tamari|high[- ]protein pasta")],
  ["mushrooms", /^mushroom$/, foods("mushroom|shiitake|portobello|portabella|cremini|porcini|chanterelle")],
  ["spicy", /^spicy$/, foods("cayenne|chipotle|red pepper flake|chil[ei]|chilli|jalape[nñ]o|habanero|serrano|gochujang|harissa|hot sauce|sriracha|buffalo sauce|enchilada sauce|taco seasoning|curry")],
  ["avocado", /^avocado$/, foods("avocado|guacamole")],
];

/** Whether any of these food names is something this choice avoids. `term` is the choice as typed, normalized. */
export function avoids(choice: string, term: string, names: readonly string[]): boolean {
  const list = ALSO.find(([chip, typed]) => chip === choice || typed.test(term));
  if (!list) return false;
  return names.some((name) => list[2].test(name) && !(list[0] === "pork" && !/\bpork\b/i.test(name) && NOT_PORK.test(name)));
}
