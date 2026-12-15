# Courbes paramétrées — mémo de chantier

Ouvert le 2026-11-22. Étapes 0 et 1 faites. Décisions de l'auteur prises le
même jour (« Décisions de l'auteur »).

Objectif : un objet **courbe paramétrée** t ↦ (x(t), y(t)) dans le plan,
t ↦ (x(t), y(t), z(t)) dans l'espace, t parcourant [a, b], avec sa
commande et son outil dans l'éditeur, et les imports DGPad et GeoGebra qui
y mènent.

## Ce que l'auteur fait

1. Dire « lis PARAMETRIQUES.md et fais ce qu'il dit » dans une session
   ouverte sur `docgeo_MAIN`.
2. Trancher les questions qu'une étape soulève : la session les pose, puis
   reporte les réponses dans ce mémo.
3. Demander les commits quand une étape est acceptée.

## Mode d'emploi de ce mémo

Une session qui reçoit « lis PARAMETRIQUES.md et fais ce qu'il dit » :

1. lit les documents de « À lire avant de coder » ;
2. fait la **première étape non cochée** de « Étapes », et seulement
   celle-là, sauf si l'auteur demande d'enchaîner ;
3. pose ses questions à l'auteur **avant** de coder quand un choix de
   conception n'est pas tranché ici (une étape en signale certains) ;
4. à la fin de l'étape : tests (`npm run test`), `npx tsc --noEmit`,
   poids mesuré par `npm run build` (le build va dans
   `doctools_MAIN/public/apps/docgeo`, comme d'habitude sur `master`),
   essai dans le navigateur du lecteur et de l'éditeur construits (voir la
   mémoire « Bundle module order ») ;
5. coche l'étape ici, avec la date, ce qui a été fait, ce qui reste, le
   poids avant/après du moteur, du lecteur et de l'éditeur ;
6. ne committe pas sans demande (commits en anglais, sur `master`) ;
7. ne touche pas au manuel (`public/tutorials/`) ni à `npm run manual`
   avant que l'auteur le dise : noter dans l'étape « Manuel » ce qu'il
   faudra couvrir.

Le chantier se fait directement dans `docgeo_MAIN`, sur `master` : il est
court et chaque étape laisse DocGeo dans un état livrable.

## Décisions de l'auteur (2026-11-22)

- **Nouvelle balise `.dgo`**, sans changer `Cur` (y = f(x)) : un lecteur
  plus ancien signale ainsi un objet inconnu au lieu de tracer une fausse
  courbe sans rien dire (`DGO.md`, « Règles d'évolution », règle 2).
  Nom proposé : `PCur` (`Par` est déjà la parallèle).
- **La 3D dès la première étape.**
- **L'outil de la palette et la commande en même temps**, dans la même
  étape.

## À lire avant de coder

- `AGENTS.md` (règles de code, « Quand une figure passe » : chaque objet
  s'écrit en une ligne, aucun objet auxiliaire sans ligne dans un import).
- `DGO.md` : « Objets » (tableau des types, notes 2 — paramètre d'un point
  sur objet —, 23 — bornes de `Cur` — et le paragraphe des intersections
  avec une courbe ou un lieu), « Styles `st` » (style par défaut de `Loc`
  et `Cur`), « Règles d'évolution ».
- `EDITOR.md` : « Un catalogue de commandes unique », « Langage
  textuel », « Langues », « Palette d'outils », « Menu des outils »
  (famille « Contrôles » pour un outil qui crée un objet d'un clic),
  « Mesure de l'éditabilité ».
- `GGB_IMPORT.md` : « Mesure », « Méthode et prochaines étapes », et les
  items qui citent `CurveCartesian` (lieu actuel, version de l'espace dans
  l'item 86 « pringles »).
- `TRANSFORMATIONS.md` (étape 5).
- Code : `src/objects/curve_object.ts` (traceur adaptatif à reprendre),
  `src/objects/locus_object.ts`, `src/dgo.ts` (lecture et écriture des
  types, `Cur`, `Tan`, `TanX`, `On`), `src/import/dgp_commands.ts`
  (commande `Curvus`), `src/import/ggb_translate.ts` (`CurveCartesian`),
  `src/editor/catalog.ts`, `src/editor/figure.ts` (écriture de la ligne
  d'une `Cur`), `src/editor/tools.ts` (familles de la palette),
  `src/editor/construction_icons.ts`, `src/editor/lang/*.ts`.

## État au 2026-11-22

- **Moteur** : `curve_object` (`Cur`) ne trace que y = f(x), de variable
  `x`, sur la partie visible de l'axe (bornes `min`, `max` facultatives).
  Son traceur est adaptatif : il resserre l'échantillonnage tant que deux
  échantillons sont à plus de 1 px à l'écran, et détecte les sauts (pas de
  trait vertical aux discontinuités). Il échantillonne dans `project()`,
  puisque son domaine est la fenêtre.
- **Import GeoGebra** : `CurveCartesian(x(t), y(t), t, a, b)` (et ses
  formes de l'espace) est traduit en **lieu** (`ggb_translate.ts`,
  `CurveCartesian`) : une fonction `0` cachée sur [a, b], un point caché
  sur elle dont l'abscisse tient lieu de t, le point `[x(t), y(t)]`, puis
  le lieu de ce point. Figures du corpus qui en contiennent :
  `tools/ggb_corpus/corpus/VytdxwXH.ggb`, `asKZaARp.ggb`, `byznkvu2.ggb`,
  `pringles.ggb`.
- **Import DGPad** : la commande `Curvus` (`dgp_commands.ts`) crée toujours
  une `Cur` : une formule vectorielle n'y est pas tracée (échec non
  signalé), et une formule en `t` est sans doute refusée (référence
  inconnue). Aucune figure de `tests/dgp` n'a de courbe paramétrée.
- **Éditeur** : une `Cur` s'écrit `f(x) = …` ou `f(x) = …, (a ≤ x ≤ b)`
  (`figure.ts`). Aucun outil de la palette ne crée de courbe ; aucune
  commande de courbe paramétrée.

### Ce que fait DGPad (référence)

`doctools_MAIN/public/apps/dgpad/scripts/Main.js`, `CurvusObject` (vers la
ligne 15801), et `NotPacked/Sandbox/Interpreter.js` (commandes `Curvus`,
`CartesianFunction`, `ParametricFunction`, toutes vers `CurvusObject`) :

- même objet que la fonction : si l'expression rend un tableau
  (`E1.isArray()`), la courbe est paramétrée (`computeParametric`) ;
- la variable est la première de `x`, `y`, `z`, `t` présente dans la
  formule (`vnames` de `Expression`, vers la ligne 23170) : on écrit
  `[cos(t), sin(t)]` ou `[cos(x), sin(x)]` ;
- le paramètre va de `min` à `max`, **0 et 1 par défaut** ;
- 1000 échantillons fixes reliés par des segments, plan seulement ;
- enregistrée `Curvus("c", "min", "max", "[…, …]")`.

## Conception

- **Un traceur, deux objets.** La courbe paramétrée est un nouvel objet du
  moteur (`PCur`), mais son traceur est celui de `curve_object`, mis en
  commun : y = f(x) n'est que t ↦ (t, f(t)) sur le domaine visible. Ne pas
  dupliquer l'affinage ni la détection des sauts. Pour `PCur`, le domaine
  est [a, b], indépendant de la fenêtre ; l'affinage dépend seulement de
  l'échelle de la vue (écart à l'écran), en 2D comme en 3D (projection).
- **Formule** : une formule de `t` (et d'autres objets) qui rend un couple
  dans le plan, un triplet dans l'espace — les formules savent déjà rendre
  des points et des vecteurs. Bornes `a` et `b` : nombre ou formule
  d'autres objets, comme les bornes de `Cur` (note 23 de `DGO.md`), mais
  **obligatoires**.
- **`.dgo`** : `PCur`, paramètres `[formule, a, b]` ; style par défaut celui
  de `Cur` ; nouvelle ligne du tableau des types, note propre et ligne des
  styles dans `DGO.md`. Purement additif.
- **Ce qui vaut pour `Cur` vaut pour `PCur`**, dès l'étape 1 :
  - point sur la courbe (`On`), de paramètre t, glissable ;
  - intersections avec une droite, un cercle, une courbe, un lieu (comme
    `Cur` et `Loc`, `DGO.md`) ;
  - tangente en un point (`Tan`), par la dérivée en t
    (`tests/unit/dgp_derivative.test.ts` montre la dérivation existante) ;
  - lieu d'un point qui en dépend, image par une transformation (étape 5).
  Ce qui n'a pas de sens pour une courbe paramétrée (intégrale, sommes,
  `TanX` d'abscisse) reste réservé à `Cur`.
- **Poids** : moteur visé ≤ +2 Ko, jamais plus de +4 Ko sans accord de
  l'auteur ; l'importeur et l'éditeur, chargés à la demande, ne comptent
  pas dans ce budget mais sont mesurés.

## Étapes

- [x] **0. Préparation.** Ajouter à `AGENTS.md`, à la suite des autres
      chantiers, l'exception : « les courbes paramétrées, décrites dans
      `PARAMETRIQUES.md`, sont un chantier ouvert : leur calcul et leur
      lecture vont dans le moteur, léger, poids mesuré ; leur création
      (commande et outil) relève de l'éditeur. Lire ce mémo avant d'y
      toucher. » Mesurer et noter ici le poids de départ (moteur, lecteur,
      éditeur).

- [x] **1. Moteur et format `.dgo`.** (2026-11-24, voir « Avancement »)
      - Traceur de `curve_object` mis en commun ; objet `PCur` (fichier
        `src/objects/parametric_curve_object.ts` ou variante de
        `curve_object`, au plus léger), 2D et 3D.
      - Lecture et écriture dans `src/dgo.ts` ; `DGO.md` mis à jour.
      - Point sur objet, intersections, tangente (voir « Conception »).
      - Tests unitaires : tracé d'un cercle (cos t, sin t) sur [0, 2π]
        fermé, d'une courbe à rebroussement (astroïde) sans trou ni trait
        parasite, d'une hélice en 3D ; aller-retour `.dgo`.
      - Figure `.dgo` de test dans `tests/` (cercle, astroïde, Lissajous
        animée par un curseur, hélice en 3D).

- [x] **2. Éditeur : commande et outil ensemble.** (2026-11-24, voir « Avancement »)
      - Commande sur le modèle de GeoGebra : `Curve` en anglais, `Courbe`
        en français, noms dans les 12 langues (`src/editor/lang/`, en
        reprenant le nom GeoGebra de chaque langue quand il existe).
        Une seule forme écrite par l'éditeur, proposée :
        `c = Courbe((cos(t), sin(t)), t, 0, 2π)` dans le plan,
        `c = Courbe((cos(t), sin(t), t/5), t, 0, 4π)` dans l'espace ;
        en polaires, `c = Courbe((1 + cos(t); t), t, 0, 2π)`, comme le
        point `(r; θ)` (demandé le 2026-11-24, `LIEUX.md` étape 5) ; la
        lecture accepte aussi `Courbe(x(t), y(t), t, a, b)`. La variable
        n'est pas forcément `t` : le nom saisi est gardé (décision du
        2026-11-24), donc écrit dans le `.dgo` (paramètre de plus de `PCur`,
        absent pour `t`, format pas encore diffusé).
      - **Unité** (2026-11-24) : `cos(t)` lit l'unité d'angle de la figure ;
        les bornes par défaut de l'outil la suivent (0 à 360, ou 0 à 2π),
        comme un curseur angle. Pas d'argument `RAD`, ni maintenant ni plus
        tard (décision de l'auteur).
      - **Outil** (2026-11-24) : courbe par défaut centrée sur le point
        cliqué.
      - Ligne ↔ objet : aller-retour vérifié dans
        `tests/unit/editor_text.test.ts` (aucune ligne `nom = …`).
      - **Outil de la palette** — comportement à faire valider par
        l'auteur **avant de coder**. Proposition : famille « Formes », à
        côté de « Lieu » ; un clic dans le vide crée une courbe par défaut
        (cercle unité en 2D, hélice en 3D, centrée sur le point cliqué
        ou non) puis ouvre l'édition de sa ligne ou ses propriétés
        (comme `placeControl` pour les contrôles), pour en changer la
        formule et les bornes. Icône dans `construction_icons.ts` (elle
        sert aussi au manuel).
      - Ce que l'éditeur ne connaît que par `curve_object` et doit
        accepter d'une courbe paramétrée (classe commune
        `plotted_object`) : `catalog.ts` (`kindOf`, `intersectable`,
        `graph` pour la tangente seulement, `readable`), `pick.ts`,
        `magnets.ts`, `tools.ts` (`clickable`). Vérifier que `M = …`,
        `d = …` et les intersections de `tests/dgo/courbes_parametriques.dgo`
        et `helice.dgo` s'écrivent toutes en une ligne.
      - Filtre « Courbes, lieux, listes » de la liste des objets :
        la courbe paramétrée y figure.
      - `EDITOR.md` mis à jour (section propre + « Avancement »).

- [x] **3. Import DGPad.** (2026-11-24, voir « Avancement »)
      - `Curvus` (et `ParametricFunction`, `CartesianFunction` s'ils
        apparaissent dans des `.dgp`) : formule qui rend un tableau →
        `PCur` ; variable : la première de `x`, `y`, `z`, `t` présente,
        comme DGPad, renommée selon la décision de l'étape 2 ; bornes
        absentes → 0 et 1.
      - Écrire une figure `tests/dgp/…/parametrique.dgp` (format texte,
        voir les autres figures) et la vérifier contre DGPad servi en
        local.
      - Vérifier que la figure passe (`AGENTS.md`) : objet sur une ligne.

- [x] **4. Import GeoGebra.** (2026-11-24, voir « Avancement »)
      - `CurveCartesian` (plan et espace) → `PCur`, sans plus de fonction
        ni de point cachés ; `Point(c, t)`, `Tangent`, `Intersect` sur
        une telle courbe si le corpus en a.
      - Mesurer sur le corpus (`tools/ggb_corpus`, voir `GGB_IMPORT.md`
        « Mesure ») : les quatre figures citées plus haut, gain et
        régressions ; nouvel item dans `GGB_IMPORT.md` avec gain, taille
        du build.

- [x] **5. Transformations.** (2026-11-24, voir « Avancement ») L'image d'une `PCur` par une isométrie,
      une homothétie, une similitude ou une inversion est une `PCur`
      exacte (formule composée), au lieu d'un lieu. **À proposer à
      l'auteur** : faire de même pour l'image d'une `Cur` (y = f(x)), qui
      n'est en général plus une fonction (`TRANSFORMATIONS.md`, « Image
      d'une conique, d'une courbe de fonction »). Mettre à jour
      `TRANSFORMATIONS.md`.

- [x] **6. Manuel** (2026-11-24, voir « Avancement ») — seulement quand l'auteur le dit. À couvrir : la
      commande dans `commandes.html` (12 langues), l'outil dans la page de
      la palette, une capture (`tools/manual/shots.mjs`), puis
      `npm run manual`.

## Avancement

**Étape 0 — 2026-11-24.** Exception ajoutée à `AGENTS.md`. Poids de départ
(`npm run build` sur `9a8f7404`, octets non compressés) :
- moteur (somme des `engine-*.js`) : **396 519** ;
- lecteur (`main-*` d'`index.html`) : **16 346** ;
- éditeur (`main-*` d'`editor.html`) : **346 180** ;
- à la demande : `ggb_importer-*` 106 877, `dgp_importer-*` 4 771,
  `import-*` 50 206 (deux fichiers), `locus_equation-*` 6 446.

Navigateur 1628 sur 1628 (`--no-file-parallelism`), unitaires 310 sur 310,
`tsc` ; lecteur et éditeur construits s'ouvrent sans erreur. Aucun code
changé.

**Étape 1 — 2026-11-24.**
- `plotted_object` (`src/objects/curve_object.ts`), classe commune à `Cur` et
  `PCur` (`src/objects/parametric_curve_object.ts`) : formule, bornes, traceur,
  point le plus proche, dérivée, nom, dessin. Le traceur ajoute maintenant des
  échantillons là où la courbe plie ou saute (au plus 128 bissections entre
  deux échantillons voisins) : un cercle reste lisse à tout zoom, une courbe va
  jusqu'au bord de ce qui est défini. `Cur` en profite. Un échantillon sur le
  segment se juge désormais par son écart au segment.
- `PCur` : `[formule, a, b]`, variable `t`, 1000 échantillons de base, 2D et 3D ;
  `DGO.md` mis à jour (note 40).
- Point sur la courbe (paramètre t, glissable), aimantation, tangente (en P sur
  la courbe, sinon au point le plus proche), lieu et enveloppe menés par un de
  ses points, appel par son nom (`c(2)`), intersections avec droite, cercle,
  conique, courbe, lieu et courbe paramétrée : exactes, sauf avec un lieu (par sa
  ligne brisée) ; dans l'espace, vraies rencontres seulement ; un point de
  fermeture ou un point double compte une fois.
- Un point qui mène un lieu sur une `Cur` reçoit maintenant son abscisse, et
  non plus seulement ses coordonnées (une tangente en ce point suit donc).
- Limites : pas de tangente à un point de rebroussement (vitesse nulle) ; un
  contact sans traversée n'est pas une intersection, comme pour `Cur` ; pas
  d'image par une transformation (étape 5).
- Coût du tracé d'une `Cur` (fenêtre 1400 × 900) : `x^2` 0,34 → 0,47 ms, `tan(x)`
  0,5 → 1,9 ms, `floor(10x)` 1,5 → 5,4 ms, `tan(40x)` 3 → 39 ms.
- Poids (octets non compressés) : moteur 396 519 → **399 670** (+3 151, au-dessus
  des 2 Ko visés, sous les 4 Ko) ; lecteur 16 346 → **16 345** ; éditeur
  346 180 → **346 178**.
- Navigateur 1642 sur 1642 (14 nouveaux, `tests/browser/parametric_curves.test.ts`),
  unitaires 310 sur 310, `tsc` ; figures `tests/dgo/courbes_parametriques.dgo` et
  `tests/dgo/helice.dgo` ouvertes sans erreur dans le lecteur et l'éditeur
  construits. Dans l'éditeur, leurs courbes sont encore des lignes `nom = …`
  jusqu'à l'étape 2 : ne pas diffuser de figure avec `PCur` avant elle.

**Étapes 2 à 6 — 2026-11-24**, enchaînées à la demande de l'auteur, absent :
les choix qui attendaient sa validation suivent la proposition de ce mémo.
Réponses de l'auteur le même jour :
- outil : une lemniscate plutôt qu'un cercle, qui « tranche » mieux :
  `(2cos(t), sin(2t))`, d'environ 75 pixels de demi-largeur, arrondis à un
  chiffre, son point double à l'endroit cliqué ; cliquée sur un point, elle
  le suit ; une hélice dans l'espace ; les propriétés s'ouvrent, où la
  définition se change ;
- noms de la commande : le mot « courbe » de chaque langue, validé
  (`EDITOR.md`, « Langues », interdit de reprendre les traductions de
  GeoGebra) ;
- image exacte d'une `Cur` : pas pour l'instant (`TRANSFORMATIONS.md`,
  « Questions ouvertes »).

**Étape 2.** `PCur` prend un quatrième paramètre, sa variable, absent pour
`t`. `Courbe((x, y), t, a, b)`, trois coordonnées, polaires, formule de
point, forme `Courbe(x, y, t, a, b)` ; objet imbriqué ; si un objet lu prend
le nom de la variable, la ligne la renomme (`t1`). Point, aimant,
intersections, tangente (`plotted`), lecture par les formules, filtres. Les
objets des deux figures `tests/dgo` s'écrivent tous en une ligne. Outil à
côté de « Lieu ».

**Étape 3.** `Curvus` dont la formule rend un point → `PCur`, variable gardée
(première de x, y, z, t), bornes 0 et 1 par défaut. La nature est lue dans la
formule (tableau, point nommé, fonction appelée), la figure n'étant pas
encore calculée. Un point posé dessus y a pour paramètre le rang d'un des
1000 échantillons : converti en t. Trouvé en chemin : `y = f(t)` (ou y, z),
refusé jusqu'ici, devient une fonction de x. Figure
`tests/dgp/parametrique.dgp`, comparée à DGPad servi en local : mêmes
courbes, même point. `ParametricFunction` et `CartesianFunction` n'existent
dans aucun `.dgp` : DGPad enregistre `Curvus`.

**Étape 4.** `GGB_IMPORT.md`, item 98 : 333 / 460, aucune figure gagnée ni
perdue, VytdxwXH sans écart, deux éléments gagnés. pringles et byznkvu2
regardées ; la vue 3D de GeoGebra ne s'ouvre pas dans l'outil de comparaison.

**Étape 5.** `image_curve_object` : image exacte d'une `PCur` par toutes les
transformations, inversion et macros comprises, dans l'espace aussi
(`TRANSFORMATIONS.md`). Sa tangente est calculée par différences.

**Étape 6.** `commandes.html` et `menu-outils.html` dans les 12 langues,
capture `courbe.webp`, icônes et `palette.webp` régénérées, contrôle passé.
Les autres captures ne sont pas refaites. Traductions non relues par un
locuteur.

Poids (octets non compressés), depuis l'étape 1 : moteur 399 670 →
**400 361** (+691 ; tout le chantier **+3 842**, sous les 4 Ko) ; lecteur
16 345 → **16 345** ; éditeur 346 178 → **347 774** ; à la demande :
`import-*` 50 206 → 51 387, `ggb_importer-*` 106 879 → 107 088.

Navigateur 1655 sur 1655 (`--no-file-parallelism`), unitaires 310 sur 310,
`tsc` ; aller-retour des lignes dans `tests/browser/parametric_lines.test.ts`
(il faut le moteur, donc pas dans `editor_text`). Pages construites : `.dgo`,
`.dgp` et `.ggb` ouverts sans erreur dans le lecteur et l'éditeur, outil
essayé dans le plan et dans l'espace. Rien n'est committé.

## Surfaces paramétrées (2026-12-15, hors étapes)

Demandées par l'auteur après le dessin WebGL des surfaces z = f(x, y).
`parametric_surface_object` (`PSurf`, note 45 de `DGO.md`) : (u, v) ↦ point
de l'espace, sur un maillage régulier en u et v, dessiné par le même
WebGL que les surfaces z = f(x, y) (`surface_gl.ts`, un canvas par vue,
les lignes du maillage suivant les paramètres), sinon en SVG. Les deux
classes partagent `meshed_surface` (`surface_object.ts`) : rendu, SVG,
ce qu'elles cachent.

- Éditeur : `s = Surface((x, y, z), u, a, b, v, c, d)`, dans l'espace
  seulement ; lue aussi `Surface(x, y, z, u, a, b, v, c, d)`, variables
  gardées. Nom de la commande : le mot « surface » des messages de chaque
  langue (`Fläche`, `पृष्ठ`, `曲面`…). Aucun outil de la palette, comme
  pour z = f(x, y). Aller-retour dans
  `tests/browser/parametric_surface.test.ts`.
- Import GeoGebra : `Surface(x, y, z, u, a, b, v, c, d)` et sa forme de
  point, commande DGP `ParametricSurface` (`GGB_IMPORT.md`, item 100).
  La surface de révolution `Surface(f, angle, axe)` reste non importée.
- Point sur la surface (même jour, à la demande de l'auteur) :
  `P = Point(s, u, v)`, posé par l'outil Point (point de la grille 41 × 41
  le plus proche, puis affiné pour tomber sous le pointeur), glissé par
  Levenberg–Marquardt à l'écran depuis ses paramètres. Il ne mène pas de
  lieu. Tests dans `tests/browser/parametric_surface.test.ts`. Moteur
  490 117 → 491 648 (+1 531) : les surfaces paramétrées font en tout
  **+5 089**, au-delà des 4 Ko, dépassement accepté par l'auteur le
  2026-12-15.
- Intersection avec une droite (même jour, à la demande de l'auteur) :
  `I = Intersection(d, s, k)`, k-ième point le long de la droite, k ≥ 1
  (`CyI`, `DGO.md` note 4), trouvé sur un maillage de 48 × 48 cases puis
  affiné par Newton ; l'outil Intersection propose les quatre premiers
  (deux pour z = f(x, y), que l'outil ne proposait pas jusque-là). La
  ligne cachée d'une droite derrière une surface maillée (non convexe)
  est cherchée sur 64 échantillons. Moteur 491 648 → 492 895 (+1 247).
- Reste : intersection avec une courbe ou un plan, appel `s(u, v)`.
- **Manuel** (2026-12-15, a83c43fc) : la commande `Surface`, `Point(s, u, v)`
  et `Intersection(d, g, n)` dans `commandes.html`, un paragraphe dans
  `saisie.html#surfaces`, l'outil Intersection dans `3d.html`, 12 langues.

Poids : moteur 486 559 → **490 117** (+3 558, sous les 4 Ko), éditeur
`main-*` 379 915 → 380 752, `ggb_importer-*` 108 352 → 108 854,
`import-*` 54 172 → 54 526. Rendu d'une hélicoïde de 10 000 faces recalculée
par un curseur : ~20 ms.
