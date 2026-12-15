# Couverture de l'import GeoGebra

Feuille de route pour étendre l'import `.ggb`, fondée sur des figures réelles
de geogebra.org. **À mettre à jour à chaque implémentation** : cocher l'item,
noter le gain mesuré et reporter la nouvelle ligne dans l'historique.

## Contrainte absolue : un build léger

Le build fait ~269 Ko, là où DGPad et surtout GeoGebra sont très lourds : c'est
un atout essentiel du projet. Chaque ajout doit rester proportionné à ce qu'il
débloque :

- vérifier la taille du build (`npm run build`) avant et après chaque
  implémentation, et la noter dans l'historique ;
- aucune dépendance nouvelle ;
- réutiliser le moteur existant (`dgp_formula.ts`, objets DGP) plutôt que
  d'ajouter du code parallèle ;
- calcul formel : seulement par le module Giac chargé à la demande
  (chantier `CAS.md`), jamais dans le moteur ; sans lui, la dérivée
  symbolique de DocGeo et l'intégrale numérique ;
- renoncer à une fonctionnalité rare dont le coût en taille est élevé.

## Périmètre

Objectif réaliste : environ 75 % du corpus, en traitant les causes par
fréquence plutôt que figure par figure. Au-delà, chaque figure gagnée coûte
plus que les précédentes et alourdit le build.

Hors périmètre, définitivement :

- le JavaScript des figures, ignoré et signalé (voir `AGENTS.md`) ;
- les commandes qui dépendent d'un service extérieur.

Le calcul formel (CAS), longtemps exclu, est rentré dans le périmètre le
2026-11-22 par décision de l'auteur : il passe par Giac, module séparé
chargé à la demande (`CAS.md`), et ses commandes (`Derivative`, primitive
`Integral`, `IFactor`, `CSolve`…) sont traduites depuis l'étape 4 de ce
chantier (item 93).

Tout le reste est dans le périmètre, y compris les scripts GeoGebra
(GgbScript), traduits en programmes qui s'ouvrent en blocs, les statistiques
(`Mean`, `SD`, `BoxPlot`, `FitPoly`…), les plages du tableur (`A2:A11`, une
liste) et les constructions qui lisent la vue (`Corner`, fonctions de la
figure, `Zip`). Une commande rare n'est pas refusée : elle vient plus tard,
à son rang de fréquence. Une figure testée à la main sur geogebra.org qui
échoue est ajoutée au corpus, pour que sa mesure suive les figures qui
intéressent réellement.

## Mesure

Les outils sont dans `tools/ggb_corpus/`. Le corpus (~470 `.ggb`, 17 Mo) est
hors de git et hors du build.

```sh
python3 tools/ggb_corpus/collect.py 15    # recrée le corpus s'il manque (lent : ~15 min)
npx vitest run --config tools/ggb_corpus/vitest.corpus.config.ts   # importe tout → results.jsonl
python3 tools/ggb_corpus/roots.py         # résumé, causes premières
```

Chaque ligne de `results.jsonl` donne aussi `mismatches` : les angles et
nombres dont la valeur importée diffère de celle que GeoGebra a enregistrée
(« nom enregistrée importée »). Une figure sans élément non importé mais avec
un écart est une erreur silencieuse : elle échoue. Un angle « jamais
rentrant » ou « rentrant » enregistre sa valeur dans le sens direct, avant
son style (relevé dans GeoGebra) : la comparaison en tient compte.
Un texte LaTeX visible que KaTeX refuse, même réparé (`src/objects/latex.ts`),
y est aussi un écart (« latex nom erreur ⟦texte⟧ »).

**Aucune ligne `nom = …`.** `ellipsis` liste les objets que l'éditeur ne
sait pas écrire en une ligne (`lineOf` nul, ou en échec : « nom classe
erreur ») et qu'il montre donc `nom = …`, en lecture seule. Une telle ligne
ne fait que simuler la compatibilité : l'objet ne se lit ni ne se redéfinit,
la figure ne se reconstruit pas dans l'éditeur. Une figure qui en a échoue,
comme pour un élément non importé (règle du 2026-11-17, voulue par l'auteur
du projet : à éviter à tout prix). Une traduction ne passe donc jamais par
des objets auxiliaires sans ligne (`List` de formules, expressions cachées
à script) : elle emploie un objet du moteur que l'éditeur écrit, quitte à en
créer un, avec sa commande, sa ligne et sa balise `.dgo` (comme `BoxPlot`,
item 89). `roots.py` compte ces figures et classe ces lignes par classe
d'objet : autant de leviers.

`roots.py` affiche, pour chaque cause, le nombre de figures touchées et le
nombre de figures où c'est la **seule** cause. Il ne compte pas les échecs en
cascade : un `Segment` qui échoue parce qu'un de ses points dépend d'une
commande non gérée n'est pas une cause. Une cause ne nomme que la commande la
plus extérieure d'un élément (`Circle` pour `Circle(A, r, UnitVector[v])`) :
`roots.py` liste donc ensuite, par nombre de figures, les commandes et
fonctions inconnues de `ggb_translate.ts` (absentes de `HANDLERS`,
`FORMULA_COMMANDS`, `LIST_COMMANDS`, `FUNCTIONS` et `ITEM_FUNCTIONS`) trouvées
à l'intérieur des éléments non importés, cascades comprises. N'y figurent que
les commandes de GeoGebra (celles dont la version compilée de
`doctools_MAIN/public/apps/geogebra` connaît une syntaxe) et les fonctions en
minuscules ; les outils personnalisés (macros, `geogebra_macro.xml`) d'une
figure sont seulement comptés. L'API utilisée est
`api.geogebra.org/v1.0/search/materials?query=…&size=…&from=…`, puis
`/v1.0/materials/<id>?scope=extended` (éléments `type: "G"` → `url` du `.ggb`).

## Méthode et prochaines étapes

Point de reprise d'une nouvelle conversation (état au 2026-11-18 : 332 / 460,
72 %, les figures avec des lignes `= …` comptant comme des échecs, voir
« Mesure » ; objectif réaliste ~75 %, voir « Périmètre »).
Sa2y6MrH (cercle par trois points dont deux confondus, que GeoGebra
dessine comme la droite qui les porte et DocGeo pas du tout) et pa6q3mgr
(légendes LaTeX écrites telles quelles, item 83) restent fausses.

**Lignes `= …`** : plus aucune dans le corpus (item 91). Restent des
expressions cachées à script que la mesure ne voit pas (listes calculées
par programme, `defineList`) : à remplacer de même par des objets que
l'éditeur écrit.

**Ordre des leviers**, par nombre de figures où la cause est seule (refaire
`python3 tools/ggb_corpus/roots.py` avant de choisir, l'ordre évolue) :

1. textes (`text`, 4), chacun à part : `LaTeX` d'une fonction (règles
   d'écriture de GeoGebra, dérivée symbolique), équation d'une droite
   dans un texte (échelle de ses coefficients), outils personnalisés ;
2. `Sequence` restantes (4 figures, jamais seule cause) : `If` d'objets
   (nhznjtge), matrices (rumzymp5), angles (tktnzexh), et VytdxwXH, qui
   demande des `Sequence` de courbes (`CurveCartesian`, nature absente de
   `sequence_object.ts`), la translation d'une courbe et d'une liste de
   courbes, un point sur une liste de segments (`Point(ch, dep)`) et
   `Point(f, 0.1 / f)` ; s'y ajoute le cercle dégénéré de Sa2y6MrH (une
   conique tracée comme une droite : moteur) ;
3. `point` (4), `function`, `image`, `Point`, `Intersect`, `Angle`
   (angles de deux segments de l'espace, Xkv4rNyS, hyv2wxhc) (2
   chacun) ; `functionNVar` : 7 copies d'une même figure (caz8zu6k…),
   surface z = √(x² + y²) cachée, son intersection avec le plan z = 3 et
   le symétrique d'un cône par le plan z = 0 ;
4. scripts restants (12, chacun pour une raison différente : JavaScript
   hors périmètre, redéfinitions (`M = Point(r)`, `P' = Rotate(…)`,
   `Nl = N`), script de mise à jour d'une droite (FGpkP4QP, une
   tangente), `StartAnimation(false)`
   (mFbjcE5n), points que l'élève doit construire (xkpxfWc6 : échec
   normal), `SetCaption`, `SetFixed`, `ParseToNumber`, `RunClickScript`).

**Une étape** :

1. `python3 tools/ggb_corpus/roots.py 'numeric '` liste, par figure, les
   causes premières qui commencent ainsi et leur nombre (1 : seule cause).
   Lire le `geogebra.xml` de la figure (`unzip -p
tools/ggb_corpus/corpus/<f>.ggb geogebra.xml`).
2. En cas de doute sur la sémantique de GeoGebra, la relever plutôt que la
   deviner : `node tools/ggb_corpus/reference.mjs eval "<commande>"…` ou
   `values <f>.ggb <nom>…` (voir l'en-tête du script ; GeoGebra servi sur
   le port 8765). Écrire « relevé dans GeoGebra » dans le commentaire.
3. Implémenter, puis relancer le corpus (`npx vitest run --config
tools/ggb_corpus/vitest.corpus.config.ts`, puis `roots.py`) : vérifier
   le gain, qu'aucune figure n'est perdue, et qu'aucune figure « sans
   perte » n'a d'écart (`mismatches` de `results.jsonl`, voir « Mesure ») :
    ```sh
    python3 -c "import json;[print(r['name'],r['mismatches'][:3]) for r in map(json.loads,open('tools/ggb_corpus/results.jsonl')) if r.get('mismatches') and not r['unsupported']]"
    ```
4. Regarder au moins une figure gagnée à côté de GeoGebra :
   `node tools/ggb_corpus/reference.mjs shot <f>.ggb` (DocGeo servi sur le
   port 5199), puis lire les deux PNG de `tools/ggb_corpus/shots/`. Ne
   compter comme écart que la géométrie, les valeurs, les textes et le
   comportement : le style de DocGeo (étiquette d'un angle le long de sa
   bissectrice, aspect des curseurs…) n'en est pas un.
5. Un test dans `tests/browser/ggb_importer.test.ts` (s'ouvre en blocs
   pour un script), `npx vitest run`, `npx vitest run --config
vitest.browser.config.ts`, `npm run build` (poids des cinq morceaux
   `engine-*` du lecteur, voir l'historique), l'item ici avec son gain et
   la ligne d'historique, puis commit sur demande.

**Pièges rencontrés** :

- un même fichier peut figurer plusieurs fois dans le corpus (copies sous
  des noms différents) : un « gain de 6 » peut n'être qu'une figure ;
- la « seule cause » de `roots.py` ne voit que les éléments signalés :
  vérifier qu'une figure ne cache pas une autre cause avant d'y investir ;
- les entrées d'une commande sont construites avant son traducteur
  (`inputs`) : une commande imbriquée y arrive comme objet auxiliaire
  (`aux n`) ;
- une condition d'affichage peut lire un objet défini plus loin : la
  traiter une fois tous les objets construits ;
- une valeur enregistrée par GeoGebra peut précéder son style (angle
  « jamais rentrant ») : relever la valeur affichée avant de conclure ;
- quelques tests de l'éditeur (« ring circle », pincement, « scrubs
  numbers live ») échouent parfois quand toute la suite tourne en
  parallèle ; ils passent seuls ;
- un nombre indéfini (`null`) là où GeoGebra a enregistré une valeur est
  un écart, sauf si GeoGebra l'affiche lui aussi indéfini (« ? » de
  `reference.mjs values`) : la valeur enregistrée peut être périmée
  (γ de rdjhnput et de ses copies) ;
- l'image de GeoGebra (`shot`) recentre sa vue dans une fenêtre plus
  grande que celle de la figure : comparer les positions relatives, pas
  les pixels.

## Historique

| Date       | Figures sans perte | Build    | Changement                                                           |
| ---------- | ------------------ | -------- | -------------------------------------------------------------------- |
| 2026-09-28 | 105 / 438 (24 %)   | ~254 Ko  | état initial ; 0 plantage, import médian 4 ms, max 170 ms            |
| 2026-09-28 | 120 / 438 (27 %)   | 254,4 Ko | item 1 : textes LaTeX placés dans le repère (+15)                    |
| 2026-09-28 | 138 / 438 (32 %)   | 255,4 Ko | item 2 : images à un coin, à l'écran, coins lus après (+18)          |
| 2026-09-28 | 142 / 438 (32 %)   | 255,4 Ko | item 3 : le degré « ° » comme constante (+4)                         |
| 2026-09-28 | 159 / 438 (36 %)   | 255,6 Ko | item 4 : booléens dépendants, `¬`, longueurs et angles (+17)         |
| 2026-09-28 | 164 / 438 (37 %)   | 256,0 Ko | item 5 : `Corner(n)`, coins et taille de la vue (+5)                 |
| 2026-09-28 | 170 / 438 (39 %)   | 256,5 Ko | item 6 : `TriangleCenter` pour n = 1 à 5 (+6)                        |
| 2026-09-28 | 171 / 438 (39 %)   | 256,9 Ko | item 7 : appel des fonctions de la figure (+1)                       |
| 2026-09-28 | 171 / 438 (39 %)   | 257,4 Ko | item 7 bis : comparaisons chaînées (exactitude, +0)                  |
| 2026-09-28 | 172 / 438 (39 %)   | 258,1 Ko | item 8 : fonctions mathématiques, `Min`, `Max`, `Mod` (+1)           |
| 2026-09-28 | 181 / 438 (41 %)   | 260,1 Ko | item 9 : droites et coniques données par une équation (+9)           |
| 2026-09-28 | 194 / 438 (44 %)   | 261,1 Ko | item 10 : textes, `FractionText`, étiquettes `a'`, `A_{1}` (+13)     |
| 2026-09-28 | 202 / 438 (46 %)   | 264,8 Ko | item 11 : tangentes, pente, dérivée, intégrales, sommes (+8)         |
| 2026-09-28 | 203 / 438 (46 %)   | 265,4 Ko | item 12 : hasard, valeurs enregistrées ou tirées à l'import (+1)     |
| 2026-09-28 | 211 / 438 (48 %)   | 266,5 Ko | item 13 : solides sur polygone, cône, plans, rotations 3D (+8)       |
| 2026-09-28 | 211 / 438 (48 %)   | 267,0 Ko | item 14 : `Take`, `First`, `Last`, `Sequence(n)`, `l(n)` (+0)        |
| 2026-09-28 | 223 / 438 (51 %)   | 268,0 Ko | item 15 : images d'arcs, polygones, coniques, polyèdres (+12)        |
| 2026-09-28 | 230 / 438 (53 %)   | 269,0 Ko | item 16 : suites de polygones, `Rotate` en formule, listes 3D (+7)   |
| 2026-09-28 | 251 / 470 (53 %)   | 269,3 Ko | item 15 bis : images d'images par une transformation (+0)            |
| 2026-09-28 | 251 / 470 (53 %)   | 269,8 Ko | item 15 ter : points sur une perpendiculaire ou parallèle (+0)       |
| 2026-10-03 | —                  | 275,8 Ko | item 17 : pointillés des traits (style, +0)                          |
| 2026-10-03 | —                  | 276,1 Ko | item 18 : opacité des traits (style, +0)                             |
| 2026-10-04 | 232 / 438 (53 %)   | 297,5 Ko | item 19 : `UnitVector` dans une formule (+0)                         |
| 2026-10-04 | 238 / 438 (54 %)   | 298,8 Ko | item 20 : `Mode`, `Roots`, `Point(A, vecteur)` (+6)                  |
| 2026-10-05 | —                  | 300,7 Ko | item 21 : calques (style, +0)                                        |
| 2026-10-06 | —                  | 302,2 Ko | item 22 : grille (style, +0)                                         |
| 2026-10-14 | —                  | 301,1 Ko | item 23 : flèches, noms, nombres et unité π des axes (style, +0)     |
| 2026-10-15 | 229 / 438 (52 %)   | 308,7 Ko | item 25 : ellipse, hyperbole et parabole natives (+0)                |
| 2026-10-14 | —                  | 303,8 Ko | item 24 : noms des objets autres que les points (style, +0)          |
| 2026-10-15 | 238 / 438 (54 %)   | 308,8 Ko | item 24 bis : pas de nom pour un segment de longueur nulle (+9)      |
| 2026-10-15 | 238 / 438 (54 %)   | 309,4 Ko | item 26 : droite, cercle et conique d'équation natifs (+0)           |
| 2026-10-15 | 238 / 438 (54 %)   | 313,3 Ko | item 27 : rotation, homothétie et translation natives (+0)           |
| 2026-10-15 | 238 / 438 (54 %)   | 314,9 Ko | item 28 : arc et secteur de centre donné, demi-cercle natifs (+0)    |
| 2026-10-15 | 238 / 438 (54 %)   | 316,4 Ko | item 29 : tangentes natives, aussi aux coniques (+0)                 |
| 2026-10-15 | 238 / 438 (54 %)   | 319,3 Ko | item 30 : inversion, centres, polygone régulier natifs (+0)          |
| 2026-10-15 | 238 / 438 (54 %)   | 326,8 Ko | item 31 : plans, sections et sommets des solides natifs (+0)         |
| 2026-10-15 | 238 / 438 (54 %)   | 330,6 Ko | item 32 : cylindre, cône et sphère de rayon donné natifs (+0)        |
| 2026-10-15 | 242 / 438 (55 %)   | 338,8 Ko | item 33 : section d'un cône, patrons des prismes et pyramides (+4)   |
| 2026-10-15 | 265 / 470 (56 %)   | 342,2 Ko | item 35 : macros, `Sequence` de cercles par un point (+2)            |
| 2026-10-16 | —                  | 360,1 Ko | item 36 : cercle d'axe donné, de direction un plan (+1)              |
| 2026-10-16 | —                  | 362,1 Ko | item 37 : translation des polygones, polygones fixés (+0)            |
| 2026-10-17 | 245 / 438 (56 %)   | 365,9 Ko | item 38 : `Sequence` natifs, listes lues par leur nom (+0)           |
| 2026-10-21 | 245 / 438 (56 %)   | 370,5 Ko | item 39 : suites de cercles orientés, détection 3D (+0)              |
| 2026-10-28 | —                  | 372,0 Ko | item 40 : points sur une sphère, un cylindre, un cône (+0)           |
| 2026-10-29 | 251 / 456 (55 %)   | 376,9 Ko | item 41 : arcs et secteurs d'un cercle ou d'une ellipse (+6)         |
| 2026-10-30 | 251 / 456 (55 %)   | 382,7 Ko | item 42 : inversion des objets (+0)                                  |
| 2026-11-13 | 249 / 456 (55 %)   | 324,7 Ko | item 46 : polaires, vitesses variables, nombres figés (+2)           |
| 2026-11-13 | 249 / 456 (55 %)   | 325,0 Ko | item 47 : solides et images natifs, construction lisible (+0)        |
| 2026-11-14 | 240 / 456 (53 %)   | 325,9 Ko | item 52 : scripts des boutons, autres scripts signalés (−16)         |
| 2026-11-14 | 240 / 456 (53 %)   | 326,5 Ko | item 53 : clics, légendes, points creux, axes d'échelles différentes |
| 2026-11-14 | 240 / 456 (53 %)   | 326,7 Ko | item 54 : demi-cercle d'un plan, arcs de centre 3D (+0)              |
| 2026-11-14 | 250 / 456 (55 %)   | 326,7 Ko | item 55 : pas d'un curseur d'angle en degrés (+10)                   |
| 2026-11-14 | 251 / 456 (55 %)   | 326,7 Ko | item 56 : centre de gravité d'un polygone (+1)                       |
| 2026-11-14 | 258 / 456 (57 %)   | 326,8 Ko | item 57 : nombres complexes, scripts de mise à jour (+7)             |
| 2026-11-14 | 258 / 456 (57 %)   | 327,4 Ko | item 58 : polygone régulier d'un curseur, listes dessinées (+0)      |
| 2026-11-14 | 260 / 456 (57 %)   | 327,9 Ko | item 59 : traces, légendes de curseurs, fonctions dans un texte (+2) |
| 2026-11-15 | 265 / 456 (58 %)   | 332,9 Ko | item 63 : repère 3D de GeoGebra, scripts de vue (+0)                 |
| 2026-11-15 | 269 / 456 (59 %)   | 333,2 Ko | item 64 : scripts, `If`, `Execute`, styles, `StartAnimation` (+4)    |
| 2026-11-15 | 271 / 456 (59 %)   | 333,6 Ko | item 65 : `ShowGrid`, `CenterView` dans les scripts (+2)             |
| 2026-11-15 | 275 / 456 (60 %)   | 333,8 Ko | item 66 : angles orientés, angle de deux droites, bissectrice (+4)   |
| 2026-11-15 | 285 / 456 (63 %)   | 335,7 Ko | item 67 : foyers, sommets, directrices, excentricité, `LaTeX` (+10)  |
| 2026-11-15 | 285 / 456 (63 %)   | 336,0 Ko | item 68 : graduations de GeoGebra, curseurs d'angle en degrés (+0)   |
| 2026-11-15 | 290 / 456 (64 %)   | 336,0 Ko | item 69 : `If` entre deux objets, `If` booléen (+5)                  |
| 2026-11-15 | 294 / 456 (64 %)   | 336,0 Ko | item 70 : listes déroulantes, `Midpoint` dans une formule (+4)       |
| 2026-11-15 | 301 / 456 (66 %)   | 336,0 Ko | item 71 : rayon, angles d'un polygone, demi-plans, produit scalaire (+7) |
| 2026-11-15 | 304 / 456 (67 %)   | 336,9 Ko | item 72 : champ de saisie d'une fonction (+3)                        |
| 2026-11-15 | 307 / 456 (67 %)   | 336,9 Ko | item 73 : `Sequence` d'images d'images, de textes, de toute commande (+3) |
| 2026-11-15 | 309 / 456 (68 %)   | 337,1 Ko | item 74 : listes dans les `Sequence`, `Sum` en boucle, `$` du tableur, noms des angles (+2) |
| 2026-11-15 | 312 / 456 (68 %)   | 338,0 Ko | item 75 : textes de JLaTeXMath réparés pour KaTeX, `RotateText` (+3, +10 réelles) |
| 2026-11-15 | 317 / 456 (70 %)   | 338,3 Ko | item 76 : `Distance` de droites, arcs comme nombres, textes sur plusieurs lignes, scripts (+5) |
| 2026-11-15 | 320 / 456 (70 %)   | 339,5 Ko | item 77 : ordre de lecture, demi-plans, point dans une sphère, cercle de l'espace, traces et fond par script (+3) |
| 2026-11-16 | 323 / 456 (71 %)   | 344,4 Ko | item 78 : graphique 2 (seconde vue), inéquations de x et y (+3) |
| 2026-11-16 | 324 / 456 (71 %)   | 345,2 Ko | item 79 : graphique à gauche ou à droite de la vue 3D en vue plane (+0) |
| 2026-11-17 | 325 / 456 (71 %)   | 350,1 Ko | item 83 : scripts de clic des formes, `Text` dans une formule, `NaN` (+1, fausse) |
| 2026-11-17 | 325 / 456 (71 %)   | 350,1 Ko | item 84 : textes lus dans une formule, `Sort`, `Reverse`, nouveau tirage par `UpdateConstruction` (+0) |
| 2026-11-17 | 325 / 457 (71 %)   | 357,5 Ko | item 86 : surfaces z = f(x, y), lieu d'un curseur, segments coupés par un cylindre (+2) |
| 2026-11-17 | 328 / 457 (72 %)   | 358,5 Ko | item 87 : tétraèdre, octaèdre, dodécaèdre, icosaèdre (+1)                     |
| 2026-11-17 | 329 / 459 (72 %)   | 358,5 Ko | item 89 : statistiques, `BoxPlot`, noms de commandes sans casse (+2)          |
| 2026-11-17 | 275 / 459 (60 %)   | 360,8 Ko | item 89 : `BoxPlot` natif, fonctions statistiques ; lignes `= …` = échecs (−54) |
| 2026-11-17 | 328 / 459 (71 %)   | 362,8 Ko | item 90 : lignes `= …` (points de direction et de conique, intégrales, patrons, listes) (+53) |
| 2026-11-17 | 331 / 459 (72 %)   | 363,6 Ko | item 91 : `IterationList` natif, section par des arêtes, homothétie sans centre ; plus de ligne `= …` (+3) |
| 2026-11-18 | 332 / 460 (72 %)   | 364,0 Ko | item 92 : foyers et sommets d'une section de cône ou de cylindre, `abs` d'un vecteur de l'espace (+1) |
| 2026-11-22 | 332 / 460 (72 %)   | moteur +0,7 Ko | item 93 (branche `cas`) : `Derivative`, primitive `Integral`, `IFactor`, `CSolve`, lignes `symbolic` par Giac (+0, un écart corrigé) |
| 2026-11-22 | 333 / 460 (72 %)   | moteur +0,05 Ko | item 94 (branche `cas`) : cellules de la vue CAS, lignes `symbolic` à variables libres dans une vue CAS (+1) |
| 2026-11-22 | 333 / 460 (72 %)   | moteur +1,1 Ko | item 95 (branche `cas`) : `Sum` symbolique, `Limit`, intégrale définie, `TaylorPolynomial` ; toutes les lignes `symbolic` dans la vue CAS (+0) |
| 2026-11-24 | 333 / 460 (72 %)   | moteur +3,8 Ko (tout le chantier `PARAMETRIQUES.md`) | item 98 : `CurveCartesian` en courbes paramétrées (+0, un écart et deux éléments gagnés) |
| 2026-11-29 | 333 / 460 (72 %)   | moteur +0      | `Intersect` d'une droite ou d'un cercle et d'un cercle par un même point (défini par lui ou posé sur l'objet) : ce point et l'autre gardés à part, comme GeoGebra, en `AutreIntersection` (+0) |
| 2026-12-09 | 333 / 460 (72 %)   | moteur +0      | item 99 : commandes imbriquées intégrées aux formules qui les lisent (+0, 255 objets de moins) |
| 2026-12-15 | 334 / 460 (73 %)   | moteur +3,6 Ko | item 100 : surfaces paramétrées `Surface(x, y, z, u, a, b, v, c, d)` (+1 : byznkvu2) |

## À faire, par rapport gain / coût

Chiffres de l'état initial : figures touchées / figures où c'est la seule
cause.

- [x] **1. Textes LaTeX placés dans le repère** (~116 / 29). Fait : un
      texte LaTeX ancré devient une `ExpressionOn` LaTeX qui suit son point
      (les `$` sont retirés, KaTeX les refusant en mode math). **+15 figures**
      (105 → 120), cause « text » 116 / 29 → 78 / 14 ; build +0,2 Ko. Le
      reste relève surtout de `LaTeX[…]`, `Name[…]`, `FractionText` (item 10)
      et des angles dans les textes.
- [x] **2. Images avec un seul coin** (44 / 18). Fait : coin inférieur
      gauche seul (taille en pixels, comme GeoGebra), coins A et D sans B
      (B calculé en gardant les proportions), images fixées à l'écran
      (`ScreenImage`, `Img` à position `[x, y]` dans le `.dgo`), et objets
      traduits après les points de leurs `startPoint` (GeoGebra enregistre
      parfois une image avant ses coins). **+18 figures** (120 → 138), cause
      « image » 44 / 18 → 12 / 1 ; build +1 Ko. Restent les images
      `centered` (coin n° 3 = centre, 5 figures ayant d'autres causes) et
      les coins non construits.
- [x] **3. Rotation en degrés `Rotate(A, 90*°, M)`** (17 / 7). Fait : `°`
      devient `*(π/180)` après un opérande (`90°`, `(90 / n)°`), `(π/180)`
      sinon (`90*°`, `α / °`). **+4 figures** (138 → 142), cause
      « Rotate » 17 / 7 → 11 / 3 : le reste est la rotation 3D autour d'un
      axe (item 13). Build inchangé.
- [x] **4. Conditions d'affichage booléennes** (~40). Fait : `¬`
      devient `!`, `true` et `false` sont lus, un booléen défini par une
      expression devient une case à cocher calculée, non cliquable (ou une
      case libre si l'expression est constante), et une formule numérique
      lit un segment comme sa longueur et un angle comme sa valeur (en
      radians). **+17 figures** (142 → 159) ; causes « condition »
      38 / 7 → 5 / 0, « boolean » 23 / 1 → 5 / 0, et « text » 73 / 14 →
      62 / 9 par les longueurs ; build +0,2 Ko. Restent des booléens sur des
      listes (`∈`, `⊆`, `IndexOf`), le parallélisme `∥` et l'égalité de
      points.
- [x] **5. `Corner(n)`** (19). Fait : `Corner(n)` et `Corner(1, n)`,
      en commande ou dans une formule, deviennent des formules de la
      fenêtre (`windowcx()`, `windoww()`…) ; 5 et 6 donnent la taille de la
      vue en pixels. Un point ou un nombre qui ne lit que la fenêtre est
      désormais recalculé avec elle, au lieu d'être figé à l'import.
      **+5 figures** (159 → 164), cause « Corner » 19 / 0 → 0 ; build
      +0,4 Ko. Restent `Corner(texte, n)` et `Corner(image, n)`, rares.
- [x] **6. `TriangleCenter(A, B, C, n)`** (8 / 7). Fait : centre du
      cercle inscrit, centre de gravité, centre du cercle circonscrit,
      orthocentre et centre du cercle d'Euler (n = 1 à 5), en points
      calculés par leurs coordonnées barycentriques. **+6 figures**
      (164 → 170), cause « TriangleCenter » 8 / 7 → 0 ; build +0,5 Ko.
      Reste n = 13 (point de Fermat), dans une figure.
- [x] **7. Appel d'une fonction de la figure** (~35) : `(x(A), f(x(A)))`,
      `f(a)` dans un texte ou une expression. Fait : une fonction de x
      (courbe `Cur`) s'appelle par son nom dans les formules des points,
      listes, textes, expressions et autres fonctions (`DGO.md`), et
      `If(x ≥ 1, …, 0)` définit une fonction. **+1 figure** (170 → 171),
      figures touchées par un appel non traduit 47 → 41 ; build +0,4 Ko. Le
      mécanisme marche, mais les fonctions appelées restantes sont presque
      toutes elles-mêmes non traduites : `Random` (item 12), `Derivative`,
      `Function(f, a, b)` (item 11), `LaTeX[f]` (item 10), et surtout les
      comparaisons chaînées (item 7 bis).
- [x] **7 bis. Comparaisons chaînées** (~10) : `xmin ≤ x ≤ xmax` dans
      une fonction, `1.5 < s < 2.5` dans un `If` ou une condition. Fait :
      toute formule traduite lit `a < x ≤ b` comme `a < x && x ≤ b`, le
      sens de `<` dans les formules DGP restant celui de DGPad. Ces
      comparaisons étaient déjà acceptées, mais lues à tort `(a < x) ≤ b` :
      le gain est d'exactitude (29 figures du corpus en contiennent),
      **+0 figure** sans perte (171). Au passage, un appel de fonction de
      la figure ne rend plus une formule « constante » (un point
      `(f(1), f(3))` était figé à l'import). Build +0,4 Ko.
- [x] **8. Fonctions mathématiques absentes de `FUNCTIONS`** : `exp`, `ln`,
      `log`, `round`, `ceil`, `sgn`, `min`, `max`, `cot`… Fait : une
      fonction se traduit par un nom DGP ou par une expression de ses
      arguments traduits (`exp`, `ln`, `log(x)` et `log(b, x)`, `round(x)`
      et `round(x, n)`, `ceil`, `sgn`, `cot`, `min`, `max`, `Min`, `Max`
      avec une liste `{…}` écrite, `Mod` jamais négatif, `z` d'un point 3D,
      la constante `ℯ`), et `Min`, `Max`, `Mod` sont aussi des commandes
      donnant un nombre. Seules les fonctions présentes dans le corpus sont
      gardées (hyperboliques, `cbrt`, `nroot`, `sec`, `lg`, `Div` n'y
      figurent pas). **+1 figure** (171 → 172), éléments non importés
      5373 → 5253 (−120, surtout par cascade : `Min` d'une liste, `z` en
      3D) ; build +0,8 Ko.
- [x] **9. Droites et coniques données par une équation** (~40) :
      `y = a x + b`, `x = 1`, `y = x² + 2x − 3`, `y² = 8x`, avec des
      paramètres. Fait : sans calcul formel, le polynôme L − R de
      l'équation est évalué en 3 points (droite) ou 6 points (conique) par
      des nombres cachés, qui en donnent les coefficients à chaque
      mouvement. Une droite passe par deux points calculés ; un cercle
      (d'après la matrice enregistrée) reste un cercle, de centre et rayon
      calculés ; une autre conique est une `Quadric` par cinq points
      calculés dans son repère propre (ellipse, hyperbole dont l'axe
      transverse est choisi en mouvement, parabole), sa nature étant lue
      dans la matrice de GeoGebra. Les droites et coniques constantes
      (sans expression) passent par le même chemin. **+9 figures**
      (172 → 181), éléments non importés 5253 → 5002 (−251) ; causes
      « conic » 15 / 12 → 1 / 0, « line » 26 / 6 → 1 / 0 ; build +2 Ko.
      Une copie `c' = c` d'une conique, auparavant figée, est désormais
      signalée. Restent les coniques 3D et les équations de degré > 2.
- [x] **10. Fonctions texte** (~30) : `Name`, `round`, `FractionText`,
      `Text`, `TableText`, `RotateText`, `Coordinates`. Fait : un texte
      écrit `Name[A]` comme l'étiquette, un angle seul en degrés suivi de
      « ° », un point seul comme `(1.23, 2)` (vérifié dans GeoGebra ; le
      `LaTeX` d'un point, qui écrivait `(x; y)`, suit), et lit points et
      polygones dans ses formules ; la commande `Text(objet, point)` et un
      point d'ancrage écrit en calcul (`A + (0, 1)`) sont traduits ;
      `FractionText` donne la première réduite de fraction continue à
      1e-8 près, comme GeoGebra (`\frac{ 19601 }{ 13860 }` pour √2), par un
      script caché. Surtout, une formule lit désormais les étiquettes à
      primes ou indices entre accolades (`a'`, `A'_{1}`), qui échouaient
      partout, et l'ordre de traduction en tient compte. **+13 figures**
      (181 → 194), éléments non importés 5002 → 4531 (−471) ; cause
      « text » 54 / 10 → 27 / 1 ; build +1 Ko. Restent `TableText`
      (8 figures, qui attendent toutes aussi `Random` ou `Shuffle`,
      item 12), `RotateText` (3), `LaTeX` d'une fonction ou d'une conique,
      l'ancrage `absolute` calculé, et les textes dont le point d'ancrage
      n'est pas importé (la plupart des 27 restants). `Coordinates`
      n'apparaît pas dans le corpus.
- [x] **11. Analyse** (~30 au total) : `Tangent` (courbe ou cercle), `Slope`,
      `Length`, `Function(f, a, b)`, `Derivative` (numérique), `Integral(f, a, b)`
      (aire hachurée), `LowerSum`/`UpperSum`. Fait : tangente à une
      fonction en x(A) (dérivée par différence centrée), à un cercle en un
      point qu'il porte, ou depuis un point extérieur (par le cercle de
      diamètre [A, centre]) ; `Slope` d'une droite, en commande ou dans une
      formule, dessiné comme le triangle de pente de GeoGebra depuis le
      point de départ de la droite ; `Length` d'une liste, d'un segment,
      d'un vecteur ou d'un point ; `Function(f, a, b)` (bornes de la courbe
      si constantes, sinon condition) ; `Derivative(f)` ; `Integral(f, a, b)`
      par la méthode de Simpson (1000 intervalles) ; `LowerSum`, `UpperSum`,
      chaque rectangle ayant pour hauteur le minimum ou le maximum de 17
      échantillons. Aires et rectangles sont une nouvelle nature de liste
      `polygon` (région remplie, `DGO.md`). Au passage, une liste écrite
      `{1, a, 3}` est lue. **+8 figures** (194 → 202) ; causes « Tangent »
      15 / 6 → 2 / 2 (coniques), « Slope » 5 / 2, « Function » 7 / 4,
      « Derivative » 5 / 0, « Integral » 3 / 2 → 0 ; build +3,7 Ko. Écartées faute de gain
      mesuré : la tangente à une conique autre qu'un cercle (Pascal au
      point, polaire depuis un point extérieur : 2 figures, bloquées par
      ailleurs, ~1 Ko), `Integral(f)` (calcul formel), `IntegralBetween`
      (1 figure, bloquée par `Sup`, `Inf`), `Derivative(f, x)` à plusieurs
      variables et `Length` d'un texte (4 figures, attendant aussi
      `TableText`).
- [x] **12. Hasard** (~15) : `Random`, `Shuffle`, `RandomElement`
      (générateurs d'exercices). Fait : un nombre ou un point aléatoire
      garde la valeur enregistrée par GeoGebra (`Random`, `RandomBetween`,
      `RandomUniform`, `RandomElement`, un point `(Random[…], …)`), de même
      qu'une liste aléatoire (`Shuffle`, `Sequence` de nombres aléatoires :
      attribut `randomResult`), ce qui garde aussi l'état élève valable ;
      `Random(a, b)` dans une fonction, dont GeoGebra n'enregistre pas la
      valeur, est tiré une fois à l'import, comme `RandomElement` d'un
      texte. Au passage, `Element` est aussi une commande (texte, point ou
      nombre), et un texte affiche une partie de type chaîne (mot d'une
      liste). **+1 figure** (202 → 203) ; causes « Random » 13 / 0 et
      « Shuffle » 12 / 0 → 0, « RandomElement » 2 / 0 → 2 / 0 (`Remove`) ;
      build +0,6 Ko. Ces générateurs d'exercices attendent surtout
      `TableText`, `Zip`, `SelectedIndex`, les listes appelées `l(n)` et
      des images.
- [x] **13. 3D** (~30) : `Pyramid` et `Prism` construits sur un polygone,
      `Cone`, plans définis par une équation (`plane3d`), `Rotate` autour d'un
      axe, `OrthogonalLine(…, space)`. Fait : `Pyramid(poly, S)` et
      `Pyramid(poly, h)` (sommet au-dessus du centre des sommets),
      `Prism(poly, h)`, le long de la normale du polygone orientée vers le
      haut comme dans GeoGebra ; `Cone(C, S, r)` comme le cylindre (disque
      de base à 60 côtés, faces latérales triangulaires) ; un plan donné par
      une équation ou par ses coefficients enregistrés, par le même calcul
      que les droites (item 9) ; `Rotate(P, a, droite)` et
      `Rotate(P, a, A, vecteur ou droite)` par la formule de Rodrigues ;
      `OrthogonalLine(P, d, space)` et `(P, d, xOyPlane)`, qui sont la
      perpendiculaire de DGP. **+8 figures** (203 → 211) ; causes
      « Pyramid » 9 / 5, « Prism » 4 / 4, « Cone » 8 / 2, « plane3d »
      12 / 2, « OrthogonalLine » 6 / 4 → 0, « Rotate » 10 / 3 → 10 / 2 ;
      build +1,1 Ko. Restent les rotations d'objets autres que des points
      (droites, polygones, polyèdres, coniques : la plupart des « Rotate »
      restants, en 2D comme en 3D) et les angles dans une formule
      (`Angle[A, O, B]`).
- [x] **14. Listes** : `Take`, `First`, `Zip`, `Flatten`, `IndexOf`,
      `Append`. Rares ; au cas par cas. Fait : `Take(l, m, n)`,
      `First(l, n)` et `Last(l, n)`, lus comme des listes de formules (en
      commande ou dans une formule), `Sequence(n)` et `Sequence(a, b)`, et
      l'appel `l(n)` du n-ième élément d'une liste. **+0 figure** (211) ;
      causes « Take » 2, « First » 3 → 0 ; build +0,5 Ko. Les figures qui
      les emploient sont de gros exercices interactifs, bloqués aussi par
      `TableText`, `SelectedIndex`, `ClosestPoint`, `Insert`, les listes
      d'objets (`{Segment[A, B], …}`) ou les rotations de polygones.
      `Zip`, `Flatten` d'une suite de suites, `Append` et `IndexOf` ont été
      écrits puis retirés : +1,1 Ko pour aucune figure gagnée.

- [x] **15. Transformations d'objets autres que des points** (29 / 16) :
      `Rotate`, `Translate`, `Mirror`, `Dilate` n'acceptaient qu'un point
      (et une itération de segments). Fait : chaque objet défini par des
      points garde ces points et sa commande DGP (segment, droite, vecteur,
      cercle par points, arc et secteur, conique par cinq points, polygone),
      et son image est la même commande sur les images de ces points ; un
      polyèdre (`Cube`, `Pyramid`, `Prism`) garde ses faces, et son image
      dessine les leurs et leurs côtés, dans le style du polyèdre, sa
      condition d'affichage s'appliquant à chacun. La réflexion par un
      cercle (inversion) reste limitée aux points. Au passage, `Translate`
      accepte tout vecteur calculé (`Vector[(2 * v) + w]`, `(a, b)`, qui
      lisent les vecteurs de la figure). GeoGebra ne nomme, dans tout le
      corpus, que l'image elle-même, jamais ses sommets ni ses côtés.
      **+12 figures** (211 → 223), éléments non importés 3634 → 2970
      (−664, surtout les 101 cubes translatés d'une figure) ; causes
      « Translate » 17 / 5 → 8 / 0, « Rotate » 9 / 2 → 2 / 0, « Dilate »
      2 / 0 → 0, « Mirror » 11 / 8 → 9 / 6 ; build +1 Ko. Les 6 « Mirror »
      restants sont le côté d'un cône réfléchi par le plan `z = 0`, dans des
      figures qui définissent aussi des surfaces par une équation
      (`functionNVar`, `IntersectPath` avec elles) : `roots.py` ne les
      compte pas, une expression `Cone: z = …` lisant son propre nom. Restent
      aussi les images de listes, de fonctions et de plans, la
      réflexion par un plan, et les cercles de rayon donné (`Circle1`).
      Constaté sans rapport avec l'item : l'intersection d'un cercle du plan
      et d'un cercle 3D est indéfinie (figure des 101 cubes, dont une
      partie reste donc à l'origine).
- [x] **15 bis. Images d'images** : `Dilate(image1, -e, O)`,
      `Rotate(image, α, O)`… Fait : une image définie par au moins deux
      coins est l'image des images de ses coins A, B et D (D, s'il manque,
      n'est construit que pour une transformation, pour qu'une symétrie
      axiale retourne l'image). Éléments non importés 2907 → 2893 (−14 :
      `acq2y7nx` et 13 rotations d'images de `ymm8gspz`) ; figures sans
      perte inchangées (causes restantes ailleurs) ; build +0,3 Ko.
- [x] **15 ter. Points sur une perpendiculaire ou une parallèle**
      (exactitude) : GeoGebra place `Point(d)` depuis le point de départ de
      d le long de son vecteur directeur non normé (celui de la droite de
      référence, tourné d'un quart de tour pour une perpendiculaire), là où
      DGP prend un vecteur unitaire : quand la droite de référence
      s'allongeait, le point ne suivait pas. Fait : un tel point est posé
      sur une droite cachée par son départ et ce vecteur, confondue avec d.
      Positions à l'ouverture inchangées sur tout le corpus (≈ 60 figures
      concernées) ; build +0,5 Ko.
- [x] **16. Listes d'objets** (16 / 2) : `Sequence(Polygon[…], …)`
      (14 figures), `Sequence(Segment[…], …)` en 3D (15 figures, le
      `Sequence` dessiné étant limité au 2D), `Sequence` de vecteurs,
      droites, perpendiculaires, arcs et cercles, `Zip` de vecteurs ou de
      textes, listes écrites `{Segment[A, B], …}`. Fait : un `Sequence` de
      points, de segments ou de polygones est lu par `listFormula` (plus de
      limite au 2D : dans une figure 3D, une liste lit les trois coordonnées
      de ses points, comme les autres formules), et une suite de points
      s'appelle ensuite par `Element[l, i]` ; une nouvelle nature de liste
      `polygons`, additive dans le `.dgo`, dessine un polygone par suite de
      points définis, chaque polygone étant suivi d'un point indéfini ;
      `Polygon(liste)` est la nature `polygon` ; `Rotate` et `Translate` d'un
      point ou d'un vecteur se lisent dans une formule ; l'image d'une liste
      écrite (`Translate({t2, t3}, A - G)`) est l'image de chacun de ses
      éléments (item 15), dans le style de la liste. **+7 figures**
      (223 → 230), éléments non importés 2970 → 2907 ; causes « Sequence »
      20 / 7 → 11 / 5, « Polygon » 18 / 1 → 10 / 0 ; build +1 Ko. Restent,
      chacun dans une ou deux figures : les `Sequence` imbriqués (deux
      indices), de cubes, d'arcs par trois points, de textes et de matrices,
      et `Sum` d'une liste qui dépend de l'indice (`A + Sum[First[l, i]]`),
      qu'une expression cachée ne peut calculer pour chaque élément. `Zip`
      (4 figures) est toujours bloqué par ailleurs.

- [x] **17. Pointillés** : le `type` de `lineStyle` (10, 15, 20, 30 :
      tirets courts, longs, pointillé, tiret-point) était ignoré, tout trait
      étant plein. Fait : il devient le style `ld`, motif en pixels calculé
      comme `EuclidianStatic.getStroke` pour une demi-épaisseur w (`4+w, 4`,
      `8+w, 8`, `w, 3`, `8+w, 4, w, 4`), et pointille droites, segments,
      cercles, arcs, coniques, contours de polygones, courbes et lieux.
      Aucun gain sur le compte des figures sans perte (c'est un style) ;
      build +0,15 Ko.
- [x] **18. Opacité du trait** : l'`opacity` de `lineStyle` (0 à 255, 178
      par défaut, écrite seulement en dessous de 255) était ignorée, les
      traits étant opaques. Fait : elle devient le style `lo`, appliquée
      comme `Drawable.getObjectColor` à la couleur des traits seulement
      (`stroke-opacity` du groupe de l'objet, pointes des droites et point
      d'angle droit compris), jamais au remplissage. Aucun gain sur le
      compte des figures sans perte ; build +0,3 Ko.
- [x] **19. `UnitVector` dans une formule** : `A - UnitVector[s]`, qui
      place l'étiquette d'une droite
      (`tests/ggb/Benjamin/6eme_Droites_secantes.ggb`), faisait ignorer le
      point et les textes posés sur lui. Fait : le vecteur unitaire d'un
      segment (de son début à sa fin), d'une droite (sa direction) ou de
      tout vecteur calculé, en 2D comme en 3D. **+0 figure** du corpus
      (232) : ses 7 figures à `UnitVector` sont bloquées par ailleurs
      (`Zip`, `Circle` autour d'un axe, `Point` sur un vecteur,
      `AngularBisector` de deux droites) ; build +0,2 Ko. `roots.py` ne
      nommant que la commande la plus extérieure d'un élément non importé,
      `UnitVector` n'apparaissait dans aucune cause : il liste depuis les
      commandes inconnues à l'intérieur de ces éléments.
- [x] **20. Commandes cachées dans les éléments non importés** : la liste
      de `roots.py` (item 19). Toutes ont été écrites (`Name`, `Defined`,
      `Radius`, `Vertex`, `UnitOrthogonalVector`, `Product`, `IndexOf`,
      `IsInRegion`, `PathParameter`, `asind`, `Append`, `Zip`, `Shuffle`,
      `Remove`, `KeepIf`, `Flatten`, `PlaneBisector`, `Point(chemin, t)`,
      `CurveCartesian`, `RotateText`, commandes géométriques imbriquées
      dans une formule…), pour +7,4 Ko, puis retirées faute de figure
      gagnée, sauf : `Mode` (valeurs les plus fréquentes, croissantes,
      calculées par le script d'une expression cachée), `Roots(f, a, b)`
      (changements de signe sur 200 échantillons, puis dichotomie) et
      `Point(A, vecteur)`. Au passage, une droite donnée par son équation
      suit la direction (b, −a) de GeoGebra. **+6 figures** (232 → 238),
      éléments non importés 2889 → 2844 ; build +1,3 Ko. Les 3 figures à
      `Mode` s'ouvrent dans l'état enregistré : leurs listes déroulantes ne
      sont pas dessinées et `SelectedIndex` garde sa valeur enregistrée.
      `CSolve` et `IFactor` relèvent du calcul formel (traduits à l'item
      93).
- [x] **21. Calques** : le `layer` d'un élément (0 à 9, dans 79 figures
      du corpus sur 470) était ignoré. Fait : il devient le style `l`, le
      calque de DGPad (`construction_object.level`) : un objet est peint
      au-dessus de ceux des calques plus bas, points compris. Aucun gain sur
      le compte des figures sans perte (c'est un style) ; build +0,8 Ko,
      calques DGPad compris. Depuis le 2026-11-13, pas dans une figure 3D :
      la vue 3D de GeoGebra ignore les calques et n'ordonne que par la
      profondeur (une base blanche au calque 1 recouvrait des pyramides).
- [x] **22. Grille** : DocGeo dessinait toujours la grille de DGPad, aux
      graduations de ses axes. Fait, mesuré sur GeoGebra : la distance fixe
      `<grid distX distY>` (sinon celle des nombres), la sous-grille du type
      3 (cinq intervalles, lignes pâles) ou son absence (type 0), la couleur
      `gridColor`, `gridIsBold` et les pointillés `lineStyle grid` (116
      figures du corpus sur 470 ont une grille, 39 pointillée). Les axes sont
      gradués sur une grille à distance fixe. Les grilles isométrique,
      polaire et en points restent cartésiennes. Build +1,5 Ko.
- [x] **23. Axes** : DocGeo dessinait les axes de GeoGebra avec le gros
      triangle de DGPad, sans leur nom ni leur unité, et avec tous leurs
      nombres. Mesuré sur les 152 figures planes du corpus qui montrent axes
      ou grille : flèches ouvertes (`lineStyle axes` 1 et 3, 114 figures),
      pleines (9 et 11, 11 figures), aucune (0, 1 figure) ; noms d'axes
      (`label`, 25 axes, un `$x$` LaTeX lu comme `x`) ; nombres masqués
      (`showNumbers`, 21 axes, graduations gardées) ; unité π (`unitLabel`,
      7 axes). Fait d'après `DrawAxis.java` : flèches d'un tiers de la taille
      des nombres (un pixel de plus par axes gras), nom en bout d'axe, nombres
      multiples de π/2 écrits `π/2`, `π`, `3π/2`… comme le `formatPiE` actuel
      de GeoGebra (la version compilée de `doctools_MAIN` n'écrit encore que
      `π`). Les nombres d'une distance fixe non décimale (`π/2` sans unité)
      ont au plus les décimales de GeoGebra (`1.57`, plus `1.5707963268`).
      Grilles isométrique et polaire, point de croisement des axes : aucune
      figure du corpus. Rapport x:y différent de 1 (14 figures) : écarté,
      chantier du moteur. Build +1,9 Ko (+0,8 Ko en gzip).
- [x] **24. Noms des objets autres que les points** : seul le nom des
      points était écrit. Mesuré sur le corpus : 151 figures sur 459
      montrent le nom d'un segment (271), d'une droite (102), d'une
      fonction (39), d'une conique (35), d'un vecteur (31), d'un polygone
      (17), d'un arc (7) ou d'une demi-droite (4). Fait d'après
      `DrawSegment`, `DrawLine`, `DrawRay`, `DrawVector`, `DrawConic`,
      `DrawConicPart`, `DrawParametricCurve` et `DrawPolygon` : segment à
      16 pixels du milieu, droite au bord de la fenêtre, cercle et ellipse en
      haut à gauche, arc à côté de son milieu, courbe à son premier point
      dans la fenêtre, polygone à la moyenne de ses sommets ; hyperbole et
      parabole à leur sommet. Le style DGP `lb` (propre à DocGeo) les
      distingue du `sn` de DGPad, qui n'écrit que le nom des points. Le
      décalage `labelOffset` est converti à l'import en place relative à
      l'objet (`no` de `DGO.md`), qui la garde quand l'objet change, là où
      GeoGebra garde un décalage fixe en pixels (ajouté ensuite avec le
      glisser des noms dans l'éditeur, +1,9 Ko). Écartés : la valeur (`labelMode` 1
      et 2, 132 étiquettes) et la légende (`caption`, 94), qui n'écrivent
      rien plutôt qu'un nom faux. Build +2 Ko (+0,6 Ko en gzip).
- [x] **25. Ellipse, hyperbole et parabole natives** : `Ellipse(F, G, P)`,
      `Ellipse(F, G, a)`, `Hyperbola(…)` et `Parabola(F, d)` étaient
      traduites en une `Quadric` par cinq points calculés, avec leurs
      objets cachés intermédiaires (nombres, points). Elles deviennent les
      objets `Ell`, `Ell1`, `Hyp`, `Hyp1` et `Prb` de `DGO.md` (commandes DGP
      propres à DocGeo `Ellipse`, `Ellipse1`, `Hyperbola`, `Hyperbola1`,
      `Parabola`), de parents les arguments de GeoGebra, calculés dans leur
      repère propre, ainsi que les commandes de même nom de l'éditeur.
      L'image d'une parabole par une similitude est la parabole des images
      de son foyer et de sa directrice, si celle-ci passe par deux points.
      Corpus inchangé (229 figures sur 438 sans perte, comme juste avant :
      les 15 plantages dans `nameAt` d'un segment sont antérieurs), points
      enregistrés retrouvés dans les figures qui les utilisent. Moteur
      +2,6 Ko (+0,9 Ko en gzip).
- [x] **26. Droite, cercle et conique d'équation natifs** : une droite
      (`y = a x + 1`) était une `Line` par deux points calculés, une
      conique (`x²/9 + y²/4 = 1`) une `Quadric` par cinq points calculés
      sur des nombres cachés, un cercle un `Circle1` de centre calculé.
      Ils deviennent les objets `EqL`, `EqC` et `EqQ` de `DGO.md`
      (commandes DGP propres à DocGeo `EquationLine`, `EquationCircle`,
      `EquationConic`), dont les parents sont les objets que lit
      l'équation, gardée telle que l'auteur l'a écrite : ses deux membres,
      formules en x et y, donnent les coefficients à chaque mouvement. Une
      conique d'équation change de nature (ellipse, hyperbole, parabole)
      avec eux, comme dans GeoGebra ; la réduction d'une conique par ses
      coefficients est passée de `Quad` à la classe de base. L'image d'une
      droite ou d'une conique d'équation par une transformation n'est plus
      construite (aucune figure du corpus ne l'emploie) : elle viendra avec
      les transformations natives. Corpus inchangé (238 figures sur 438
      sans perte). Moteur +0,7 Ko (inchangé en gzip).
- [x] **27. Rotation, homothétie et translation natives** : l'image d'un
      point par `Rotate`, `Dilate` et `Translate` était un point formule.
      Elle devient les objets `Rot`, `Dil` et `Tra` de `DGO.md` (commandes
      DGP propres à DocGeo `Rotation`, `AxisRotation`, `Dilation`,
      `Translation`, `Translation1`), de parents les arguments de
      GeoGebra : centre (l'origine sans lui), angle ou rapport (nombre ou
      formule), axe en 3D (une droite ou un vecteur, ou leur parallèle par
      un point), vecteur, point (son vecteur position) ou formule. Les
      images de segments, polygones, coniques… restent construites sur les
      images de leurs points (`shapes`). Corpus : 238 figures sur 438 sans
      perte, inchangé, mais deux figures perdent moins d'éléments (16 → 9
      et 9 → 7) : un axe de rotation n'a plus besoin d'un point connu de la
      traduction ; leurs images tombent sur les positions enregistrées par
      GeoGebra. Moteur +3,6 Ko (+0,7 Ko en gzip).
- [x] **28. Arc et secteur de centre donné, demi-cercle natifs** :
      `CircleArc(M, A, B)` et `CircleSector` étaient un `Arc3pts` par deux
      points calculés cachés, `Semicircle(A, B)` par un milieu calculé. Ils
      deviennent les objets `CArc`, `CSec` et `Semi` de `DGO.md` (commandes
      DGP propres à DocGeo `CenterArc`, `CenterSector`, `Semicircle`), de
      parents les arguments de GeoGebra, sur une classe de base des arcs
      (`primitive_arc_object`) que partage `Arc3pts`. Une symétrie axiale
      renverse le sens de parcours : l'image d'un arc de centre donné est
      parcourue dans le sens indirect (`[M, A, B, 1]`), celle d'un
      demi-cercle de [AB] est le demi-cercle de [B'A'], et les images de
      ces images le savent (`orientedShape`) ; une symétrie centrale, un
      demi-tour, est désormais une transformation directe. Corpus inchangé
      (238 figures sur 438 sans perte, aucun élément perdu), points
      enregistrés retrouvés comme avant. Moteur +1,6 Ko (+0,4 Ko en gzip).
- [x] **29. Tangentes natives** : `Tangent(P, cercle)` passait par un
      centre, un milieu, un cercle de diamètre et des intersections cachés,
      en un point du cercle par une perpendiculaire, et `Tangent(P, f)` par
      deux points calculés ; les tangentes à une autre conique étaient
      ignorées. Elles deviennent l'objet `Tan` de `DGO.md` (commande DGP
      propre à DocGeo `Tangent`), de parents P et le cercle, la conique ou
      la courbe : contacts sur la polaire de P, dérivée exacte d'une
      fonction. Le triangle de pente d'une tangente à une fonction
      (`Slope`) part de son point de contact, calculé pour lui seul.
      Corpus : 238 figures sur 438 sans perte, mais deux figures perdent
      bien moins d'éléments (17 → 1 et 6 → 1) ; les 18 tangentes du corpus
      importées coïncident avec les droites enregistrées par GeoGebra (13
      avant), dans l'ordre de ses deux solutions. Moteur +1,5 Ko (+0,6 Ko
      en gzip).
- [x] **30. Inversion, centres de triangle, polygone régulier natifs** :
      `Mirror(P, cercle)` passait par un centre, une droite et une
      intersection cachés, `TriangleCenter(A, B, C, n)` (n de 1 à 5) était
      un point formule, et les sommets de `Polygon(A, B, n)` aussi. Ils
      deviennent les objets `Inv`, `TC`, `RegP` et `Vtx` de `DGO.md`
      (commandes DGP propres à DocGeo `Inversion`, `TriangleCenter`,
      `RegularPolygon`, `Vertex`) : le polygone régulier calcule ses
      sommets, et ceux que GeoGebra nomme en sont les sommets ; son image
      par une symétrie axiale est celui de [B'A']. Le polygone régulier
      dans un plan de l'espace attend l'objet plan (item 6 de
      `NATIVE_OBJECTS.md`). Corpus inchangé (238 figures sur 438 sans
      perte, aucun élément perdu), points enregistrés retrouvés comme
      avant. Moteur +2,9 Ko (+0,7 Ko en gzip).
- [x] **31. Plans, sections et sommets des solides natifs** : un plan
      était un carré de quatre points calculés, dont les formules
      (centre, normale, demi-côté) étaient recopiées dans celles des
      intersections. Il devient un objet (`Pl`, `PlP`, `PlL`, `PlO`, `PlE`
      de `DGO.md`), dessiné comme avant, ses coins lui étant propres, le
      plan xOy de GeoGebra un `PlE` caché ; et ce qui le lit aussi :
      intersection droite-plan (`PlI`) et plan-plan (`PlPl`), sections d'une
      sphère (`SphC`, aussi entre deux sphères), d'un cylindre (`CyS`) et
      d'un polyèdre (`PlS`), perpendiculaire à un plan (`Nrm`), polygone
      régulier et cube posés sur un plan. Les sommets calculés des solides
      deviennent des points natifs : cube (`CubV`), sommets du haut d'un
      prisme (translations), apex et sommet à la hauteur h (`Abv`), bords
      du cylindre et du cône (`Rim`, remplacés à l'item 32), sommets d'un
      patron (`NetV`). Un
      polygone projette ses sommets propres avec les points de la figure
      (`ownVertices`), avant les segments dont il cache une partie.
      Corpus inchangé (238 figures sur 438
      sans perte, aucun élément perdu), points enregistrés retrouvés comme
      avant. Moteur +7,5 Ko (+1,5 Ko en gzip).
- [x] **32. Cylindre, cône et sphère de rayon donné natifs** : le
      cylindre et le cône étaient approchés par 60 facettes (polygones) sur
      des points de leurs bords, leurs disques par des polygones réguliers.
      Ils deviennent les objets `Cyl` et `Cone` de `DGO.md`, sous
      l'étiquette et le style de leur face latérale (celle du solide
      désignant le même objet), dessinés par leur silhouette ombrée le long
      de leurs génératrices tournées vers la caméra, deux fois transparente
      comme GeoGebra dessine aussi leur côté caché ; ils cachent les
      segments par la profondeur où le rayon de vue les rencontre (paroi et
      disques), comme leurs facettes. Leurs disques sont des `Disk`, au
      bord en pointillé là où le solide le cache. L'intersection avec une
      droite (`CyI`) et la section par un plan (`CyS`) lisent le solide
      lui-même, ce qui étend la première au cône, et `Sphere(A, r)` n'a
      plus de point caché A + (r, 0, 0) (`Sph1`). Un solide qui bouge fait
      recalculer les parties cachées de tous les segments, comme un
      polygone. Corpus inchangé (238 figures sur 438 sans perte, aucun
      élément perdu), points enregistrés retrouvés comme avant. Moteur
      +3,8 Ko (+1,0 Ko en gzip).
- [x] **33. Section d'un cône par un plan, patrons des prismes et des
      pyramides** : `IntersectPath(plan, cône)` est un `CyS`, dont la
      section suit désormais chaque génératrice, du bord du disque au bord
      de l'autre ou au sommet : une conique limitée au cône, comme dans
      GeoGebra. `Net` ne savait déplier que les cubes : les prismes et
      les pyramides, que GeoGebra déplie par des algorithmes propres
      (`AlgoPolyhedronNetPrism`, `AlgoPolyhedronNetPyramid`), ont leurs
      sommets numérotés comme eux (ceux de la base, puis ceux de chaque
      face latérale, puis le reste du haut, pendu à la première face
      latérale). Figures de test `3d_cone_section` et `3d_patrons`,
      générées par GeoGebra. Corpus : 242 figures sur 438 sans perte (+4 :
      trois patrons, une section de cône), aucun élément perdu, sommets des
      patrons retrouvés aux positions enregistrées. Avec les commandes de
      l'éditeur (plans, sections, patron natif `Net`, `NATIVE_OBJECTS.md`),
      moteur +3,3 Ko (+1,1 Ko en gzip).
- [x] **34. `Sequence` imbriqués et `Sequence` de cercles** :
      `tests/ggb/Yves_06/CerclesDeCercles.ggb` (GeoGebra 3.2) dessine des
      cercles `Circle[Element[Element[LesCtr, j], i], Element[Rayon, j]]`
      par deux `Sequence` imbriqués, `LesCtr` étant lui-même un `Sequence`
      de `Sequence` de points tournés : rien n'était dessiné. Fait : une
      liste de listes (`sub` de `ListFormula`) se lit par `Element` et
      `Length`, et se dessine aplatie quand la taille de ses listes ne
      dépend pas de leur indice ; un `Sequence` de `Circle(centre, rayon)`
      est une nouvelle nature de liste `circle` (centre, rayon), additive
      dans le `.dgo`, chaque cercle étant tracé par quatre arcs de Bézier,
      images affines de ceux d'un cercle (juste aussi en 3D, dans le plan
      xOy). Corpus inchangé (242 figures sur 438 sans perte) : ses
      `Sequence` imbriqués sont triangulaires (`i, j, n` ; `j, 2, n - i`)
      ou d'images de polygones. Restent ceux-ci et `Flatten` d'un
      `Sequence` imbriqué (5 figures). Moteur +1,3 Ko (+0,5 Ko en gzip).

- [x] **35. Outils personnalisés (macros) et `Sequence` de cercles par un
      point** : `tests/ggb/Yves_06/TgtesComm_2Paraboles_parwxM.ggb` construit
      sa seconde parabole par l'outil `Para3ptsetcoef` de son
      `geogebra_macro.xml` : ni elle ni les tangentes communes n'étaient
      justes. `TICE_M2_Maths_limacon_de_Pascal.ggb` trace ses cercles par
      `Sequence(Circle[Element[LesPts, i], P], …)`, cercle de centre passant
      par un point : rien n'était dessiné. Fait : chaque commande d'un outil
      est remplacée, avant la traduction, par la construction de l'outil,
      ses entrées et sorties renommées en celles de la commande, ses autres
      objets en étiquettes neuves (`c1_{1}`) cachées ; `Circle(M, A)` dans
      un `Sequence` se lit comme `Circle(M, Distance(M, A))`. Corpus :
      265 figures sur 470 sans perte (+2, deux figures à macros), éléments
      non importés 2809 → 2786 ; les macros dont une commande interne
      n'est pas prise en charge signalent désormais celle-ci. Moteur
      +1,5 Ko (+0,5 Ko en gzip).
- [x] **36. Cercle d'axe donné, cercle de direction un plan** :
      `Circle(d, P)`, le cercle d'axe d (droite, segment, demi-droite,
      vecteur) passant par P, n'était pas importé, ni `Circle(A, r, p)`
      dont la direction est un plan (seule une droite l'était). Fait :
      entrée `.dgo` `CAx` (commande DGP propre à DocGeo `AxisCircle`), de
      centre le projeté de P sur d ; l'axe de `C1` peut être un plan, sa
      normale, et l'import passe par une normale cachée au plan par le
      centre. Vérifié face à GeoGebra (`tests/ggb/3D/3d_cercles_axe.ggb`,
      centres et rayons relevés dans GeoGebra). Corpus : +1 figure sans
      perte (`roots.py` : 244 → 245 sur 438), éléments non importés
      2786 → 2770 (patrons de cubes qui font tourner leurs faces). Moteur
      +0,85 Ko (+0,27 Ko en gzip). Puis, comme dans GeoGebra, le trait
      des cercles et des arcs de l'espace est en pointillés là où le sol,
      un plan, un polygone transparent ou un solide le cache, et absent
      derrière une face opaque, comme celui des droites : il est
      échantillonné en cordes, découpées chacune par
      `hiddenIntervalsBetween` (`polylineSplit`), les disques des
      cylindres et des cônes gardant leur propre calcul. Moteur +1,1 Ko
      (+0,5 Ko en gzip).
- [x] **37. Translation des polygones, polygones fixés** : dans GeoGebra,
      un polygone dont tous les sommets sont des points libres se glisse
      par translation. Fait : comme un point seul, son premier sommet suit
      la grille aimantée ; les sommets d'un polygone régulier qu'il calcule
      suivent les deux points donnés. Un polygone fixé (`fixed`) ou non
      sélectionnable (`selectionAllowed`) ne bouge pas : style `.dgo` `fx`
      (DGP `fx:true`). Corpus : 799 polygones, 40 fixés (29 à sommets
      libres), 73 non sélectionnables (19 à sommets libres). Moteur +0,8 Ko
      (+0,23 Ko en gzip).
- [x] **38. `Sequence` natifs, listes lues par leur nom** : un `Sequence`
      était compilé en liste de formules en k (`Lst`), ses `Sequence`
      imbriqués mis à plat (`floor`, `%`) et les listes qu'il lit
      recopiées dans ses formules : `liste1` de
      `tests/ggb/Yves_06/CerclesDeCercles.ggb` avait deux formules de
      2 000 caractères, que l'éditeur ne pouvait pas écrire. Fait : entrée
      `.dgo` `Seq` (commande DGP propre à DocGeo `Sequence`), ses boucles
      imbriquées gardant leurs variables, dont les bornes lisent celles
      des boucles qui les entourent (les `Sequence` triangulaires
      `i, j, n` ; `j, 2, n - i` sont désormais importés) ; une liste de
      points se lit par son nom (`LesCtr[j-1][i-1]`), une liste écrite
      `{…}` non dessinée devient une expression cachée
      (`Ctr = [B1, …, B22]`), et `Rotate` dans une formule la fonction
      `rotate(P, O, a)` (avec `dilate(P, O, k)`). L'éditeur écrit et
      relit ces lignes (`EDITOR.md`). Corpus : figures sans perte
      inchangées (245 sur 438), éléments non importés 2770 → 2765, figures
      où `Sequence` en perd 12 → 11. Moteur +3,0 Ko (+1,0 Ko en gzip).

- [x] **39. Suites de cercles 3D orientés** :
      `tests/ggb/3D/Cercles3D.ggb` ne contient qu'une liste,
      `Sequence(Circle[(0, 0, k), 2, Vector[(0, 0, 1)]], k, 0, 5)` :
      le troisième argument du cercle n'était pas traduit et, sans objet
      isolé de type 3D, la figure était lue en 2D. Fait : la troisième
      formule de `Seq` donne sa direction (déjà prise en charge par le
      moteur), les formules de vecteurs lisent les variables de boucle,
      et une vue 3D affichée (`gui`, vue 512) suffit à reconnaître une
      figure 3D. Le seul indicateur `uses3D` ne suffit pas : il reste vrai
      dans certaines figures planes (`mandel2.ggb`). Les six centres
      `(0, 0, k)` et rayons 2 sont vérifiés face à GeoGebra, ainsi que le
      rendu, la rotation et l'aller-retour `.dgo`. **+1 figure de test** ;
      corpus inchangé (245 sur 438 sans perte, 0 plantage, mêmes éléments
      non importés). Build (chunks `engine` et chargeur du lecteur) :
      370 356 → 370 453 octets, **+97 octets**.

- [x] **40. Points sur une sphère, un cylindre ou un cône** :
      `Point(s)` sur une sphère, ou sur un cylindre ou un cône (sur son
      côté, jamais sur ses disques) devient un point sur objet de
      paramètre triplet (voir `DGO.md`), recalé sur la position
      enregistrée par GeoGebra. Glissé, il suit la surface sous le
      pointeur, sur la face où il se trouve (cachée ou non), et se pose sur
      le contour quand le pointeur en sort, sans animation. Aucune figure du
      corpus n'en contient : **+0**. Moteur 370 312 → 372 001 octets
      (+1,7 Ko, +0,5 Ko en gzip), chargeur du lecteur +13 octets.
- [x] **41. Arcs et secteurs d'un cercle ou d'une ellipse** :
      `Arc(c, P, Q)` et `Sector(c, P, Q)` deviennent les objets `QArc` et
      `QSec` de `DGO.md` (commandes DGP propres à DocGeo `ArcOnCircle`,
      `SectorOnCircle`, `ArcOnConic`, `SectorOnConic`), de P à Q dans le
      sens direct, P et Q pris à leur angle sur un cercle (un point qui
      n'est pas sur le cercle, comme dans « What is a Radian? », garde le
      rayon du cercle), ramenés sur l'ellipse sinon. Le corpus n'en avait
      aucune : 18 figures en contenant, trouvées par l'API avec les
      recherches « arc ellipse », « kepler », « loi des aires », « arco de
      elipse », « radian », « inscribed angle arc », « Kreisbogen », « arco
      circunferencia »… et filtrées sur ces commandes, y ont été ajoutées
      (corpus de 456 figures). **+6** (251 sans perte au lieu de 245),
      toutes avec des arcs de cercle ; celles d'ellipses (dont « Deuxième
      loi de Kepler ») ont d'autres manques. Non traduits : la forme à
      paramètres `Arc(c, t1, t2)` (une figure, qui a 19 autres manques),
      les arcs d'hyperbole et de parabole. Moteur 376,0 → 376,9 Ko
      (+0,9 Ko).
- [x] **42. Inversion des objets** : `Mirror(X, cercle)` ne traduisait
      que l'inverse d'un point. Il prend désormais, comme l'éditeur
      (`TRANSFORMATIONS.md`), un polygone (image dont les côtés sont des
      arcs, là où GeoGebra fait une courbe paramétrée), une droite, un
      segment, un cercle, un arc, et en lieu une conique, une courbe de
      fonction ou un lieu : objet `Inv` de `DGO.md`, la commande DGP
      `Inversion` acceptant un objet. GeoGebra enregistre l'image d'une
      droite ou d'un cercle passant par le centre comme une conique
      dégénérée (`A0 = A1 = 0` dans sa `matrix`) : c'est le verdict
      « droit » de l'entrée. Ni demi-droite ni vecteur, que GeoGebra
      n'inverse pas vraiment. Signalé par l'auteur sur une figure
      exportée de GeoGebra (polygone inversé). Corpus inchangé (251 / 456,
      aucun élément gagné : ses `Mirror` par un cercle restants portent
      sur des points déjà perdus). Moteur 382,09 → 382,68 Ko (+0,59 Ko ;
      gzip 121,59 Ko).
- [x] **43. Enveloppe d'une droite** : `Envelope(d, M)` donne le lieu de la
      droite `d` quand `M` parcourt son support (`Loc` de `DGO.md`, la
      commande DGP `Envelope`), calculé par intersection de ses positions
      voisines. GeoGebra enregistre une équation (`implicitpoly`) et trace
      toute la courbe algébrique : ici, seule sa partie balayée. Le chemin
      autre qu'une droite reste ignoré et signalé. Corpus inchangé (aucune
      figure n'utilise `Envelope`) ; vérifié sur `tests/ggb/enveloppe.ggb`,
      dont les points suivent l'équation enregistrée. Moteur +0,7 Ko, import
      +0,2 Ko. Depuis l'item 96, la courbe entière par Giac.
- [x] **44. Tangente à une abscisse** : `Tangent(2, f)` et `Tangent(a + 1, f)`
      étaient ignorés et signalés : `Tangent` n'acceptait qu'un point. Traduit
      en `Tangent(P, f)`, P étant un point auxiliaire masqué de cette abscisse,
      sans objet nouveau, et le triangle de pente suit. Corpus inchangé (272 /
      488 : aucune figure n'emploie cette forme) ; vérifié dans
      `tests/browser/ggb_importer.test.ts`. Import +0,10 Ko (+0,04 Ko en gzip).
- [x] **45. Label des champs de saisie** : un `Textfield` perdait son label.
      Il le montre avant le champ, si « afficher le label » est actif : sa
      légende (`caption`), ou à défaut son nom, comme le rendu de référence de
      GeoGebra, où sa position est celle du label (25 labels visibles sur les
      53 champs du corpus). Une légende LaTeX qui n'enveloppe que du texte
      (`$\text{Réponse}$`, 3 de ces labels) est écrite comme ce texte, de même
      pour une case à cocher (`$\bold{StartAnimation}$`). Les indices restent
      écrits tels quels (`x_0=`) et une autre commande LaTeX reste brute. Corpus
      inchangé (272 / 488 : aucune figure ne change de statut) ; vérifié dans
      `tests/browser/ggb_importer.test.ts`. Import +0,19 Ko (+0,09 Ko en gzip).
- [x] **46. Coordonnées polaires, vitesses d'animation variables, nombres
      figés signalés** : sept manques relevés sur trois figures envoyées par
      l'auteur (« Oval Gearing », un pavage, trois pyramides qui se
      déplient en cube), chacun traité pour toutes les figures. Fait :
      les coordonnées polaires `(r; θ)` et sphériques `(r; θ; φ)` dans
      toute formule ; `OrthogonalVector` de tout vecteur calculé
      (`Vector[A, B] / 2`) ; une vitesse d'animation donnée par un nombre ou
      une expression de la figure (`speed="vanim"`), clé additive `av` de
      `DGO.md`, et l'animation d'un point sur une ellipse selon le paramètre
      de GeoGebra (elle était ignorée) ; l'indice d'un `Sequence`,
      `IterationList` ou `Iteration` qui porte le nom d'un objet de la
      figure (`k`, `n`, segments fréquents) : leurs arguments étaient
      construits avant la commande, `Polygon(Translate(J, k u))` lisant
      alors la longueur du segment `k` ; un polygone là où GeoGebra prend une
      direction (`Cube(A, B, poly)`, `OrthogonalLine`, `Circle(O, r, poly)`,
      `Polygon(A, B, n, poly)`, `Plane(P, poly)`) ; `PathParameter` d'un
      point sur un segment. Enfin, un nombre dont le calcul n'est pas traduit
      gardait en silence sa valeur enregistrée (la figure semblait importée
      sans perte, mais ne réagissait plus) : il la garde, mais il est
      désormais signalé (38 figures, 118 nombres, surtout `SelectedIndex`).
      **+2 figures** gagnées, 13 figures en perdant moins (79 éléments
      retrouvés), mais 4 figures comptées à tort sans perte sont désormais
      signalées : 251 → 249 / 456. Moteur 324,19 → 324,67 Ko (+0,48 Ko ;
      +0,14 Ko en gzip), import 52,94 → 53,96 Ko (+1,02 Ko).
- [x] **47. Solides et images natifs, une construction lisible** : dans
      l'éditeur, une figure importée doit se lire comme sa construction
      GeoGebra, sans objets fantômes. Le cube, le prisme et la pyramide
      étaient construits sommet par sommet (`CubV`, `Abv`, translations), et
      l'image d'un objet par `Translate`, `Rotate`, `Dilate` ou `Mirror`
      était faite des images de ses points (`aux N`), de ses côtés et de ses
      faces. Fait : le solide est un polyèdre natif (`Cube`, `CubP`,
      `Prsm`, `Pyr`, et `PrsH`, `PyrH` de hauteur h, ajoutés à `DGO.md`),
      caché puisque GeoGebra dessine ses faces et ses arêtes comme des
      objets à part, ses sommets étant `Vertex(solide, k)` ; l'image d'une
      droite, d'un segment, d'un cercle, d'un polygone, d'une conique, d'une
      sphère ou d'un polyèdre est une image native (commandes DGP de
      transformation acceptant un objet), les points de l'image n'étant
      construits que si une commande les lit. L'éditeur écrit aussi
      `Prism(poly, h)`, `Pyramid(poly, h)`, `Translation(formule, objet)`
      et les rotations autour de l'origine ou d'un axe ; un objet auxiliaire
      prend un nom comme ceux de l'éditeur (`m = Line(B, C)`, et non
      `aux 4`). Au passage, la scène ordonne les solides par profondeur
      avec les polygones (`paintByDepth`, aussi pour les solides de
      l'éditeur), et les images sont construites dans le plan d'une figure
      plane dès l'import. Mesuré par `tools/editability` sur le corpus :
      objets 33 964 → 24 340, sans ligne 3389 → 127, figures entièrement
      modifiables 364 → 389 / 455 ; import inchangé (249 / 456, 37
      éléments de plus importés), import le plus long 13,8 s → 0,3 s.
      Moteur 324,67 → 324,97 Ko (+0,30 Ko), import +1,2 Ko.
- [x] **48. Angle de deux droites, valeur d'un angle** : `Angle(g, h)`
      n'acceptait que trois points (figure « Circumcenter », envoyée par
      l'auteur). Fait : l'angle de la direction de g à celle de h, à leur
      intersection, comme GeoGebra (`Angle(A, O, B)` de DGP sur deux points
      auxiliaires) ; la direction d'une médiatrice `LineBisector(A, B)` est
      AB tourné d'un quart de tour direct (vérifié par `Direction`), ce qui
      sert aussi aux parallèles et perpendiculaires à une médiatrice. Une
      demi-droite ou une droite de direction inconnue reste signalée. La
      valeur d'un angle affichée par GeoGebra (`labelMode` 1 ou 2) est
      désormais montrée, avec les décimales de la figure. **+1 figure**
      (250 / 456), 2 autres en perdant moins ; moteur inchangé, import
      +0,42 Ko.
- [x] **49. Points écrits dans les commandes, section d'un prisme, vue
      graphique à côté de la vue 3D** : `3d_section_prisme.ggb` n'importait
      rien, ses commandes lisant des points calculés sur place
      (`Polygon(B + (-2, -2), …)`, `Vector[A, A + (0, 0, h)]` dans un
      `Translate` dans un `Rotate`). Fait : une entrée qui n'est pas un objet devient un
      point auxiliaire dès qu'elle vaut un point, couple ou point hors de
      tout appel (`B + (-2, -2)`, mais pas `x(B) + 2`), comme déjà les
      couples et les commandes imbriquées. Dans une figure 3D, `(x, y)` et
      `(r; θ)` valent `(x, y, 0)`, comme dans GeoGebra : la somme d'un point
      et d'un couple y était indéfinie sans être signalée (4 figures du
      corpus y gagnent des objets). La section d'un polyèdre autre qu'une
      pyramide (prisme, cube…) par un plan est `PlaneSection(plan, solide)`,
      ses sommets rangés autour de son centre (la commande DGP accepte un
      polyèdre, que le `.dgo` lisait déjà). Une figure qui montre une vue
      graphique à côté de sa vue 3D (29 des 62 figures 3D du corpus, le
      plus souvent pour ses curseurs) : ses widgets restent placés depuis
      le coin supérieur gauche de la fenêtre, et la vue 3D est centrée dans
      le reste, décalée de la demi-largeur (ou demi-hauteur) de la vue
      graphique ; une figure 3D garde au redimensionnement son origine par
      rapport au centre de la fenêtre, comme à la lecture d'un `.dgo`, au
      lieu d'être recentrée. Reste : la géométrie de la seule vue graphique
      (la manette de `3d_section_prisme`, que la boîte de découpe de la vue
      3D de GeoGebra cache) est dessinée dans le plan z = 0. Le repère 2D
      `f2` des figures 3D de DGPad n'y convient pas : ses points sont dans
      le plan de l'écran, et un objet 3D construit à partir d'eux tournerait
      avec la vue. **+6 figures** (256 / 456), 16 autres en perdant moins,
      éléments non importés 3006 → 2811 ; moteur +0,08 Ko, import +0,75 Ko.
- [x] **50. Curseurs sans étiquette** : un curseur dont GeoGebra cache le
      nom (`label="false"`, 62 curseurs dans 37 figures du corpus) était
      dessiné avec « s = 0 », par-dessus les textes que la figure place à
      côté (`3d_section_prisme`). Fait : style `cN` (curseur sans nom ni
      valeur, ajouté à `DGO.md`), que l'éditeur règle par « Afficher le
      nom » dans les propriétés du curseur. Au passage, la piste d'un
      curseur horizontal est à sa position, comme dans GeoGebra, et non
      20 pixels plus bas (`CURSOR_OFFSET_Y`, où DocGeo met le nom
      au-dessus) : les textes que la figure place sous ses curseurs ne les
      chevauchent plus. Corpus inchangé (rendu seulement) ; moteur
      +0,09 Ko, import +0,13 Ko.
- [x] **51. Couleurs dynamiques, `TableText`, `Insert`, textes LaTeX sur
      plusieurs lignes** : `graphe_complet.ggb` (envoyée par l'auteur)
      perdait son tableau, ses couleurs qui changent avec n, les sauts de
      ligne de son texte, et figeait une liste. Fait : la couleur dynamique
      RGB d'un objet (`dynamicr`…) est une expression cachée lue à chaque
      dessin (style `rgb`, ajouté à `DGO.md`), chaque canal ramené dans
      [0, 1] par une onde triangulaire comme GeoGebra (1,2 → 0,8 ; −0,3 →
      0,3, vérifié), une couleur constante devenant une couleur fixe ; un
      curseur la prend sans perdre son bouton en cours de glissement. Une
      couleur HSV ou HSL reste fixe, une formule illisible est signalée
      (« color »). `Insert(objet, liste, n)` se lit comme une liste ;
      `TableText` est un tableau LaTeX calculé par un script caché, aux
      options `v`, `h`, `l`, `c`, `r`, `|` et `_` (avec leurs chiffres),
      au texte identique à celui de GeoGebra. Un texte LaTeX passe à la
      ligne à chaque saut de ligne hors environnement, ligne vide gardée.
      L'attribut `randomResult`, que GeoGebra écrit aussi pour des listes
      qui n'ont rien d'aléatoire, n'est plus lu que pour une commande
      aléatoire : une telle liste suit la figure, ou est signalée si elle
      n'est pas traduite (elle restait figée sans signalement). Au
      passage, une formule dont une chaîne ouvre ou ferme une parenthèse
      ou une accolade est signalée au lieu de faire échouer l'import.
      Corpus : 277 / 488 inchangé, 6 éléments de moins signalés ; moteur
      325,16 → 325,95 Ko (+0,79 Ko), import +2,2 Ko.

- [x] **52. Scripts des boutons** : `resolution_equation.ggb` (balance
      à cubes et à billes) restait figée : ses boutons étaient écartés sans
      signalement. Fait, après assouplissement de la règle d'`AGENTS.md` :
      le script GgbScript d'un bouton qui n'emploie que des affectations
      (`a = …`, `a := …`), des `SetValue[a, …]` et des
      `UpdateConstruction[]` devient le programme d'un bouton DGP
      (`BlocklyButton`), écrit comme Blockly l'écrit (`a.setExpression(…)`,
      un `If[c, x, a]` en `if (c) {…}`) pour s'ouvrir en mode Blocs
      (vérifié par un aller-retour). `UpdateConstruction[]` n'a rien à
      refaire, l'import gardant les nombres aléatoires. Le bouton garde sa
      place à l'écran, sa légende, sa couleur de fond et sa taille de
      police (bornée par sa hauteur fixe). Tout autre script (commande non
      reconnue, script de clic d'un autre objet, script de mise à jour,
      JavaScript) est désormais signalé (« script ») au lieu d'être ignoré
      sans bruit. Au passage, un point plus un nombre (`y(P + 0.7)`) ajoute
      ce nombre à chaque coordonnée, comme GeoGebra, et un point dont
      l'étiquette est une légende (`labelMode` 3) n'écrit plus son nom.
      Corpus : 29 figures ont au moins un bouton traduit, dont 9 sans aucun
      signalement ; 277 → 261 / 488 sans perte, les 16 figures perdues ne
      l'étant que par leurs scripts, jusque-là ignorés sans signalement
      (« script » devient la première cause : 91 figures, seule cause de
      21). Moteur inchangé, import +1,8 Ko (+0,7 Ko en gzip). Restent à
      traduire : `StartAnimation`, les scripts de mise à jour
      (`onUpdate`, l'« onchange » d'une expression) et ceux de clic d'un
      texte ou d'un point.

- [x] **53. Scripts de clic, légendes, points creux, axes d'échelles
      différentes** : `resolution_equation.ggb` ne s'ouvrait toujours pas
      comme dans GeoGebra. Fait : le script de clic d'un texte ou d'un point
      (affectations, `SetValue`…) devient son programme « quand on appuie »
      (`Evt` `"down"`, qu'un texte accepte désormais, ouvert en mode Blocs
      par l'éditeur, qui l'offre aussi pour un texte). Une légende sans
      valeur (`labelMode` 3, sans `%`) s'écrit à la place du nom (style
      `cp`), pour un point comme pour un autre objet. Un point creux
      (styles 2 et 5) n'est plus rempli, son contour de la moitié de sa
      taille (`ho`, `pb`), comme le dessine GeoGebra (vérifié sur un
      polygone rempli). Le nom d'un point est placé au pixel près comme
      `DrawPoint` : son début 4 pixels à droite, sa ligne de base deux fois
      sa taille au-dessus, plus `labelOffset` (`no` d'un point) ; la taille
      d'un point par défaut est celle de GeoGebra (5). Un bouton garde ses
      couleurs : texte `objColor`, fond `bgColor` (style `fc`, désormais lu
      dans le DGP). Les axes d'échelles différentes (`yscale`, 15 figures
      du corpus) gardent leur rapport : unité propre à Oy (`SetCoords`,
      `uy` de la vue `.dgo`), que la projection, le zoom et les cercles
      (dessinés en ellipses) suivaient déjà. Corpus : 240 / 456 inchangé
      (ces écarts n'étaient pas signalés). Moteur +0,6 Ko, import +0,3 Ko.

- [x] **54. Demi-cercle d'un plan, arcs de centre 3D** : `pliage.ggb` (une
      feuille pliée selon un demi-cercle, `tests/ggb/02_solved`) ne
      s'ouvrait pas : `Semicircle(B, C, p)` n'était pas traduit, ni tout
      ce qui en dépend. Fait : demi-cercle dans le plan p, à gauche de AB
      autour de sa normale (`Semi` à trois entrées, `DemiCercle(p, A, B)`
      dans l'éditeur). Le côté choisi par GeoGebra dépend du repère
      interne de son plan : relevé dans GeoGebra, il suit la normale de
      DocGeo pour `Plane(A, B, C)`, `OrthogonalPlane(A, d)` et le plan
      xOy, la normale opposée pour `Plane(A, d)`, celle de son modèle pour
      `Plane(A, q)`. Un plan donné par une équation reste signalé, le côté
      de GeoGebra n'y suivant pas une règle simple. `CircleArc` et
      `CircleSector` d'un point 3D sont l'arc de l'angle AMB, dans le plan
      des trois points, comme dans GeoGebra (`CArcs`, `CSecs`). Une copie
      de polygone (`q1blanc = q1`) passe par ses sommets ; les points
      d'une liste écrite (`{t1, K, L, M}` tournés) gardent le style de
      point de la liste, pas celui d'un polygone. Un segment [AA] vaut 0
      dans une formule (indéfini comme droite), comme dans GeoGebra et
      DGPad : la condition `k ≟ 0` de la figure ne s'affichait jamais.
      Corpus : 240 / 456 inchangé (aucune figure n'emploie `Semicircle`
      avec un plan), un élément non importé de moins. Moteur +0,2 Ko,
      import +0,5 Ko. Reste : le quadrillage du sol sans plateau ni axes
      (`grid="true"`, 6 figures 3D du corpus et celle-ci), que DocGeo ne
      dessine pas.
- [x] **55. Pas d'un curseur d'angle en degrés** (21 / 10) : un curseur
      d'angle enregistre son pas en degrés (`step="°"`, `"5°"`, `"90*°"`),
      recopié tel quel dans le style `i:`, qui n'accepte qu'un nombre : le
      style entier était rejeté (cause « cmd STL »). Fait : le pas devient
      un nombre de radians, comme la valeur du curseur. **+10 figures**
      (240 → 250), cause « cmd STL » 21 / 10 → 0. Moteur inchangé, import
      +0,1 Ko. Reste un pas `(0.01745329 * rad)`, dans une figure.
- [x] **56. Centre de gravité d'un polygone** (1 / 1) : `Centroid(poly)`,
      absent, écartait tout ce qui en dépendait (`pythagore.ggb`, puzzle
      dont les pièces se placent par les centres de gravité de
      quadrilatères). Fait : le point est une formule sur les sommets du
      polygone, le centre de gravité de sa surface (formule de l'aire),
      pas la moyenne de ses sommets ; plan seulement. **+1 figure**
      (250 → 251). Moteur inchangé, import +0,3 Ko. Pour que ce puzzle
      se manipule comme dans GeoGebra : un objet que GeoGebra ne laisse
      pas sélectionner (`selectionAllowed="false"`) est inerte (`nmi`),
      le pointeur passe aux objets dessous (les poignées des pièces, sous
      le carré `poly1`) ; la copie d'un polygone régulier
      (`ccbcov = poly1`, cache des pièces) garde tous ses sommets, pas les
      deux premiers ; dans un calque, GeoGebra peint les listes sous les
      autres objets (priorité de type 40, polygones 50) : chaque calque
      occupe deux niveaux, le plus bas pour les listes ; une légende
      `%n` écrit le nom ; un côté commun à plusieurs objets est tracé
      par celui peint en dernier, niveau compris (le côté [CB] de
      `poly1` passait sous le cache). Moteur +0,02 Ko, import +0,1 Ko.
- [x] **57. Nombres complexes et scripts de mise à jour** :
      `spirale_fibonacci.ggb` (spirale d'or de raison complexe `q`, animée
      par un curseur dont le script de `A` change `q`). Fait : `ί` fait
      d'une expression un point (`CircleArc`, `Circle`), `abs` d'un
      complexe est son module, et `z^e` d'une base qui peut être complexe
      prend l'argument de GeoGebra, dans ]−π, π] (celui de DGPad est dans
      [0, 2π[ : `q^t` partait en spirale pour un `q` réel à 10⁻¹⁶ près) ;
      `Point(arc, t)` sur un `CircleArc` ; `CurveCartesian` du plan, lieu
      d'un point dont `t` est l'abscisse d'un point sur y = 0 entre ses
      bornes ; `Polygon(A, B, n)` dans un `Sequence` ; `Element` d'un
      `Sequence` de polygones, seul ou dans un `Sequence` ; copie d'un
      `Sequence` ; borne de curseur lisant une liste ; la variable d'un
      `Sequence` nommée comme un objet n'attend plus cet objet. Le script
      de mise à jour (`onUpdate`) d'un nombre devient son « onchange »,
      celui d'un point libre ou sur objet son « ondrag », celui d'un autre
      point le « onchange » d'un nombre caché de ses coordonnées ;
      `SetValue` déplace un point libre ou sur objet (le moteur place
      celui-ci comme un glissement), ne change pas un point dépendant,
      comme GeoGebra ; l'unité imaginaire y est écrite `[0,1]`, pour que
      le programme s'ouvre en blocs. Un événement ne relance plus son
      programme pour des coordonnées inchangées. Jusqu'ici, un script de
      mise à jour seul était lu comme un script de clic vide, ignoré sans
      être signalé : 5 figures le signalent maintenant (`ZoomIn`,
      `SetVisibleInView`, `ParseToNumber`…). **+7 figures** (251 → 258),
      éléments non importés 3246 → 3045. Moteur +0,14 Ko, import +3,1 Ko.
- [x] **58. Polygone régulier d'un curseur, listes dessinées** :
      `septPersonnes.ggb` (graphe complet des poignées de main de n
      personnes). Fait : `Polygon(A, B, n)` d'un nombre `n` variable ;
      GeoGebra enregistre les sorties de son plus grand n (côtés, puis
      sommets), celles qui le dépassent sont indéfinies, et le côté de
      fermeture finit au sommet de rang n, qui reboucle sur A (`Vtx` à
      trois entrées, voir `DGO.md`) ; moins de 3 côtés : indéfini.
      `Translate(l, v)` d'une liste écrite `{…}` nommée, copie `l2 = l1'`
      d'une liste dessinée de segments, dont les objets se dessinent au
      niveau des listes, sous ceux de leur calque. Un polyèdre sans
      définition (ni commande ni expression), que GeoGebra ne dessine
      pas, est ignoré sans être signalé et ne rend plus la figure 3D.
      Aucune figure du corpus gagnée : des deux qui ont un polygone
      régulier variable, l'une le construit sur des `Element` de liste,
      l'autre a d'autres causes. Moteur +0,5 Ko, import +0,5 Ko.
- [x] **59. Traces, légendes de curseurs, fonctions dans un texte** :
      quatre figures envoyées (`somme_geometrique.ggb`,
      `Multiplication_de_fractions.ggb`, `somme_ari_geo.ggb`,
      `Bifurcation_de_Feigenbaum.ggb`). Fait :
      `Sequence(Dilate[poly, k, Ω], …)` (de même `Rotate`, `Translate`),
      la suite des polygones des images de ses sommets, `Dilate` d'un point se lisant dans une
      formule ; `IterationList(f, s, n)` ; un `Element` d'une suite de
      points est un point (`Segment(Element[Px, 1], …)`) ; une fonction
      dans un texte s'écrit comme GeoGebra, ses nombres lus en direct
      (« 0.5 (x - 8) + 8 », « 8 - 0.5 x », « 2x² ») ; les indices d'un
      texte simple (`u_{n+1}`) en caractères Unicode en indice ; un texte
      en gras (`style` 1), en `\boldsymbol` pour un texte LaTeX, et tout
      texte LaTeX en style « display » (`\sum` à bornes dessus et
      dessous, fractions pleines) et, s'il n'est pas `serif`, sans
      empattement (`\sf`, `\textsf`), comme GeoGebra le dessine ; une
      lettre grecque d'une légende LaTeX (`$\Omega$` → Ω). L'étiquette
      d'un curseur horizontal suit son bouton, à son décalage
      (`labelOffset`) près, comme dans `DrawSlider` (−11, −15 pixels ; une
      légende LaTeX 10 pixels plus haut), et sa légende (`labelMode` 3,
      `%v` sa valeur) remplace « nom = valeur ». Un objet absent du
      premier graphique (bit 0 de `ev`, une image du seul graphique 2)
      est caché, une condition d'affichage ne le montrant pas ; une ligne
      de 0 pixel, que GeoGebra ne dessine pas, n'a pas d'étiquette. Un
      nombre libre enregistré indéfini (`NaN`) le reste. La trace d'un
      point est celle de GeoGebra, une copie du point à chaque position
      (style `tp`, voir `DGO.md`) : le diagramme de bifurcation se
      dessine ; les traces commencent quand la figure s'affiche
      (`reveal`), sans garder les mouvements de son ouverture. **+2
      figures** (258 → 260), éléments non importés 3045 → 2974. Moteur
      +0,5 Ko, import +3,8 Ko. Reste, dans `somme_geometrique.ggb`, un
      point gris clair de style « + » (`pointStyle` 3) dessiné en « × »,
      DocGeo n'ayant pas cette forme.
- [x] **60. Bissectrices de deux droites, `StartAnimation`, fonds de
      texte** : `thales.ggb` (théorème de Thalès, sa réciproque et ses
      contre-exemples animés). Fait : `AngularBisector(g, h)` de deux
      droites ou segments, ses deux bissectrices par leur intersection, le
      long de la somme puis de la différence de leurs directions unitaires,
      dans l'ordre de GeoGebra ; `Angle(A, B, C)` dans une formule (de BA à
      BC, dans [0, 2π[) ; copie d'un segment (`acode = a`).
      `StartAnimation(n)` d'un script, pour un curseur « croissant une
      fois » : une boucle Blockly à la fin du programme (le script de
      GeoGebra continue pendant l'animation), qui avance le curseur jusqu'à
      son maximum toutes les 40 ms, à la vitesse de GeoGebra (son intervalle
      en 10 s à 1), et s'ouvre en blocs. Un texte LaTeX ne passe à la ligne,
      au saut de ligne de son source, qu'en mode texte (hors `$`, dans un
      texte qui en a) : en mode math, c'est une espace ; `\\` d'un texte
      gras passe à la ligne hors du `\boldsymbol`, dont les `\text` sont
      en gras (`\textbf`). Le fond d'un texte (`bgColor`, même blanc) est
      dessiné et cache ce qui est dessous (style `bg`, voir `DGO.md`). La
      largeur d'un bouton, qui le place par son bord gauche comme GeoGebra,
      est mesurée dans sa police au lieu d'être devinée (88 pixels de trop
      ici). **+1 figure** (260 → 261), éléments non importés 2974 → 2968.
      Moteur +0,6 Ko, import +1,4 Ko. Reste : les légendes LaTeX des points
      (`$O$`) écrites en texte simple, pas en italique.
- [x] **61. Vecteurs calculés, listes d'images** : `mediatrice.ggb`
      (règle et équerre animées traçant la médiatrice). Fait : les
      commandes dont une formule lit les entrées (`Max`, `Min`, `Length`…)
      les reçoivent telles quelles, commandes imbriquées comprises
      (`Max(Min[r, 1], 0)` : une commande intérieure, construite à part, ne
      se lisait plus) ; `UnitVector`, `UnitOrthogonalVector` et
      `OrthogonalVector` comme commandes, d'un `Segment[A, B]` écrit ; un
      vecteur calculé (commande ou expression `w' = k w`) est tracé depuis
      son point de départ ou l'origine, et une translation lit sa formule :
      nul, il translate encore, comme dans GeoGebra (un vecteur de deux
      points confondus est indéfini dans DocGeo) ; l'`Angle` de deux
      `Line[A, B]` dans une formule (d'une direction à l'autre, dans
      [0, 2π[). Une liste cachée d'objets (`{poly1, pic10}`) ne dessine que
      ses images, l'image d'une image s'en construit de même, et celle
      d'une liste déjà transformée se construit de ses éléments ; une image
      dans une liste est dessinée telle quelle, au-dessus des éléments qui
      la précèdent, comme GeoGebra les peint dans l'ordre. **+4 figures**
      (261 → 265), éléments non importés 2968 → 2890. Moteur inchangé,
      import +1,0 Ko.
- [x] **62. Échantillons aléatoires, `CountIf`, `BinomialDist`** :
      `Intervalle_confiance_estimation.ggb` (intervalles de confiance de N
      échantillons de taille n), malgré la statistique écartée ci-dessous,
      à la demande. Fait : une commande (`Sequence`, `CountIf`,
      `BinomialDist`) qu'une formule ne sait pas lire, faute de boucles,
      est calculée par le script d'une expression cachée : suites
      imbriquées (matrices), `CountIf(condition en x, liste)`,
      `BinomialDist(n, p, k, true|false)`, `Random(a, b)` ; ses listes se
      lisent par leur nom, dessinées par une `Sequence` de leurs éléments si
      GeoGebra les dessine. Une suite tirée au hasard garde les valeurs
      enregistrées et tire les autres (n ou N plus grands) avec un
      générateur à graine fixe, pour que la figure et l'état d'un élève se
      rouvrent à l'identique. `Element(m, i, j)` d'une liste de listes,
      `Sum` comme commande. Une formule lit un nom comme la variable
      locale qu'il désigne avant l'objet du même nom (les côtés `i` et `k`
      du carré masquaient les variables des suites). Une case à cocher sans
      étiquette (`show label="false"`) n'écrit pas sa légende ; un `%` d'un
      texte LaTeX, que KaTeX lit comme un commentaire, est écrit. Aucune
      figure du corpus gagnée (265), éléments non importés 2890 → 2885.
      Moteur inchangé, import +3,0 Ko. Recalcul en 0,15 s quand n change
      (n × N lois binomiales).
- [x] **63. Repère 3D de GeoGebra, scripts de vue** : `repere.ggb` (un
      point P de l'espace, trois cases qui masquent chacune un axe et
      ramènent P dans le plan des deux autres). Fait : les axes 3D de
      GeoGebra (rouge, vert, bleu, gradués, nommés, chacun d'une face à
      l'autre de la boîte de découpe) remplacent le trièdre de DocGeo dans
      toute figure 3D de GeoGebra ; le sol n'est dessiné que si le plateau
      l'est (`plate`, absent de 51 figures 3D du corpus). La boîte suit la
      vue (centre, taille de la fenêtre moins la vue graphique, `size` du
      `clipping`) : `CornerThreeD(-1, n)` en est le coin n, un point de
      formule lisant la vue ; montrée (`show`), ses douze arêtes grises ;
      les plans s'y dessinent par leur section, comme dans GeoGebra (leur
      carré repère toujours leurs points). `DynamicCoordinates(Q, …)` :
      un point de formule dont le glisser, ou un script qui le place,
      place Q (`Fp` `[formule, Q]`). Une légende `%v` d'un point, ou les
      étiquettes « valeur » et « nom = valeur », écrit ses coordonnées.
      Scripts : `SetViewDirection(point)` tourne la vue en une seconde
      comme GeoGebra (`VIEW_DIRECTION`), `SetVisibleInView(axe, -1, b)`
      (noms anglais ou français) montre ou cache un axe (`SHOW_AXIS`), d'un
      objet le cache (`setHidden`), `SetCoords` place un point,
      `SetActiveView` ne fait rien ; `SetValue` d'un nombre dépendant ne
      fait rien, comme dans GeoGebra. GeoGebra exécute le script d'une case
      avant de recalculer ce qui en dépend : ces objets y valent ce qu'ils
      valaient pour la valeur contraire de la case (relevé dans GeoGebra).
      `z(P)` est une fonction des formules (bloc « cote »), pour que ces
      scripts s'ouvrent en blocs, avec ceux de la vue et des axes. Un
      polyèdre, dessiné par ses faces, ne suit plus la condition
      d'affichage qui le montrait en double ; un `polygon3d` sans
      définition est ignoré. Corpus : 265 / 456 inchangé (pas de figure
      gagnée, les autres scripts de vue restant rares), éléments non
      importés 2885 → 2849. Moteur +5,0 Ko (+1,9 Ko en gzip), import
      +2,6 Ko, éditeur +2,5 Ko. Reste : `axesColored` faux (axes noirs),
      les graduations secondaires et le pointillé des plans (`fading`) ;
      la boîte, centrée comme la rotation de DocGeo autour de l'origine,
      bouge un peu quand la vue tourne, là où celle de GeoGebra reste
      fixe.

- [x] **64. Scripts : conditions, `Execute`, styles, animations**. Les
      scripts refusés étaient pour un tiers du JavaScript, pour deux tiers des
      GgbScripts arrêtés par une commande non traduite. Fait (relevé dans
      GeoGebra) : une ligne `#` est un commentaire, un `;` final est permis ;
      `If(condition, commande[, commande])` en tête de ligne devient un `if`
      (24 figures) ; `Execute({"…", "…"})` de textes constants, leurs
      commandes ; `ShowLabel` (`setShowName`), `SetFilling` (`setOpacity`),
      `SetLineThickness` et `SetPointSize` (`setSize`), `SetColor` d'un nom
      (palette de GeoGebra, `"Lime"` = #BFFF00, puis noms HTML, sans casse
      ni espace), de `"#RRGGBB"`, `"#AARRGGBB"` (son alpha : le remplissage)
      ou de trois composantes ; `ZoomIn(1)` ne fait rien.
      `StartAnimation(objets…[, booléen])` d'un curseur ou d'un point sur
      objet : méthode `setAnimated` des programmes (bloc de style
      « animé (0 ou 1) »), qui lance ou arrête son animation, et relance
      toutes les animations comme GeoGebra. Un objet que GeoGebra n'anime
      pas reçoit une animation arrêtée (`an` : 5ᵉ élément 1, voir `DGO.md`),
      et le bouton pause n'apparaît qu'une fois une animation lancée. Le
      curseur « croissant une fois » hors d'un `If` garde sa boucle de
      l'item 60. **+4 figures** (265 → 269), éléments non importés
      2849 → 2793. Moteur +0,3 Ko, import +2,2 Ko. Reste, parmi les
      scripts : le JavaScript (17 figures), des cibles elles-mêmes non
      importées (cascades), `SetCaption`, `SetFixed`, `CenterView`,
      `ShowGrid`, `ParseToNumber`, `RunClickScript`, le clic sur une
      conique, un polygone ou une image, `StartAnimation()` global ; une
      dizaine de figures seulement ne sont plus bloquées que par leurs
      scripts.
- [x] **65. Grille et centre de la vue dans les scripts** : droits étendus
      par l'auteur du projet (`AGENTS.md`). `ShowGrid()`, `ShowGrid(b)`,
      `ShowGrid(vue, b)` : instruction `SHOW_GRID(b)` (bloc « afficher la
      grille »), qui montre la grille sans les axes que la figure cache ;
      `CenterView(point)` : `CENTER_VIEW(point)` (bloc « centrer la vue
      sur »), qui déplace la vue comme un glisser du fond. **+2 figures**
      (269 → 271). Moteur +0,4 Ko, import +0,2 Ko.
- [x] **66. Angles orientés, angle de deux droites, bissectrice** : la
      comparaison des valeurs (voir « Mesure ») a montré 15 figures « sans
      perte » fausses en silence, et 36 en tout. L'angle de DocGeo, celui de
      DGPad, est toujours ≤ 180° ; celui de GeoGebra va par défaut de OA à
      OB dans le sens direct, de 0 à 360°. `angleStyle` (0 sens direct,
      1 jamais rentrant, 2 rentrant, 3 non borné) devient l'orientation de
      l'angle (`ao`, voir `DGO.md` : 0 DGPad, 1 sens direct, 2 ≥ 180°),
      dans le plan ; au-delà de 180°, son grand arc est dessiné. `Angle` de
      deux droites dont la traduction ne connaît pas la direction (demi-droite
      d'un point calculé, bissectrice, tangente, droite d'équation) : le
      vecteur directeur de la droite elle-même (`DirectionPoint`), comme
      GeoGebra (relevé : 315° de y = 0 à x + y = 0). La bissectrice d'un
      angle ABC est une droite entière, comme dans GeoGebra, et non la
      demi-droite de DGPad. **+4 figures** (271 → 275), écarts de valeurs
      36 → 10 figures, aucune « sans perte » : ceux qui restent sont des
      cellules de tableur tirées au hasard et des valeurs qui lisent la
      taille de la fenêtre, dans des figures en échec par ailleurs. Moteur
      +0,2 Ko, import +0,4 Ko. L'étiquette d'un angle reste écrite selon sa
      bissectrice, comme dans DGPad, et non à l'horizontale avec son nom
      comme dans GeoGebra (« β = 147.65° ») : choix de l'auteur du projet,
      ce n'est pas un écart.
- [x] **67. Foyers, sommets, directrices, excentricité, centre d'une
      conique** : `Focus`, `Vertex`, `Directrix`, `Eccentricity`, `Center`
      d'une conique quelconque (équation à curseurs, `Ellipse`…). Objet
      moteur `ConicPoint` (`CnP`, voir `DGO.md`), calculé des coefficients
      de la conique, dans l'ordre de GeoGebra (relevé dans GeoGebra : e₀ le
      vecteur propre (b/2, μ − a) du grand axe ou de l'axe transverse,
      F₁ = C − c·e₀, V₁ = C − a·e₀, V₃ = C − b·e₁, d₁ du côté de +e₀ ; une
      parabole n'en a qu'un) ; une directrice passe par deux de ces points,
      l'excentricité est l'abscisse d'un point caché. La comparaison des
      positions confirme l'ordre sur tout le corpus. `LaTeX[c]` d'une
      conique au style d'équation « user » : son équation telle que tapée,
      avec les valeurs de ses objets (`- (-0.8)` écrit `+ 0.8`), fractions et
      puissances en LaTeX. La longueur d'un segment au mode d'étiquette
      « valeur » est écrite le long de lui, comme DGPad. La comparaison du
      corpus porte aussi sur les points (hors coins de la fenêtre).
      **+10 figures** (275 → 285), aucune « sans perte » avec un écart.
      Moteur +1,9 Ko, import +2,1 Ko. Reste : DocGeo espace ses graduations
      d'au moins 64 pixels, GeoGebra en met une par unité dès 50 pixels.
- [x] **68. Graduations de GeoGebra, curseurs d'angle en degrés** :
      relevé dans GeoGebra, à toute échelle et que ses nombres soient
      affichés ou non, au plus un nombre tous les 100 pixels, d'un pas de
      1, 2 ou 5 × 10ᵏ (`units = 100 / échelle`, n = units / 10ᵏ : 5 si
      n > 5, 2 si n > 2, 1 sinon, à sa tolérance de 1e-8 près : une échelle
      enregistrée de 49,999999999999986 donne 1), une petite graduation à
      mi-chemin. Les axes d'une figure de GeoGebra le suivent, ceux de DGPad
      gardent leur pas. Un curseur d'angle écrit sa valeur en degrés
      (« α = 270° », style `cD`, voir `DGO.md`) : 38 figures du corpus en
      ont un visible, écrit en radians jusqu'ici. Aucune figure gagnée au
      compte (285), mais deux écarts visibles de moins. Moteur +0,3 Ko.
      Écartée : la symétrie par rapport à un plan (`Mirror(d, z = 0)`,
      « seule cause » de 6 figures, toutes des copies d'une même figure qui
      échoue aussi sur une surface z = f(x, y)).
- [x] **69. `If` entre deux objets, `If` booléen** : `If(condition, objet1,
objet2)` d'objets (arcs, secteurs, coniques…) que rien d'autre ne lit :
      chaque branche, construite à part, prend le style de l'objet et ne se
      montre que tant que sa condition vaut (`!condition` pour la seconde),
      jointe à la condition d'affichage de l'objet une fois tous les objets
      construits (elle peut lire une case définie plus loin). Un `If` qui
      donne un booléen devient une case calculée. **+5 figures**
      (285 → 290), aucune « sans perte » avec un écart. Import +0,5 Ko,
      moteur inchangé.
- [x] **70. Listes déroulantes, `Midpoint` dans une formule** : une liste
      `{…}` de nombres et de textes en liste déroulante (`comboBox`) devient,
      en plus de la liste, une expression-menu (`mu`, voir `DGO.md`) de ses
      éléments, de valeur le numéro de l'élément choisi (`selectedIndex`
      + 1), à son coin supérieur gauche ; `SelectedIndex(l)` la lit,
      `SelectedElement(l)` lit l'élément qu'elle désigne. Relevé dans le
      source de GeoGebra (`DrawDropDownList`) : sans légende, le nom
      affiché est fait de trois espaces insécables (la boîte est décalée,
      rien n'est écrit), suivi d'un écart de 10 pixels. `Midpoint(A, B)`
      dans une formule (`Distance[Midpoint[C', E'], P]`). **+4 figures**
      (290 → 294 ; 3 sont des copies d'une même figure), aucune « sans
      perte » avec un écart. Import +0,9 Ko, moteur inchangé. Écartée :
      `f(0)` d'une droite (2 figures), qui ne fait que révéler leur vraie
      cause, une région donnée par une inéquation (`y > a x + b`) et
      `PointIn` de cette région (fait à l'item 71).
- [x] **71. Rayon, angles d'un polygone, demi-plans, produit scalaire** :
      `Radius(c)`, en commande ou dans une formule, d'un cercle de centre
      et rayon, de centre et point ou de centre et segment (formule du
      rayon retenue à la traduction). `Angle(poly)` : l'angle n° i au
      sommet i, de P[i+1] à P[i−1] en sens direct (relevé dans GeoGebra :
      rentrant pour un polygone parcouru en sens horaire). Une région
      cachée `y > f(x)` (`<`, `≥`, `≤`) n'est pas dessinée, mais
      `PointIn` de celle-ci devient un point de formule
      (x(F), max(y(F), f(x(F)))) qui suit un point libre caché F (comme
      `DynamicCoordinates`) : tiré hors de la région, il reste sur sa
      frontière, à la verticale. Une droite f lue comme une fonction,
      f(x) son ordonnée en x. Dans une équation, `z` est le nombre z de la
      figure s'il existe, et non la cote (`x = z` coupait le demi-cercle en
      (0, 0) en silence). `x = 2`, `y = 0` en argument (`Intersect(d, x =
      0)`, `Line(A, x = 0)`) : une droite. `LaTeX(α)` d'un angle en degrés.
      `Min(l)`, `Max(l)` d'une liste nommée de taille fixe (de segments,
      par exemple) : de ses éléments (`min` d'une liste donnait `null`).
      `u * v` de deux vecteurs : leur produit scalaire. La comparaison du
      corpus compte aussi un nombre indéfini là où GeoGebra en a enregistré
      un : elle a révélé tRt7WWcU, comptée à tort sans perte (`u * v`).
      **+7 figures** (294 → 301), aucune « sans perte » avec un écart.
      Import +1,5 Ko, moteur inchangé.
- [x] **72. Champ de saisie d'une fonction** (`Textfield(f)`), autorisé
      par l'auteur du projet : comme dans GeoGebra, la formule tapée
      redéfinit la fonction (`curve_object.redefine`). Elle est lue en
      notation de GeoGebra (`x²`, `ln`, `e`, `pi`, `f(x) =` en tête ; la
      multiplication implicite `3x`, `2(x+1)` l'était déjà) par l'analyseur
      fermé des formules, jamais exécutée ; elle ne lit que `x` et des
      objets construits avant la fonction (ni elle-même ni un objet qui en
      dépend), sinon elle est refusée et l'ancienne reste. Le champ montre
      la formule de la fonction. La fonction redéfinie entre dans l'état
      élève (`DGO.md`), par le texte de sa formule. **+3 figures**
      (301 → 304), aucune « sans perte » avec un écart. Moteur +0,9 Ko,
      import inchangé.
- [x] **73. `Sequence` d'images d'images, de textes, de toute commande** :
      les images enchaînées d'un polygone (`Translate(Dilate(poly1, b^l),
      v)`) sont lues aussi dans une `Sequence` imbriquée, et
      `Polygon({D, E, F})` comme le polygone de ces points. Une `Sequence`
      dont la commande n'a pas de tracé natif (`Text`, `CircumcircleArc`,
      `Cube`…) est mise à plat à l'import : un objet par valeur que peut
      prendre sa variable (100 au plus), construit par le traducteur de la
      commande, montré seulement entre ses bornes, qui sont des nombres ou
      ne lisent qu'un curseur (`n - 1`, évalué à ses extrémités). Dans un
      texte ainsi déplié, un terme entier se joint aux chaînes voisines
      (`"u_{" + (1) + "}"` est `u₁`). Un texte simple ancré écrit
      désormais ses indices comme GeoGebra (`u_{1}` en indice). **+3
      figures** (304 → 307 ; le corpus en compte 308, mais u8qxbhjt reste
      fausse : son texte LaTeX écrit des formules dans `\text{…}`, ce que
      KaTeX refuse, voir « Méthode et prochaines étapes »). Aucune figure
      perdue ni « sans perte » avec un écart. Moteur inchangé, import
      (`ggb_importer`) 85,2 Ko.
- [x] **74. Listes dans les `Sequence`, `Sum` en boucle, références
      absolues du tableur, noms des angles** : une `Sequence` dont le terme
      est une liste d'une même commande (`{Segment(…), Segment(…)}`), et
      une telle liste écrite seule, deviennent une `Sequence` de plus,
      dont la variable parcourt les items (`Segment(Element({a₁, a₂}, j),
      …)`). `A$12` et `$L1` (y compris dans les couleurs dynamiques) sont
      les cellules A12 et L1. Un `Sum` qui lit la variable d'une
      `Sequence` est calculé dans la boucle du script de la liste, et non
      plus une fois pour toutes par une expression cachée (liste2 de
      Sa2y6MrH était silencieusement fausse) ; une telle liste de points,
      et un `Insert`, `Take`… d'une liste de points, donnent des points
      (`Element(l, n)`, dessinés). `Point(s, t)` d'un segment se lit dans
      une formule. `sinh`, `cosh`, `tanh` et leurs réciproques s'écrivent
      avec `exp` et `log`, `exp` d'un argument écrit avec l'unité
      imaginaire est complexe, une fonction complexe `f(z) = …` (que
      GeoGebra enregistre comme une surface) est une fonction de la
      figure, `Arc(c, a, b)` d'un cercle va de l'angle a à l'angle b
      (relevé dans GeoGebra), et `LaTeX(θ)` d'un angle défini par une
      expression l'écrit en degrés. Enfin, un angle écrit son nom ou sa
      légende au-delà de son arc, sur sa bissectrice (bpnbrfak, ckrq23xp,
      gDxbK4Zb et phEVqxDv, comptées « sans perte », ne le montraient
      pas). **+2 figures** (307 → 309 : skfatwgv, d67tfadb ; Sa2y6MrH est
      comptée mais reste fausse, voir « Méthode et prochaines étapes »).
      Aucune figure perdue ni « sans perte » avec un écart. Moteur +0,3 Ko
      (`nameAt` des angles), import (`ggb_importer`) 87,3 Ko.
- [x] **75. Textes de JLaTeXMath, `RotateText`** : la mesure compte
      désormais comme écart un texte LaTeX visible que KaTeX refuse. Elle a
      révélé 8 figures comptées à tort « sans perte » (BBqMffYW, J5D79kra,
      YjJnqDJH, apv2xrmj, jnfdw4up, memsrp59, txnjqzmn, u8qxbhjt) : GeoGebra
      écrit ses textes pour JLaTeXMath, plus tolérant. Un texte que KaTeX
      refuse (jamais un autre : ceux de DGPad sont écrits pour lui) est
      réécrit par `src/objects/latex.ts`, chargé avec KaTeX et donc hors du
      poids du moteur : `\mbox`, `\cr`, `\shadowbox`, `\[ \]`,
      `\vspace` (retiré), `\begin{array}` sans colonnes, couleurs de
      JLaTeXMath (`r,g,b` et hexadécimal sans ses zéros de tête : `#8800`
      est #008800), `\scalebox` (taille de KaTeX la plus proche), dernier
      argument sans accolades (`\fcolorbox{a}{b}\textsf{…}`), nombres
      des longueurs, échelles et couleurs que l'arrondi du texte écrivait
      en virgule décimale (`\hspace{0{,}6cm}`). Puis d'après les erreurs de
      KaTeX : accolade fermante en trop retirée, manquante ajoutée en fin,
      commande mathématique dans un texte (`\sqrt`, `1^3`, `\left…\right`,
      `\begin…\end`) mise entre `\( \)`, police mathématique dans un texte
      (`\bold\textcolor{…}{…}`, `\boldsymbol`) changée en `\textbf` de son
      argument. 81 des 83 textes refusés du corpus s'affichent.
      `RotateText(t, a)` donne `\rotatebox{degrés}{t}` (`\text{ t }` pour
      un texte simple, relevé dans GeoGebra), dessiné tourné, sa boîte au
      même coin. **+3 figures** comptées (309 → 312 : kenpzccu, vqcsfasn,
      et u8qxbhjt enfin réelle), +10 réelles (302 → 312). y7e45dgw, où
      `RotateText` était la seule cause signalée, cache d'autres écarts
      (hachures, curseur, champs de saisie). Aucune figure perdue ni « sans
      perte » avec un écart. Moteur inchangé (338,0 Ko), import +0,4 Ko,
      morceau KaTeX +3,5 Ko.
- [x] **76. `Distance` de droites, arcs comme nombres, textes sur
      plusieurs lignes, scripts** : `Distance` d'un point à une droite, à
      un segment (à son point le plus proche) et entre deux droites ou
      segments (0 s'ils ne sont pas parallèles, relevé dans GeoGebra). Un
      arc lu comme nombre est sa longueur, un secteur son aire (relevé dans
      GeoGebra). `Intersect(f, g, A)` de deux fonctions : méthode de Newton
      sur f − g depuis l'abscisse de A. Dans un script, `sol_a` désigne
      `sol_{a}` comme dans GeoGebra ; un script vide (`val=""`, ceux des
      champs de saisie) n'en est pas un ; un texte constant est une seule
      chaîne, donc une valeur qu'un script peut changer
      (`textea = If(…)`), une chaîne constante d'une expression DGP étant
      désormais une valeur (`"v"` du `.dgo`), plus un programme. Enfin, un
      texte simple s'affiche sur plusieurs lignes, espacées de 1,5 fois sa
      taille comme dans GeoGebra : 74 figures du corpus en ont un, toutes
      l'affichaient sur une seule ligne (erreur silencieuse). **+5
      figures** (312 → 317 : sy2dHxNG, tUWB7NK4, zLZOCZc3, jjxaquzq,
      atzg8fgg). Aucune figure perdue ni « sans perte » avec un écart.
      Moteur +0,3 Ko (lignes d'un texte), import +1,2 Ko.
- [x] **77. Ordre de lecture, demi-plans, point dans une sphère, cercle
      de l'espace** (trois figures signalées hors corpus : planisphere,
      trajet_Terre, coordonnees_et_couleurs). Une fonction lisait son
      propre nom (`f(x) = …`) : tout ce qui en dépendait attendait la fin
      de la lecture, puis était traduit dans l'ordre du fichier, avant les
      objets définis plus loin qu'il lit (coin d'une image, script).
      Une inéquation `x ≤ k`, `y > k`… est son demi-plan, un polygone qui
      déborde la fenêtre (elle était tracée comme la courbe y = 0 ou 1,
      en silence) ; une autre inéquation est signalée. `PointIn` d'une
      sphère est un point sur elle, `Circle(A, B, C)` de l'espace est dans
      le plan des trois points (il était horizontal, donc indéfini),
      `CurveCartesian` a sa version de l'espace, un vecteur libre (`v`
      sans définition) est importé. Curseurs, cases et textes prennent
      leur calque (ils passaient sous les objets des calques supérieurs).
      À côté d'une vue 3D, un texte de la seule vue graphique (bit 3 de
      `ev`) reste à sa place dans cette vue, à l'écran. La taille de la
      police d'un bouton est `sizeM` fois celle de l'application (`size`
      en est l'écart, lu à tort comme une taille : −7 pour XUd7hFrF).
      Scripts (droits accordés par l'auteur du projet, voir AGENTS.md) :
      `SetTrace` d'un point (méthode `setTrace`, trace en copies du
      point), `SetCaption` (`setCaption` : texte d'un bouton, qui peut
      être le sien, sinon légende), `Pan` d'un déplacement nul, qui ne
      fait qu'effacer les traces (`CLEAR_TRACES()`), et
      `SetBackgroundColor` de la vue (`BACKGROUND(r, g, b)`, de 0 à 255) ;
      leurs blocs dans l'éditeur, en 12 langues. Une trace dont le point
      change de couleur (couleur dynamique) garde la couleur de chacune de
      ses positions, comme dans GeoGebra (elle était redessinée dans la
      nouvelle). À côté de la vue 3D, la bande de la vue graphique est
      peinte de son fond (`gv` du `.dgo`) : ses textes noirs étaient
      illisibles sur le fond noir de la vue 3D.
      **+3 figures** (317 → 320 : auFzndAW, y7e45dgw, XUd7hFrF ; 10 autres
      progressent, dont d2tvhp8c, rntpnfWn et xz5yuwqq par les scripts).
      Aucune figure perdue ni « sans perte » avec un écart. Moteur
      +1,2 Ko, import +1,8 Ko (90,7 Ko).
- [x] **78. Graphique 2, inéquations de x et y** (synthese_couleurs,
      signalée hors corpus). Le graphique 2 à côté du graphique 1 devient
      une seconde vue de la figure (`VUES.md`), en colonne : sa largeur, son
      repère, son style et son fond, ses objets (`ev` & 3 = 3), qui étaient
      jusqu'ici cachés sans être signalés (13 figures comptées sans perte
      perdaient ainsi des cases, curseurs, textes ou points : Ec24atSP,
      TdCCkj2B, JMZ3E8tj, figures de l'IREM…). Le graphique 2 seul devient
      l'unique vue. Une inéquation de x et y montrée (`functionnvar`,
      `≤`, `∧`…, les inéquations qu'elle appelle, `a(x, y)`, écrites en
      elle) est sa région (`Reg` du `.dgo`), une cachée ne dessine rien.
      **+3 figures** (321 → 324 pour `roots.py` : Z6kJGCg5, rntpnfWn,
      yEsr5mak), aucune perdue. Reste : les figures 3D à graphique 2
      (p2phkeyw, s6thhndj, yxfyhpuz, mVcNuwvp…), qui demandent une vue
      plane à côté de la vue 3D (`VUES.md`). Moteur +4,9 Ko (vues en
      colonnes redimensionnables et régions), import +1,5 Ko (90,4 Ko).
- [x] **79. Graphique à côté de la vue 3D, en vue plane** (`VUES.md`).
      Le graphique 1 (sinon le 2) à gauche ou à droite de la vue 3D
      (25 des 36 figures 3D à graphique) devient une colonne plane de la
      figure, à sa place, aussi large en pixels que dans GeoGebra (au plus
      la moitié de la fenêtre), avec
      son repère, son style plan et son fond, au lieu de la bande de la vue
      3D. Y vont les commandes (jamais dans la vue 3D, curseurs d'angle
      compris) et ce que seul le graphique montre ; ce que montrent les deux
      vues reste dans la vue 3D (un objet, une vue) ; ce que ni l'un ni
      l'autre ne montre est caché. Le graphique au-dessus ou en dessous
      (11 figures, bande mince) reste une bande, en attendant la décision de
      l'auteur. **+0 figure** (324), aucune perdue, aucun élément signalé
      en plus ; à l'œil : J5D79kra, s6thhndj, yxfyhpuz, u8qxbhjt,
      dcbqctsf, d2tvhp8c. Moteur +0,8 Ko (`space`, parties cachées par
      vue, `moveView`), import +0,6 Ko (93,1 Ko).
- [x] **80. Angles intérieurs, aire d'un polygone en étiquette**
      (aire_rectangle, signalée hors corpus). `InteriorAngles(poly)` :
      l'angle n° i au sommet n° i, intérieur quel que soit le sens du
      polygone, même retourné en le manipulant (le sens est lu par l'aire
      orientée, une expression cachée, et les côtés de chaque angle sont
      deux points calculés qui s'échangent quand il change). Un polygone
      dont l'étiquette montre sa valeur (`labelMode` 2) écrit son aire.
      **+0 figure** du corpus (aucune n'emploie `InteriorAngles`). Moteur
      inchangé (seul l'import, chargé à la demande, change).
- [x] **81. Bord d'un polygone à côtés** (symetrie_axiale_3D, signalée
      hors corpus). Comme GeoGebra, un polygone dont la commande nomme
      aussi les côtés ne trace pas son bord : ce sont ses côtés, même
      cachés (ici par la condition `k ≟ 1`), qui le tracent. Moteur
      inchangé, import +0,16 Ko (93,4 Ko).
- [x] **82. Un objet dans deux vues** (symetrie_axiale_3D). Ce que
      montrent le graphique et la vue 3D, ou deux graphiques côte à côte,
      est dessiné dans les deux colonnes (`vws:1`, voir VUES.md « Plusieurs
      vues pour un objet »), au lieu de la seule vue 3D (ou du seul premier
      graphique). Les objets de l'espace (points, segments, droites,
      demi-droites, vecteurs, polygones) n'y paraissent, comme dans
      GeoGebra, que dans le plan z = 0 : l'image de la maison par le
      demi-tour d'axe d. Une commande placée au-delà du bord droit de sa
      colonne y est ramenée (curseur k). **+0 figure** du corpus (aucune
      perdue, aucun élément signalé en plus), moteur +1,9 Ko (dont 0,4 pour
      les commandes contre le bord), import +0,2 Ko (93,6 Ko).
- [x] **83. Scripts de clic des formes, `Text` dans une formule, `NaN`**
      (about_numbers, signalée hors corpus : un pentagone dont chaque
      trapèze, cliqué, montre une réponse). Le script de clic d'un
      polygone, d'une droite, d'un segment, d'un cercle, d'un arc, d'une
      conique, d'une courbe, d'un lieu ou d'une image devient, comme celui
      d'un texte, son programme « quand on clique » (`Evt` `"down"`),
      lancé par un clic sur sa zone sensible (une image ne prend le
      pointeur que si elle a un tel programme), proposé et montré en blocs
      par l'éditeur. `Text(x)` et `Text(x, P)` sont lus dans une formule
      (`RotateText(Text[n + 1], 72°)`, `"+ " + (Text[…])`), la place `P`
      étant sans effet sur ce qui lit le texte ; `NaN` y est `0/0`, d'où un
      texte `If(c, "…", NaN)` indéfini, donc caché, quand `c` est faux.
      **+1 figure** comptée (324 → 325 : pa6q3mgr, clic sur une image), mais
      elle reste fausse : ses légendes LaTeX (`\bf\large C`, `\times b`)
      s'écrivent telles quelles (erreur silencieuse que le script refusé
      cachait). Scripts de clic débloqués aussi dans bnzkszkf, qvqpgpbh,
      tmanuss4, um9gyg9e et wneppahy, plus 5 nombres de p9azagtm. Aucune
      figure perdue. Le reste d'about_numbers est l'item 84. Moteur
      +0,4 Ko (zones sensibles, image cliquable), import DGP +0,1 Ko,
      import GeoGebra +0,2 Ko (93,8 Ko).
- [x] **84. Textes lus dans une formule, `Sort`, `Reverse`, nouveau tirage
      par `UpdateConstruction`** (about_numbers, qui s'ouvre et se
      manipule désormais comme dans GeoGebra). Une formule lit un texte
      dessiné par sa définition (`First(t, n)` et `Last(t, n)` ses
      premiers ou derniers caractères, `Length(t)` leur nombre).
      `Reverse(l)` ; `Sort(l)` et `Sort(l, clés)` d'une liste de taille
      connue (au plus 20 éléments : le n-ième est celui qui a n − 1 clés
      avant lui). Surtout, `UpdateConstruction()` d'un script tire de
      nouveau les objets aléatoires, au lieu de ne rien faire : quand une
      figure en a un et des objets aléatoires, l'import crée une graine,
      nombre caché qui vaut 0, que l'instruction change
      (`graine.setExpression(random())`, en blocs « random fraction »).
      Tant qu'elle vaut 0, chaque objet aléatoire garde la valeur
      enregistrée par GeoGebra ; ensuite il est tiré de la graine (nombre
      pseudo-aléatoire propre à chaque tirage) : `Random`,
      `RandomBetween`, `RandomUniform` (commandes, et dans les formules),
      `RandomElement`, les listes `Shuffle` et `Sequence` de tirages
      (triées par des clés tirées, rangées dans une liste cachée), les
      `Sequence` calculées par script (graine de leur générateur). Un
      nombre qui mêle un tirage et des objets qu'aucune manipulation ne
      change (tirages, ou nombres qui n'en lisent que) garde lui aussi sa
      valeur enregistrée tant que la graine vaut 0, `If` compris. Rien de
      nouveau dans le moteur ni dans `.dgo` : la graine, nombre constant,
      entre dans l'état élève, seule trace d'un nouveau tirage. Corpus :
      12 figures ont `UpdateConstruction` et des tirages, aucune encore
      sans perte (autres causes) ; leurs écarts à l'ouverture tombent de
      36 à 2 (ebahgfd4), de 35 à 2 (gvsa5c8q), de 8 à 1 (mjbsjcbp), de 5
      à 0 (qvqpgpbh, wneppahy), de 2 à 1 (tmanuss4), ceux qui restent
      étant antérieurs et sans tirage ; éléments signalés en moins dans
      ebahgfd4, gvsa5c8q, mjbsjcbp, um9gyg9e, zpbaqvsr, dv9yqmqu,
      sy7cy5zh, tmanuss4. **+0 figure** (325), aucune perdue. Moteur
      inchangé, import GeoGebra +2,8 Ko (96,6 Ko).
- [x] **85. Triangle de pente d'une droite donnée par son équation**
      (equation_de_droite, signalée hors corpus). `Slope(d)` d'une droite
      sans point de départ (`y = a x + b`) : le triangle part, comme dans
      GeoGebra, de son intersection avec l'axe des ordonnées, au lieu de
      n'être pas dessiné sans signalement. Moteur inchangé (seul l'import,
      chargé à la demande, change).
- [x] **86. pringles (signalée hors corpus, ajoutée au corpus)** : une
      selle z = x²/a² − y²/a² dans un cylindre. Dans l'import : une
      fonction de x et y cachée (`functionnvar`, aussi dans l'espace) n'est
      plus refusée, ses appels `pr(u, v)` sont écrits en entier dans les
      formules ; `CurveCartesian((x(t), y(t), z(t)), t, a, b)` d'un point ;
      `Intersect(chemin, cylindre, n)`, aussi dans une formule (d'un
      segment : racine n le long du segment, indéfinie hors de lui, relevé
      dans GeoGebra), donc les `Sequence` de segments coupés par un
      cylindre ; l'image d'une `Sequence` par `Rotate`, `Translate`,
      `Dilate` ou `Mirror` (plan xOy dans une formule) est la `Sequence`
      des images ; un polygone de l'espace d'au moins quatre sommets ne se
      montre que s'ils sont coplanaires (indéfini sinon dans GeoGebra) ;
      `IntersectConic` de deux quadriques, ni sphères ni plans, enregistrée
      indéfinie ne construit rien ; une quadrique cachée qui n'est pas
      z = f(x, y) ne dessine rien ; le lieu d'un point de l'espace n'est pas
      dessiné dans la vue plane. Dans le moteur : la surface z = f(x, y)
      (`Surf` de `DGO.md`, d'une quadrique `z = …` ou d'une fonction de x
      et y visible dans l'espace, jamais dans la vue plane), maillée dans la
      boîte de coupe de GeoGebra (qui la borne même inutilisée, de taille
      lue dans la figure), qui cache ce qui est derrière elle ;
      `Intersect(droite, surface)` (`CyI`) ; le lieu d'un point piloté par
      un curseur (`Locus(C, e)`, `Loc`). **+2 figures** (325 → 327 :
      pringles, JUGV6Snm), aucune perdue ; caz8zu6k et ses copies,
      adzmqjyu, aruq33yh, jhquq9sv, kQmvvaUd, rumzymp5 perdent des
      éléments non importés. Moteur 285 372 → 289 041 et 52 534 → 52 766
      octets (**+3,9 Ko** ; les cinq morceaux `engine-*` du lecteur : 353,0 → 356,9 Ko), importeur GeoGebra +0,7 Ko. Écart de dessin
      connu : dans GeoGebra, la grille (segments plus épais) reste visible
      sur le remplissage posé sur la même surface, et les axes derrière une
      surface sont pointillés ; DocGeo dessine les segments dans l'ordre de
      construction et les axes sous les surfaces.
      Lisibilité dans l'éditeur (même jour) : plus de ligne `nom = …`
      (surfaces `g(x, y) = …`, `Intersection(d, g, n)`, `Locus(C, e)`,
      `Bottom(l)`, `Top(l)`) ; `Intersect(Segment(P, Q), s, n)` dans une
      formule s'écrit `meet(P, Q, s, n)` (l3 : 4 Ko → 0,2 Ko) ; une fonction
      de x et y cachée, dans l'espace, est une surface cachée que les
      formules appellent (`J = (x(H), y(H), pr(x(H), y(H)))`) ; un polygone
      de l'espace porte le drapeau `pn` au lieu d'une condition calculée ;
      une condition d'affichage qui n'est qu'une case la lit directement ;
      un objet construit par une commande imbriquée, que GeoGebra ne nomme
      pas, est intégré à la ligne du seul objet qui le reçoit en argument,
      comme l'éditeur écrit une commande imbriquée (pas dans un lieu, une
      image, une formule ni une transformation d'un point-formule, comme
      l'éditeur ; dans une formule depuis l'item 99). pringles : 94 → 59 lignes. Corpus : 2 488 objets intégrés,
      lignes `nom = …` 331 → 268 (figures 120 → 95), aller-retour `.dgo`
      identique sur tout le corpus, aucune figure perdue. Moteur
      356,9 → 357,5 Ko.
- [x] **87. Polyèdres réguliers** : `Tetrahedron`, `Octahedron`,
      `Dodecahedron` et `Icosahedron` de `(A, B, C)` ou `(A, B, plan)`,
      traduits comme `Cube` (sommets, faces puis arêtes, dans l'ordre de
      GeoGebra, l'ordre des arêtes déduit de celui des faces), calculés
      dans le moteur par couches parallèles à la première face (`Tetr`,
      `Octa`, `Dode`, `Icos` de `DGO.md`, note 35), sommets relevés dans
      GeoGebra. Aussi dans l'éditeur, avec leurs outils. **+1 figure**
      (BwwXeKd8, dodécaèdre ouvert en cube et six toits), aucune perdue.
      Moteur 357,5 → 358,5 Ko, importeur GeoGebra +0,2 Ko. Écart connu,
      commun au cube : sur un plan donné par une équation oblique
      (`z = x`), GeoGebra oriente sa normale selon l'écriture de
      l'équation (`z = x` et `x = z` donnent deux côtés opposés), DocGeo
      selon ses trois premiers coins.
- [x] **88. puzzle (signalée hors corpus, ajoutée au corpus)** : dix
      pièces en triangles de Reuleaux, avec une question sur leurs aires et
      leurs périmètres, dont la réponse vient du tableur. Rien ne
      s'importait : chaque pièce part de
      `D + Rotate(C - A, arg(E - D) - arg(B - A))`, et `arg` manquait aux
      fonctions (écrit `atan2`, dans ]-π, π] comme GeoGebra). Aussi : un
      nombre lit un polygone comme son aire (`sect - dep`) ;
      `ContingencyTable` de deux listes de textes (lignes et colonnes
      triées comme des chaînes, totaux, en anglais : GeoGebra écrit
      « Frequency » ou « Effectifs » selon la langue de l'utilisateur) ;
      `CellRange` de cellules textes ; `Max`, `Min` d'une liste (aussi dans
      une `Sequence`, si la liste ne lit pas sa variable) et `IndexOf` ;
      `RemoveUndefined` d'une liste (souvent `Sequence(If(…), …)`) ; une
      liste dans un texte s'écrit comme GeoGebra (`{"C", "H"}`, `{1, 2.5}`) ;
      `Name` d'une expression est sa définition (`CellRange(A1, A11)`
      écrit `A1:A11`) ; un terme d'un texte entre parenthèses est lu même
      écrit avec des crochets. Les quatre textes de réponse et la table
      sont ceux de GeoGebra. **+1 figure** (puzzle), aucune perdue. Moteur
      inchangé, importeur GeoGebra 99,5 → 102,4 Ko.
- [x] **89. Mesures_de_tendance_centrale (signalée hors corpus, ajoutée
      au corpus sous `tendance.ggb`) : statistiques, `BoxPlot` natif,
      lignes `= …` comptées comme échecs** : `Mean`, `Median`, `Q1`, `Q3`,
      `SD` et `SampleSD` deviennent les fonctions de formule `mean`,
      `median`, `q1`, `q3`, `sd` et `sampleSD` d'une liste (moteur,
      `statistic` de `dgp_formula.ts`) : `Moyenne_1 = mean(notes)`. Les
      quartiles de GeoGebra sont les médianes des valeurs sous et au-dessus
      de la médiane, qu'aucune n'inclut, indéfinis pour une seule valeur
      (relevé dans GeoGebra). `BoxPlot(y, s, liste)` est un objet du moteur
      (`box_plot_object`, `.dgo` `Box`, note 36 de `DGO.md`), commande de
      l'éditeur (`BoîteMoustaches`… dans les 12 langues, noms de GeoGebra),
      qu'une formule lit comme sa médiane : `Med_1 = BoxPlot(2, 0.5,
      notes)`. Une première version, commitée, le dessinait par des `List`
      de formules et calculait les statistiques par des expressions cachées
      à script : huit lignes illisibles ou `= …` pour trois objets
      GeoGebra ; elle a conduit à la règle « Aucune ligne `nom = …` » (voir
      « Mesure »). Aussi : un nom de commande se lit quelle que soit sa casse
      (`mean`, vieux fichier), un appel de commande peut avoir un chiffre
      dans son nom (`Q1(…)` n'était pas reconnu) et une plage du tableur
      `A2:A11` est une liste. Le texte qui renvoie au tableur reste sans
      objet (DocGeo n'a pas de vue tableur). **+2 figures** (tendance,
      JAaEteFw), aucune perdue, aucun écart. La mesure compte désormais les
      figures avec des lignes `= …` comme des échecs : **331 → 275 / 459**
      (56 figures, 200 lignes : sommets de patron, `List` de formules, points
      de conique, points de direction, et des échecs d'écriture de
      l'éditeur sur des droites et des angles). Moteur 358,5 → 360,8 Ko
      (+2,3 Ko), importeur GeoGebra 102,4 → 103,3 Ko.
- [x] **90. Lignes `= …` (chantier du 2026-11-17)** : chaque classe
      d'objet sans ligne apprend la sienne, ou l'import passe par un objet
      qui en a une. Les « échecs d'écriture » des droites et des angles
      venaient de points imbriqués sans ligne. Dans l'ordre :
      `DirectionPoint(d, P)` dans l'éditeur (`DirP`, +23) et la bissectrice
      d'un angle importée `Parallel(B, AngleBisector(A, B, C))` ; points
      d'une conique `Center(c)`, `Focus(c, n)`, `Vertex(c, n)`,
      `Directrix(c, n)` (une droite par deux `CnP` intégrés), et
      `Eccentricity` traduit en `eccentricity(c)`, fonction de formule du
      moteur, au lieu de l'abscisse d'un point caché (+10) ; `Integral`,
      `LowerSum`, `UpperSum`, objets du moteur (`integral_object`, `.dgo`
      `Itg`, `LSum`, `USum`, note 37 de `DGO.md`), au lieu d'expressions
      cachées à script et d'une `List` de formules (+7) ;
      `NinePointCenter(A, B, C)` (`TriangleCenter` 5), et un segment ou un
      angle accepté là où l'éditeur attend un nombre, comme dans GeoGebra
      (`Ellipse(F, G, j)`, `Rotation(O, A, α)` d'un polyèdre) (+7) ;
      `NetVertex(A, f, O, E, C, Q, …)` pour les sommets d'un patron (+4) ;
      les listes de points en `Sequence`, le polygone d'une liste en
      `Polygon(L)` (commande DGP `PolygonList`), celui d'une liste écrite
      `{(…), …}` en polygone de points intégrés (+2, dont Sa2y6MrH, qui
      reste fausse). **275 → 328 / 459**, aucune figure perdue, aucun
      écart nouveau ; lignes `= …` 200 → 3. Moteur 360,8 → 362,8 Ko
      (+2,0 Ko), éditeur +1,6 Ko, importeur GeoGebra 103,3 → 102,9 Ko.
- [x] **91. Dernières lignes `= …`** : `IterationList(f, z, s, n)`,
      objet du moteur (`iteration_list_object`, `.dgo` `ItL`, note 38 de
      `DGO.md`) et commande de l'éditeur (`ItérationListe`… noms de
      GeoGebra), au lieu d'une expression cachée à script et d'une `List` ;
      la section d'une pyramide par ses arêtes écrite `Section(p, A1, B1,
      …)` ; `Dilation(objet, k)` de centre l'origine. Hors corpus, les
      côtés d'un polygone régulier d'un curseur s'écrivent `Côté(p, k)`
      (septPersonnes de `tests/ggb`, qui plantait l'outil d'éditabilité).
      **328 → 331 / 459** (sJ4zUfbe, dgghxcgd, pa6q3mgr, qui reste fausse
      pour ses légendes), aucune figure perdue, aucun écart nouveau ; plus
      aucune ligne `= …`. Moteur 362,8 → 363,6 Ko (+0,8 Ko), éditeur
      +1,4 Ko, importeur GeoGebra 102,9 → 102,8 Ko.
- [x] **92. dandelin01 (signalée hors corpus, ajoutée au corpus) :
      foyers d'une section de cône** : la section d'un cylindre ou d'un
      cône par un plan (`cylinder_section_object`) calcule l'équation de
      la conique entière où le plan coupe la surface prolongée, dans un
      repère de son plan (premier axe : x projeté, ou y), comme GeoGebra,
      dont `Focus`, `Vertex`, `Center` et `Directrix` donnent les points de
      cette conique et pas seulement de l'arc. `ConicPoint` (`CnP`) prend
      donc une section : `Foyer(g, 1)` dans l'éditeur (paramètre `focal`),
      sans balise `.dgo` nouvelle. GeoGebra garde l'orientation précédente
      des axes d'une conique : l'import échange F1 et F2 (V1 et V2, V3 et
      V4) quand la position enregistrée est celle de l'autre point
      (`settleTargets`). Aussi : `abs` d'un vecteur de l'espace, traduit
      en `mod`, donne sa longueur (indéfini jusqu'ici). `Eccentricity`
      d'une section reste non traduite (une formule ne lit pas une
      section). **+1 figure** (dandelin01), **332 / 460**, aucune perdue,
      aucun écart. Moteur +0,4 Ko, importeur GeoGebra 102,8 → 103,0 Ko.
- [x] **93. Calcul formel par Giac (étape 4 de `CAS.md`, branche
      `cas`)** : `Derivative(f)`, `Derivative(f, n)`, `Derivative(f, x)`
      deviennent `f'(x) = Derivative(f)`, calculée par Giac, et la dérivée
      symbolique de DocGeo (`dgp_derivative.ts`) en attendant sa réponse ou
      sans lui, au lieu de la différence centrée de l'item 11 (fausse au
      bord du domaine : `a = f'(0)` d'hx9namvf, f définie pour x ≥ 0,
      valait `?` ; elle vaut −1 comme dans GeoGebra). `Integral(f)` et
      `Integral(f, x)` (primitive), en commande ou dans une formule
      (`p(x) = Integral[h(x)] + f(0)`), deviennent la commande `Integral`
      de DocGeo ; `Integral(f, a, b)` reste l'intégrale numérique. Les
      commandes `Factor`, `IFactor`, `Expand`, `Simplify`, `Solve`,
      `CSolve` d'une formule passent telles quelles. Les lignes du mode
      symbolique de la Suite GeoGebra (`element type="symbolic"`) sont des
      expressions cachées (son graphique ne les dessine pas), une formule
      qui n'est pas déjà une commande étant simplifiée
      (`Simplify(sqrt(12) - sqrt(3))`, réponse `√3`). Au passage, Giac lit
      `abs`, que l'import écrit `mod`. **+0 figure** (332 / 460) : hx9namvf
      attend aussi `Polynomial({B, C, D})` ; zxmurptj (3 → 1 élément non
      importé) attend une variable libre (`IFactor(a^2 - 5)`, `a` n'étant
      pas un objet : question de `CAS.md`) ; eMeHGDxk attend `FitPoly`,
      yy9v3pxp l'écriture d'une fonction dans un texte (`"f'(x) = " + f'`,
      item 1 des leviers), aruq33yh les fonctions de trois variables.
      Moteur +0,7 Ko, importeur GeoGebra 103,0 → 103,6 Ko.
- [x] **94. Vue CAS de GeoGebra (étape 7 de `CAS.md`, branche `cas`)** :
      les cellules (`cascell`), jusqu'ici ignorées sans être signalées,
      deviennent les lignes d'une vue CAS de DocGeo quand la fenêtre de
      GeoGebra la montre (vue `8`), à sa place (à gauche si elle est à
      gauche ou au-dessus du graphique) et à sa largeur (au plus la
      moitié de la fenêtre). Une cellule de texte est une ligne `"…"` ;
      une cellule est lue depuis son `eval` (sans `Evaluate`), sa
      définition `nom := …` ou `f(x) := …` depuis sa saisie, le mode
      « garder la saisie » en `KeepInput(…)`, le mode numérique en
      `Numeric(…)`, `$n` renuméroté ; les lettres qui ne sont pas des
      objets restent des variables libres, et une cellule peut appeler
      une fonction définie par une cellule précédente. Une cellule qui
      emploie une commande que DocGeo n'a pas (`Sum` symbolique, `Limit`,
      `Integral(f, z, a, b)`…) est signalée (`cascell …`). Une vue CAS
      cachée n'est pas importée (rumzymp5 : ses cellules n'y définissent
      que des fonctions dont les jumeaux sont dans la construction). Une
      ligne `symbolic` de la Suite qui lit une variable libre
      (`IFactor(a^2 - 5)`) devient aussi une ligne d'une vue CAS, à la
      place de la vue Algèbre si elle est montrée. **+1 figure**
      (zxmurptj, 333 / 460), aucune perdue ; ksughxrj importe 5 cellules
      sur 10 (les 5 autres : `Sum`, `Limit`, intégrale définie) et attend
      d'autres éléments. Moteur +50 octets, importeur GeoGebra 103,6 →
      105,4 Ko.
- [x] **95. Commandes des cellules réelles (étape 9 de `CAS.md`,
      branche `cas`)** : `Sum(e, k, a, b)` (calculée par Giac, k lié),
      `Limit`, `Integral` entre deux bornes dans une formule, et
      `TaylorPolynomial` (commande et formule) passent par Giac. Dans une
      cellule, l'indice d'une somme ou la variable d'une limite est une
      variable libre. Les lignes `symbolic` de la Suite vont toutes dans
      la vue CAS quand la vue Algèbre est montrée, à sa place : une ligne
      sans nom (étiquette `¥¦§¨©ª` de GeoGebra) n'y est qu'une ligne, une
      ligne nommée y est `nom := …` et reste aussi un objet de la figure.
      ksughxrj importe 9 cellules sur 10 (la dixième lit la fonction `az`,
      non importée) et attend toujours `Prism` dans une `Sequence`. Le nom
      d'un objet auxiliaire (condition d'affichage `d ≠ 0`…) évite
      désormais les mots des cellules et des lignes `symbolic` : il
      prenait `a` et `b`, lus là comme variable libre et fonction de
      cellule, d'où des réponses nulles dans ksughxrj.
      **+0 figure** (333 / 460). Moteur +1,1 Ko, importeur GeoGebra
      105,4 → 106,2 Ko.
- [x] **96. `LocusEquation` et `Envelope` par Giac (étape 10 de
      `CAS.md`, branche `cas`)** : `LocusEquation(P, M)` (P point, M sur
      objet) et `Envelope(d, M)` deviennent une courbe algébrique (`LocE`
      de `DGO.md`), la courbe entière que Giac trouve par élimination,
      comme GeoGebra ; sans Giac, le lieu balayé de l'item 43. Les
      `implicitpoly` du corpus (7 figures, toutes une section plane d'un
      cône) restent hors de portée : courbes de l'espace. **+0 figure**
      (aucune n'emploie ces commandes, étude de l'étape 8). Importeur
      GeoGebra 106,2 → 106,3 Ko.
- [x] **97. `Prove` et les prédicats (étape 11 de `CAS.md`, branche
      `cas`)** : un booléen `AreCollinear`, `AreParallel`,
      `ArePerpendicular`, `AreConcyclic`, `AreConcurrent`, `AreEqual` (des
      objets nommés), ou `Prove` de l'un d'eux, devient une case à cocher
      de cette formule, comme les autres booléens dépendants ; `Prove` est
      décidé par Giac. **+0 figure** (aucune n'emploie ces commandes,
      étude de l'étape 8 ; corpus non remesuré). Importeur GeoGebra
      106,3 → 106,9 Ko.
- [x] **98. Courbes paramétrées (étape 4 de `PARAMETRIQUES.md`)** :
      `CurveCartesian`, du plan ou de l'espace, de coordonnées ou d'un
      point (`CurveCartesian(A + u (B - A), u, 0, 1)`), devient la courbe
      paramétrée du moteur (`PCur`, commande DGP `ParametricCurve`), sans
      plus de fonction ni de point cachés, sa variable gardée. `Point(c)`
      prend le paramètre que GeoGebra enregistre (`curveParam`), sûr en un
      point double ; `Tangent(P, c)`, `Intersect` avec une droite, un
      cercle, une conique, une fonction, un lieu ou une autre courbe,
      `Mirror(c, cercle)` et l'appel `c(2)` (formule, ou argument :
      `Segment(A, c(1))`) sont traduits. **+0 figure** (333 / 460), aucune
      perdue, aucune ligne `= …` : VytdxwXH n'a plus d'écart (son point M
      sur une courbe et deux points qui en dépendent), asKZaARp gagne
      `Intersect(t, a_1)`, byznkvu2 le polygone sur `a(n)` et `b(n)` ;
      pringles inchangée. Restent : `Sequence` de courbes et `Translate`
      d'une courbe (VytdxwXH), `Surface` paramétrée (byznkvu2), `Point(c,
      t)`, absent du corpus. npEHF4Pz tire ses nombres au hasard : ses
      écarts changent à chaque mesure. Importeur GeoGebra 106,9 →
      107,1 Ko.
- [x] **99. Commandes imbriquées dans les formules** (2026-12-09) :
      l'éditeur lit une commande appelée dans une formule
      (`E = C + 1/2*Vecteur(A, B)`, voir `EDITOR.md`, « Objets écrits dans
      une définition ») ; `embedNested` (`ggb_importer.ts`) intègre donc
      aussi un objet construit par une commande imbriquée à la seule
      formule de son seul objet qui le lit, même plusieurs fois (l'éditeur
      donne un seul objet aux appels écrits de même). Pas dans une formule
      qu'il lit autrement (texte, région, surface, courbe paramétrée,
      suite, liste, équation), ni un objet qu'il n'y écrit pas par une
      commande (équation, liste, point écrit par ses coordonnées). Ainsi
      `Slope(f)` s'écrit
      `m = (y(DirectionPoint(f, FixedPoint(0, 0))/d(DirectionPoint(f, …`
      sans ligne auxiliaire. **+0 figure** (333 / 460), aucune perdue,
      aucune ligne `= …` ; 255 objets intégrés de plus dans 23 figures
      (corpus et `tests/ggb`, dont 200 dans `fractales/mandel.ggb`) ;
      chaque ligne touchée, relue, redonne la même ligne et la même valeur
      (`tools/editability`). Importeur GeoGebra 107,8 → 108,3 Ko (+0,17 Ko
      en gzip) ; moteur inchangé.
- [x] **100. Surfaces paramétrées** (2026-12-15, `PARAMETRIQUES.md`,
      « Surfaces paramétrées ») : `Surface(x(u, v), y(u, v), z(u, v), u,
      a, b, v, c, d)` et sa forme `Surface((x, y, z), u, a, b, v, c, d)`
      deviennent une `PSurf` (commande DGP `ParametricSurface`), écrite
      `s = Surface(…)` dans l'éditeur, son maillage large de l'épaisseur
      GeoGebra, comme z = f(x, y). **+1 figure** (334 / 460 : byznkvu2),
      aucune perdue, aucune ligne `= …` ; d2tvhp8c importe sa surface mais
      garde d'autres éléments non importés (`Circle` d'axe, `Rotate`
      autour d'une droite, `CircumcircleArc`) ; qadwqvu8 (`Surface(f, n,
      xAxis)`, révolution) reste à faire. Moteur 486,6 → 490,1 Ko,
      importeur GeoGebra 108,4 → 108,9 Ko.
