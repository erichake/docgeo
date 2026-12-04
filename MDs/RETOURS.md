# Retours d'utilisateurs

Demandes ponctuelles venues d'utilisateurs, indépendantes les unes des
autres. Chaque point se traite dans sa propre conversation (« lis
RETOURS.md et fais le point n »). Une fois un point fait : cocher sa case
avec la date, reporter la décision en quelques lignes dans le mémo dont il
relève, noter ce que le manuel devra couvrir (sans toucher au manuel avant
le feu vert), ne pas committer sans demande.

Règles communes : celles d'`AGENTS.md`. Le lecteur n'importe jamais
`src/editor/` ; ce qui va dans le moteur reste léger, poids mesuré avant
et après. Toute nouveauté enregistrée dans le `.dgo` est additive : lire
`DGO.md` avant.

## 1. Cercle de rayon fixé : case « Rayon fixé »

- [x] fait le 2026-11-27

**Réalisé.** Le moteur figeait déjà un rayon écrit en formule, même
constante (`"3"` dans le `.dgo`, comme le `Circle1(A,"3")` de DGPad et
l'import GeoGebra) ; l'éditeur la perdait en lisant `Circle(A, 3)` comme un
nombre. La case « Rayon fixé » n'est donc que ce choix nombre / formule
constante : aucun ajout au `.dgo`, rien dans le moteur ni le lecteur
(éditeur seul). `resolve` (`src/editor/figure.ts`) écrit tout rayon tapé
en formule ; la case (`src/editor/properties.ts`, 12 langues) n'apparaît
que pour un rayon nombre ou formule sans objet, hors final de macro.
Import DGPad inchangé : un rayon texte y était déjà figé. Test dans
`tests/browser/editor.test.ts`. Manuel : la case « Rayon fixé » dans
`gestes.html` (cercle centre et rayon) et `faq.html` (changer le rayon),
12 langues.

**Demande.** Le cercle de rayon donné (outil `Circle` en mode 1, objet
`circle1_object`, balise `C1`) se crée avec un rayon modifiable à la
souris, comme dans DGPad. Quand l'utilisateur impose un rayon (définition
`Circle(A, 3)` puis « Appliquer »), le rayon reste modifiable à la souris :
on ne doit plus pouvoir le changer.

**Décision.** Une propriété booléenne « Rayon fixé » du cercle, case à
cocher dans les propriétés :

- décochée à la création par l'outil ;
- cochée automatiquement quand on fait « Appliquer » sur une définition
  qui impose le rayon ;
- tant qu'elle est cochée, aucun glisser (éditeur, lecteur, mode intégré)
  ne change le rayon ; on peut la décocher pour rendre le rayon de nouveau
  modifiable.

**À faire.**

1. Trouver où le glisser change le rayon (moteur ou éditeur) et pourquoi
   « Appliquer » ne l'empêche pas aujourd'hui.
2. Ajouter la propriété, sa lecture et son écriture `.dgo` (additif, dans
   `DGO.md`), le blocage du glisser dans le moteur (le lecteur doit le
   respecter), la case dans `src/editor/properties.ts`, le cochage
   automatique à « Appliquer ».
3. Import DGPad : vérifier dans le code DGPad de référence comment un rayon
   y est figé (un rayon fixé l'y est pour de bon) et cocher la case pour
   ces cercles.
4. Tests unitaires (glisser bloqué, aller-retour `.dgo`, import DGPad).

## 2. Rotation et homothétie : paramètre désigné, aperçu

- [x] fait le 2026-11-27

**Réalisé.** L'aperçu existait déjà : après le centre, le survol d'un
point ou d'un objet montre son image (vérifié, mis dans le test). Après
le centre, l'outil prend un nombre de la figure (curseur, expression,
marque d'angle ; un segment reste l'objet transformé) à la place de
l'angle ou du rapport donné, dans la figure, en survol comme au clic, ou
dans sa ligne de la liste (`numberSlot`, `takesNumber`, `numberAt`,
`designateNumber` de `src/editor/main.ts`). Un autre nombre désigné
ensuite remplace le premier ; Maj le garde, comme tout argument. La
consigne dit « …, ou d'abord un nombre pour l'angle / le rapport » tant
que le nombre est celui donné et que la figure en a un (12 langues).
Éditeur seul : ni moteur, ni `.dgo` (l'entrée est celle de
`Rotation(O, p, k)` tapé). Test « rotates and dilates by a number
designated before the object » (`tests/browser/tool_palette.test.ts`).
Manuel : `menu-outils.html`, rotation et
homothétie (centre, nombre facultatif, objet), 12 langues.

**Demande.** Les outils `Rotation` et `Dilation`
(`src/editor/tools.ts`, famille des transformations) prennent le centre
puis l'objet, avec un quart de tour ou un rapport 2 par défaut qu'il faut
ensuite corriger dans les propriétés. L'utilisatrice voudrait :

- désigner le centre, puis un nombre déjà présent dans la figure
  (curseur, expression, nombre) comme angle ou rapport, puis l'objet à
  transformer : l'image est liée au paramètre dès sa création ;
- voir l'image en aperçu au survol de l'objet, avant le clic.

**Référence DGPad.** Pas d'outil natif : des macros de
`plug-ins.js` (`scripts/NotPacked/`). L'homothétie prend
`point, point, expression` (centre, point, rapport désigné) ; la rotation
prend soit cinq points (angle donné par trois points), soit une boîte de
dialogue pour l'angle en degrés.

**Décisions.**

- Ordre : centre, puis nombre, puis objet. Le nombre est facultatif : si
  l'on désigne directement l'objet après le centre (ou si la figure n'a
  aucun nombre), on garde le quart de tour ou le rapport 2 actuels.
- Aperçu : l'éditeur a un aperçu générique du résultat au survol du
  dernier argument (`preview` dans `src/editor/main.ts`), qui sert déjà
  aux symétries et à la translation. Vérifier d'abord pourquoi rotation et
  homothétie n'en ont pas (probablement l'argument réel donné par l'outil,
  voir `assign` et `toolsFor` dans `tools.ts`) et le leur donner, sans
  mécanisme parallèle.

**À faire.** Lire `TRANSFORMATIONS.md`. Accepter un nombre comme argument
facultatif de ces deux outils, avec l'aperçu, la description de l'outil
(bulle) dans les 12 langues de `src/editor/lang/`, des tests unitaires.

## 3. Repère non orthonormé

- [x] fait le 2026-11-27

**Réalisé.** Le `.dgo` gardait déjà les deux unités (`uy`) et le moteur
dessinait déjà juste avec elles (cercles en ellipses, perpendiculaires,
textes, graduations, molette et pincement qui gardent le rapport : vérifié
dans l'éditeur) : aucun ajout au format. Paramètres de la vue plane,
section « Zoom et déplacement » : ligne « Rapport des axes », x et y
(1 : 2 quand une unité de Ox est aussi longue que deux de Oy, comme
`xAxis : yAxis` de GeoGebra), le centre de la fenêtre gardé (l'origine
si l'axe Ox est fixe ou le zoom centré sur l'origine), 12 langues. Moteur
(+0,5 Ko) : Maj-glisser depuis un axe (à 6 px près) étire cet axe seul,
la valeur sous le pointeur le suivant (`stretch`, `axisAt` de
`src/construction.ts`), dans le lecteur comme dans l'éditeur, sauf vue
verrouillée. Un étirement ou un changement du rapport fait une étape
d'annulation : l'étape garde le rapport des unités (`uy` de sa figure, en
rapport à `u`, arrondi pour qu'un zoom ne le change pas) et ses unités en
pixels ; annuler ou refaire redonne à chaque vue les unités de l'étape
visée, multipliées par le zoom fait depuis (`restretch` de
`src/editor/main.ts`), l'origine et le zoom restant sans étape. Le champ
suit en temps réel un étirement fait pendant qu'il est affiché. Tests :
`construction.test.ts`, `editor_properties.test.ts`,
`editor_embed.test.ts`. Manuel : « Rapport des axes » dans
`proprietes.html` (onglet Figure), Maj-glisser sur un axe et l'étirement
annulable dans `interface.html` (Naviguer, Annuler), 12 langues.

**Demande.** Pour les représentations graphiques (mode grapheur), pouvoir
donner des unités différentes aux axes x et y, comme dans GeoGebra
(rapport xAxe:yAxe).

**État.** Le moteur dessine déjà avec deux unités : `grid.UNIT =
[unité x, unité y, unité z]`, lu à l'import GeoGebra (`yscale`,
`src/import/ggb_translate.ts`) et DGPad (`src/import/dgp_commands.ts`).
Il ne manque que l'interface.

**Décisions.**

- Un champ « x:y » dans les paramètres de la vue
  (`src/editor/view_settings.ts`), pour chaque vue plane.
- En complément, l'étirement d'un axe à la souris, comme dans GeoGebra
  (glisser sur l'axe, avec une touche à choisir pour ne pas gêner le
  déplacement de la vue) : il change l'unité de cet axe seul.

**À faire.** Lire `VUES.md`. Vérifier que l'enregistrement `.dgo` garde
déjà les deux unités (sinon ajout additif dans `DGO.md`), que les objets
qui dépendent de l'échelle à l'écran restent justes avec deux unités
(cercles dessinés en ellipses, angles, marques, textes, curseurs, zoom à
la molette et au pincement), puis ajouter le champ et l'étirement. Tests
unitaires ; essai dans l'éditeur avec une figure GeoGebra non orthonormée
de `tests/ggb/`.

## 4. Suite de courbes tournées, rotation autour d'un axe

- [x] fait le 2026-12-02

**Réalisé.** Une suite répète une courbe paramétrée, son image comprise,
ou un lieu (`LIEUX.md`, « Suites de courbes »), sans ajout au `.dgo` (même
entrée `Seq` de nature `object`). Outil « Rotation (axe) », 3D seulement
(`TRANSFORMATIONS.md`, 2026-12-02), 12 langues. Moteur +105 octets,
éditeur +0,3 Ko. Manuel, 12 langues : `expressions.html` (suites de
courbes, exemple tapé dans chaque langue), `menu-outils.html` (« Rotation
(axe) »), `3d.html` (rotation de centre O autour de la verticale par O,
rotation autour d'une droite).

**Demande** (Yves, figure « Test Vasque 3D », d'après mathcurve) :
`Rotation(O, V1, 360*5/k)`, V1 courbe paramétrée de l'espace, tourne bien
autour de (Oz), mais `Séquence(Rotation(O, V1, 360*u/k), u, 0, k-1)` est
refusée. Et : « une rotation 3D comme il y a un cercle 3D ». La première
tenait à la suite, qui ne répétait pas les courbes. La seconde existait au
clavier (`Rotation(d, P, a)`, `Rotation(A, d, P, a)`), pas à l'outil.
