#!/usr/bin/env python3
"""Builds core/data/cities.json, the list behind the city picker, from GeoNames (CC BY 4.0, geonames.org).

    python3 -I tools/make_cities.py <folder with cities15000.txt and countryInfo.txt>

Both files are at https://download.geonames.org/export/dump/ (cities15000.zip holds the first). Keeps places of 50,000 people
and more, every capital, and from 15,000 up in countries where most people pray or may well look for a smaller town. Nothing
north of 65 degrees: on some days there is no sunrise or sunset there to work a time out from.

The file: {countries: {EG: name}, zones: [tz, ...], cities: [[id, name, plain name or 0, Arabic name or 0, country, lat, lon, zone index, people in thousands], ...]},
the biggest city first."""
import json, os, re, sys

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
ARAB = set('DZ BH KM DJ EG IQ JO KW LB LY MR MA OM PS QA SA SO SD SY TN AE YE'.split())
SMALL = ARAB | set('TR ID MY PK BD IR AF UZ TJ TM KG AZ SN ML NE GM GN SL NG AL XK BA MV BN GB'.split())
MARKS = re.compile('[\u064b-\u0652]')
LETTERS = re.compile(r'^[\u0621-\u063a\u0641-\u0652 -]+$')
# where the list has no good spelling
ARABIC = {104515: 'مكة المكرمة', 109223: 'المدينة المنورة', 105343: 'جدة', 361058: 'الإسكندرية', 292223: 'دبي', 379252: 'الخرطوم',
          292968: 'أبوظبي', 170654: 'دمشق', 2210247: 'طرابلس', 250441: 'عمّان', 94824: 'كربلاء', 2485926: 'وهران', 88319: 'بنغازي',
          163345: 'طرطوس', 292932: 'عجمان', 107304: 'بريدة', 2507480: 'الجزائر'}
COUNTRY_NAMES = {'PS': 'Palestine', 'AE': 'UAE', 'GB': 'UK', 'US': 'USA', 'XK': 'Kosovo', 'CD': 'DR Congo', 'CG': 'Congo'}

countries = {}
for line in open(os.path.join(src, 'countryInfo.txt'), encoding='utf-8'):
    if not line.startswith('#'):
        f = line.rstrip('\n').split('\t')
        countries[f[0]] = COUNTRY_NAMES.get(f[0], f[4])

rows = []
for line in open(os.path.join(src, 'cities15000.txt'), encoding='utf-8'):
    f = line.rstrip('\n').split('\t')
    gid, name, plain, alt, lat, lon, code, cc, pop, tz = int(f[0]), f[1], f[2], f[3], float(f[4]), float(f[5]), f[7], f[8], int(f[14]), f[17]
    if code in ('PPLX', 'PPLH', 'PPLQ', 'PPLW') or abs(lat) > 65 or cc not in countries:
        continue
    if pop < 50000 and code != 'PPLC' and cc not in SMALL:
        continue
    arabic = 0
    if cc in ARAB:
        name = plain.replace('`', "'")  # Shubra, not Shubr\u0101: the letters with marks are a transcription, not a spelling
        # the way it is written on a map: with its article and its final taa rather than the loose spelling
        found = [a for a in alt.split(',') if LETTERS.match(a) and 'مدينة' not in a]
        arabic = ARABIC.get(gid) or MARKS.sub('', max(found, key=lambda a: (a.startswith('ال') * 2 + ('ة' in a) - a.endswith('ه'), -found.index(a)), default='')) or 0
    rows.append((pop, [gid, name, plain if plain != name else 0, arabic, cc, round(lat, 3), round(lon, 3), tz, round(pop / 1000)]))
rows.sort(key=lambda r: (-r[0], r[1][0]))
rows = [r for _, r in rows]
zones = sorted({r[7] for r in rows})
for r in rows:
    r[7] = zones.index(r[7])
used = {r[4] for r in rows}
out = os.path.join(here, 'core', 'data', 'cities.json')
head = json.dumps({'source': 'GeoNames, geonames.org, CC BY 4.0', 'countries': {k: v for k, v in sorted(countries.items()) if k in used}, 'zones': zones},
                  ensure_ascii=False, separators=(',', ':'))[:-1]
with open(out, 'w', encoding='utf-8') as fh:
    fh.write(head + ',"cities":[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + ']}\n')
print(f'{len(rows)} cities, {os.path.getsize(out) // 1024} KB')
