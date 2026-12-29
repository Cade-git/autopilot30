#!/usr/bin/env python3
import csv, json, os, re, sys, glob
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from catalog import CATALOG
SRC = ['usda/FoodData_Central_sr_legacy_food_csv_2018-04', 'usda/FoodData_Central_foundation_food_csv_2025-04-24', 'usda/FoodData_Central_survey_food_csv_2024-10-31']
def load_fdc():
    foods, nuts = {}, {}
    for S in SRC:
        for r in csv.DictReader(open(os.path.join(HERE, S, 'food.csv'))):
            foods[int(r['fdc_id'])] = (r['data_type'], r['description'])
        for r in csv.DictReader(open(os.path.join(HERE, S, 'food_nutrient.csv'))):
            if r['nutrient_id'] in ('1008','1003','1005','1004','1079','2047','2048') and r['amount'] != '':
                nuts.setdefault(int(r['fdc_id']), {})[r['nutrient_id']] = float(r['amount'])
    return foods, nuts
FOODS, NUTS = load_fdc()
def per100(fid):
    n = NUTS.get(fid, {})
    kcal = n.get('1008', n.get('2048', n.get('2047')))
    if kcal is None: raise KeyError('no energy for FDC %s' % fid)
    return {'kcal': kcal, 'protein': n.get('1003', 0.0), 'carbs': n.get('1005', 0.0), 'fat': n.get('1004', 0.0), 'fiber': n.get('1079', 0.0)}
ING = {}
for key, (fid, name, state, aisle, units, note) in CATALOG.items():
    dt, desc = FOODS[fid]
    ING[key] = {'key': key, 'fdc_id': fid, 'fdc_description': desc, 'fdc_data_type': dt, 'name': name, 'state': state, 'aisle': aisle, 'unit_grams': units, 'portion_note': note, 'per_100g': per100(fid)}
KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fiber']
def r1(x): return round(x + 1e-9, 1)
def compute_recipe(rec):
    ings = []
    tot = {k: 0.0 for k in KEYS}
    for (key, amount, unit) in rec['ingredients']:
        ing = ING[key]
        if unit == 'g': grams = amount
        else:
            if unit not in ing['unit_grams']:
                raise KeyError('%s: unit %r not defined for %s (have %s)' % (rec['name'], unit, key, list(ing['unit_grams'])))
            grams = amount * ing['unit_grams'][unit]
        vals = {k: r1(ing['per_100g'][k] * grams / 100.0) for k in KEYS}
        for k in KEYS: tot[k] += vals[k]
        ings.append({'name': ing['name'], 'amount': amount, 'unit': unit, 'state': ing['state'], **vals, 'grams': r1(grams), 'fdc_id': ing['fdc_id'], 'aisle': ing['aisle']})
    per = {k: r1(tot[k] / rec['servings']) for k in KEYS}
    return ings, {k: r1(v) for k, v in tot.items()}, per
def load_evidence_db():
    db = {}
    for f in glob.glob(os.path.join(HERE, 'src/sites/*_ratings.jsonl')):
        for l in open(f):
            try: r = json.loads(l)
            except Exception: continue
            if r.get('rating') is None: continue
            db[r['url'].rstrip('/')] = r
    p = os.path.join(HERE, 'evidence_extra.json')
    extra = json.load(open(p)) if os.path.exists(p) else {}
    extra = {k.rstrip('/'): v for k, v in extra.items()}
    return db, extra

def evidence_for(url, db, extra):
    u = url.rstrip('/')
    if u in extra:
        e = extra[u]
        return {'url': url, 'metric': e['metric'], 'checked': e['checked'], '_pass': bool(e.get('pass', False))}
    r = db.get(u)
    if not r:
        return {'url': url, 'metric': 'NOT FOUND', 'checked': '', '_pass': False}
    label = 'reviews' if r.get('count_field') == 'reviewCount' else 'ratings'
    rating = float(r['rating'])
    rs = ('%.2f' % rating).rstrip('0').rstrip('.')
    metric = '%s stars / %s %s' % (rs, format(int(r['count'] or 0), ','), label)
    ok = rating >= 4.5 and (r['count'] or 0) >= 100
    return {'url': url, 'metric': metric, 'checked': r['checked'], '_pass': ok}

# All string scalars are written as JSON double-quoted strings, which are valid YAML.
def ys(s): return json.dumps(str(s), ensure_ascii=False)
def yn(v): return 'yes' if v else 'no'
def num(x):
    if isinstance(x, float) and x.is_integer(): return str(int(x))
    return str(x)

def meal_yaml(m):
    L = ['~~~yaml']
    L.append('name: ' + ys(m['name']))
    L.append('slot: ' + m['slot'])
    L.append('main_protein: ' + m['main_protein'])
    L.append('servings: ' + str(m['servings']))
    L.append('prep_minutes: ' + str(m['prep_minutes']))
    L.append('ingredients:')
    for i in m['ingredients']:
        L.append('  - name: ' + ys(i['name']))
        L.append('    amount: ' + num(i['amount']))
        L.append('    unit: ' + ys(i['unit']))
        L.append('    state: ' + i['state'])
        for k in KEYS: L.append('    %s: %.1f' % (k, i[k]))
        L.append('    grams: %.1f' % i['grams'])
        L.append('    fdc_id: %d' % i['fdc_id'])
    L.append('per_serving:')
    for k in KEYS: L.append('  %s: %.1f' % (k, m['per_serving'][k]))
    L.append('steps:')
    for s in m['steps']: L.append('  - ' + ys(s))
    L.append('quick: ' + yn(m['quick']))
    L.append('microwave: ' + yn(m['microwave']))
    L.append('treat: ' + yn(m['treat']))
    L.append('cost_tier: ' + ys(m['cost_tier']))
    L.append('evidence:')
    for e in m['evidence']:
        L.append('  - url: ' + ys(e['url']))
        L.append('    metric: ' + ys(e['metric']))
        L.append('    checked: ' + ys(e['checked']))
    L.append('id: ' + m['id'])
    L.append('eating_style: ' + ys(m['eating_style']))
    if m.get('also_fits'): L.append('also_fits: [' + ', '.join(m['also_fits']) + ']')
    L.append('contains_pork: ' + yn(m['contains_pork']))
    L.append('beef_egg_rice: ' + yn(m['beef_egg_rice']))
    if m.get('lightened'): L.append('lightened: ' + ys(m['lightened']))
    L.append('~~~')
    return '\n'.join(L).replace('~~~', chr(96) * 3)
PORK_KEYS = ('bacon_cooked', 'canadian_bacon', 'ham_deli', 'ham_cooked', 'pork_sausage', 'pork_loin_raw')
EGG_KEYS = ('egg', 'egg_white', 'egg_hardboiled')

def build():
    from recipes_data import RECIPES, DROPPED
    db, extra = load_evidence_db()
    meals, problems = [], []
    for idx, rec in enumerate(RECIPES, 1):
        ings, tot, per = compute_recipe(rec)
        evs = [evidence_for(u, db, extra) for u in rec['evidence']]
        if not any(e['_pass'] for e in evs):
            problems.append('%s: no passing evidence -> ' % rec['name'] + '; '.join('%s [%s]' % (e['url'], e['metric']) for e in evs))
        keys = [k for k, _, _ in rec['ingredients']]
        beef = rec['main_protein'] == 'beef'
        m = {
            'name': rec['name'], 'slot': rec['slot'], 'main_protein': rec['main_protein'],
            'servings': rec['servings'], 'prep_minutes': rec['prep_minutes'],
            'ingredients': ings, 'per_serving': per, 'steps': rec['steps'],
            'quick': rec['prep_minutes'] <= 15,
            'microwave': bool(rec.get('microwave', False)), 'treat': bool(rec.get('treat', False)),
            'cost_tier': rec['cost_tier'],
            'evidence': [{'url': e['url'], 'metric': e['metric'], 'checked': e['checked']} for e in evs],
            'id': 'el%03d' % idx, 'eating_style': rec['eating_style'],
            'also_fits': rec.get('also_fits', []),
            'contains_pork': any(k in PORK_KEYS for k in keys) or rec['main_protein'] == 'pork',
            'beef_egg_rice': beef and any(k in EGG_KEYS for k in keys) and any(k.startswith('rice_') for k in keys),
            'lightened': rec.get('lightened', ''),
            'per_recipe_total': tot,
        }
        meals.append(m)
    return meals, problems, DROPPED

def summary_tables(meals):
    slots = ['breakfast', 'lunch', 'dinner', 'snack']
    prots = ['beef', 'chicken', 'seafood', 'pork', 'vegetarian']
    lines = ['| Slot | ' + ' | '.join(prots) + ' | Total |', '|---|' + '---|' * (len(prots) + 1)]
    def row(label, ms):
        return '| ' + label + ' | ' + ' | '.join(str(sum(1 for m in ms if m['main_protein'] == p)) for p in prots) + ' | %d |' % len(ms)
    for s in slots:
        lines.append(row(s, [m for m in meals if m['slot'] == s]))
    ld = [m for m in meals if m['slot'] in ('lunch', 'dinner')]
    lines.append(row('lunch + dinner', ld))
    lines.append(row('all slots', meals))
    pct = ', '.join('%s %.0f%%' % (p, 100.0 * sum(1 for m in ld if m['main_protein'] == p) / max(1, len(ld))) for p in prots)
    return '\n'.join(lines), pct

def write_outputs(meals, dropped):
    table, pct = summary_tables(meals)
    hp = os.path.join(HERE, 'intro.md')
    intro = open(hp).read() if os.path.exists(hp) else '# EasyLean recipe library\n'
    ber = sum(1 for m in meals if m['beef_egg_rice'])
    parts = [intro.rstrip(), '', '## Final counts by slot and main protein', '', table, '',
             'Lunch + dinner protein mix: %s. Beef + egg + rice meals: %d.' % (pct, ber), '', '## Meals', '']
    for m in meals:
        parts.append('### %s · %s' % (m['id'], m['name']))
        parts.append('')
        parts.append(meal_yaml(m))
        parts.append('')
    parts.append('## Dropped dishes (could not meet the proof bar, or cut)')
    parts.append('')
    for d in (dropped or ['(none recorded)']):
        parts.append('- ' + d)
    parts.append('')
    open(os.path.join(HERE, 'recipe-library.md'), 'w').write('\n'.join(parts))
    out = {'schema': 'easylean-recipe-library-v1', 'generated_by': 'compute_macros.py',
           'nutrition_source': 'USDA FoodData Central CSV downloads (SR Legacy 2018-04, Foundation Foods 2025-04-24, FNDDS 2024-10-31)',
           'field_notes': {'ingredients': 'amount/unit and kcal/protein/carbs/fat/fiber are for the FULL recipe (all servings); grams is the computed weight',
                           'per_serving': 'equals sum of ingredient values divided by servings (checked by --check)'},
           'meals': meals}
    json.dump(out, open(os.path.join(HERE, 'recipe-library.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump(ING, open(os.path.join(HERE, 'usda-cache.json'), 'w'), indent=1, ensure_ascii=False)

def parse_blocks(md):
    fence = chr(96) * 3
    blocks = re.findall(re.escape(fence) + r'yaml\n(.*?)\n' + re.escape(fence), md, re.S)
    return [mini_yaml(b) for b in blocks]

def scalar(v):
    v = v.strip()
    if v.startswith(chr(34)): return json.loads(v)
    if v.startswith('['): return [x.strip() for x in v[1:-1].split(',') if x.strip()]
    if re.fullmatch(r'-?\d+', v): return int(v)
    if re.fullmatch(r'-?\d+\.\d+', v): return float(v)
    return v

def mini_yaml(b):
    root, mode, item = {}, None, None
    for line in b.split('\n'):
        if not line.strip(): continue
        indent = len(line) - len(line.lstrip())
        s = line.strip()
        if indent == 0:
            k, _, v = s.partition(':')
            if v.strip() == '':
                root[k] = [] if k in ('ingredients', 'steps', 'evidence') else {}
                mode = k
            else:
                root[k] = scalar(v); mode = None
        elif indent == 2:
            if mode in ('ingredients', 'evidence') and s.startswith('- '):
                item = {}; root[mode].append(item)
                k, _, v = s[2:].partition(':'); item[k] = scalar(v)
            elif mode == 'steps' and s.startswith('- '):
                root['steps'].append(scalar(s[2:]))
            else:
                k, _, v = s.partition(':'); root[mode][k] = scalar(v)
        elif indent == 4:
            k, _, v = s.partition(':'); item[k] = scalar(v)
    return root

def check():
    md = open(os.path.join(HERE, 'recipe-library.md')).read()
    js = json.load(open(os.path.join(HERE, 'recipe-library.json')))['meals']
    blocks = parse_blocks(md)
    errs = []
    if len(blocks) != len(js): errs.append('block count %d != json meals %d' % (len(blocks), len(js)))
    names = set()
    for b, m in zip(blocks, js):
        nm = m['name']
        if b.get('name') != nm: errs.append('order/name mismatch %s vs %s' % (b.get('name'), nm))
        if nm in names: errs.append('duplicate name ' + nm)
        names.add(nm)
        for src, mm in (('md', b), ('json', m)):
            serv = mm['servings']
            for k in KEYS:
                s = sum(float(i[k]) for i in mm['ingredients'])
                ps = float(mm['per_serving'][k])
                if abs(s / serv - ps) > 0.0501 + 1e-9:
                    errs.append('%s [%s] %s: sum %.1f/%s = %.2f vs per_serving %.1f' % (nm, src, k, s, serv, s / serv, ps))
            P, C, F, K = (float(mm['per_serving'][x]) for x in ('protein', 'carbs', 'fat', 'kcal'))
            atw = 4 * P + 4 * C + 9 * F
            if atw > 0 and abs(K - atw) > max(0.15 * atw, 25):
                errs.append('%s [%s] kcal %.0f vs 4P+4C+9F %.0f (>15%%)' % (nm, src, K, atw))
            if float(mm['per_serving']['fiber']) > float(mm['per_serving']['carbs']) + 0.01:
                errs.append(nm + ' fiber > carbs')
            if not mm.get('evidence'): errs.append(nm + ' no evidence')
            for e in mm.get('evidence', []):
                if e['metric'] == 'NOT FOUND': errs.append(nm + ' evidence not found: ' + e['url'])
        for k in KEYS:
            if abs(float(b['per_serving'][k]) - float(m['per_serving'][k])) > 1e-6:
                errs.append('%s md/json per_serving %s differ' % (nm, k))
    print('checked %d YAML blocks and %d JSON meals' % (len(blocks), len(js)))
    if errs:
        print('FAIL')
        for e in errs: print(' -', e)
        return 1
    print('PASS: per_serving == sum(ingredients)/servings for every meal in md and json; Atwater sanity ok')
    return 0

if __name__ == '__main__':
    if '--check' in sys.argv: sys.exit(check())
    meals, problems, dropped = build()
    write_outputs(meals, dropped)
    print('wrote %d meals' % len(meals))
    table, pct = summary_tables(meals)
    print(table)
    print('lunch+dinner mix:', pct)
    if problems:
        print('%d meals without passing evidence:' % len(problems))
        for p in problems: print(' -', p)
    sys.exit(check())
