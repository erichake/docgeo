# Lieux, enveloppes et macros — mémo de chantier

Ouvert le 2026-11-24, à partir des remarques d'un utilisateur sur
`EquationLieu`, `Enveloppe` et les macros. Étapes 1 à 8 faites :
chantier terminé le 2026-11-24, hors validation par l'auteur de la
conception de l'étape 6.

Il emploie ces commandes correctement : les défauts viennent de DocGeo.

## Ce que l'auteur fait

1. Dire « lis LIEUX.md et fais ce qu'il dit » dans une session ouverte sur
   `docgeo_MAIN`.
2. Trancher les questions qu'une étape pose ; la session reporte les
   réponses ici.
3. Demander le commit quand une étape est acceptée.

## Mode d'emploi de ce mémo

Une session qui reçoit « lis LIEUX.md et fais ce qu'il dit » :

1. lit `AGENTS.md` et les documents cités par l'étape ;
2. fait la **première étape non cochée**, et seulement celle-là, sauf si
   l'auteur demande d'enchaîner ;
3. reproduit d'abord le défaut (figures ci-dessous), puis corrige, puis
   vérifie **dans l'éditeur, à l'œil (capture)**, pas seulement par les
   tests ;
4. à la fin : `npx tsc --noEmit`, `npm run test`, poids du moteur avant et
   après (`npx vite build --outDir <dossier temporaire>`, somme des
   `engine-*.js`, 394,7 Ko au départ) ;
5. coche l'étape ici : date, ce qui est fait, ce qui reste, poids ;
   met à jour le mémo du domaine (`CAS.md`, `MACROS.md`…) en quelques
   lignes ;
6. ne committe pas sans demande (commits en anglais, sur `master`), ne
   touche pas au manuel avant l'étape 8.

La liste des étapes est close : une question se règle dans son étape, ou se
note « hors chantier ».

**Tests navigateur** : lancés ensemble, 1 à 3 fichiers échouent au hasard
(fenêtres qui se disputent le clavier : `cas_prove`, `sheet`,
`cas_editor`…), même sans changement. Juger par
`npx vitest run --config vitest.browser.config.ts --no-file-parallelism`
(1619 sur 1619 le 2026-11-24, 3 min 30).

## Figures de reproduction

Le classeur d'origine, `~/Desktop/Classeur decouverte.dgo` (onglets « Pas
compris Czrdioide » et « PAs OK enveloppe Simson »), appartient à
l'utilisateur : le lire, ne jamais le modifier ni le mettre dans le dépôt.
Les mêmes figures, à taper ligne à ligne dans la Construction :

**Cardioïde** (A et O n'ont pas de coordonnées rondes, exprès)

    O = (-2.7666015625, -0.4317382812)
    A = (-6.79765625, -0.33359375)
    c1 = Cercle(O, A)
    M = Point(c1, 0.6099)
    b = Segment(O, M)
    c = Parallèle(A, b)
    d = Perpendiculaire(M, b)
    C = Intersection(c, d)
    a = EquationLieu(C, M)

**Deltoïde de Simson**

    A = (-0.4902343750, 2.5105468750)
    B = (-2.4299804688, -2.5487304688)
    C = (4.0580078125, -2.7917968750)
    a = CercleCirconscrit(C, A, B)
    M = Point(a, 0.7177)
    b = Droite(A, C)
    c = Droite(C, B)
    f = Perpendiculaire(M, b)
    g = Perpendiculaire(M, c)
    V = Intersection(g, c)
    U = Intersection(f, b)
    s = Droite(U, V)
    h = Enveloppe(s, M)

**Orthocentre** : `A = (-2, 2)`, `B = (-3, -2)`, `C = (4, -2)`,
`k = CercleCirconscrit(A, B, C)`, `M = Point(k, 1)`,
`H = Orthocentre(M, B, C)`, `e = EquationLieu(H, M)`.

**Macro** : mêmes A, B, C, puis `c, P, s = DroiteSimson(A, B, C)` (macro de
la bibliothèque), `j = Lieu(s, P)`, `h = Enveloppe(s, P)`.

## Étapes

- [x] **1. Le rayon mal écrit** (`src/import/locus_equation.ts`).
      `(${number(o.R)})^2` au lieu de `${number(o.R)}^2` : la requête
      contient `403225/100000^2`, un cercle 600 fois trop petit, dès que le
      rayon n'est pas entier. Parenthèses aussi au cas `C1`. Vérifié : la
      cardioïde devient juste.
      Test : un lieu et une enveloppe sur un cercle de rayon non entier
      (`tests/browser/cas_locus.test.ts`), et relire les autres nombres de
      ce fichier suivis de `^`. Les réponses fausses déjà enregistrées dans
      des `.dgo` sont rangées par requête : elles ne seront plus lues.

- [x] **2. Arrondis et cas dégénérés** (même fichier ; lire `CAS.md`,
      étapes 8 et 10, décisions 28 à 31). Après l'étape 1, la deltoïde a des
      points parasites sur une droite passant par C : en M = C, U = V et la
      droite n'existe plus, mais les arrondis séparés du cercle et de C
      empêchent de le reconnaître. Essayé et convaincant :
      - les objets qui ne dépendent pas du pilote, au lieu d'être écrits par
        leurs coordonnées arrondies, sont **construits** (`build`) depuis
        leurs points quand ils sont sans ambiguïté : `Cir`, `C3`, `C3p`,
        `Line`, `Seg`, `Ray`, `Par`, `Perp`, `Med`, `Mid`, `Sym`, `Ctr`.
        Si `build` échoue (`UNREAD`), revenir aux coordonnées en retirant
        les équations et variables qu'il a ajoutées. Jamais une `Int` avec
        un cercle : elle apporterait ses deux points ;
      - pour une enveloppe, après l'équation du jacobien :
        `t*(|d|²) - 1`, t variable éliminée, d direction de la droite
        (Rabinowitsch, comme `Prove`). Plus de points parasites.

      À faire ensuite : exclure de même les dégénérescences des objets de la
      chaîne (droite par deux points confondus, trois points alignés pour
      `TC` et `C3p`). L'orthocentre montre deux droites verticales
      parasites, par B et C : sans doute M = B et M = C, à confirmer.
      Contrôler que `eliminate` reste sous les 5 s de `src/cas.ts`, sur les
      figures de `CAS.md` et de `tests/browser/cas_locus.test.ts`, et que
      les réponses connues ne changent pas.

- [x] **3. Pointes et croisements** (`trace`, `src/objects/algebraic_object.ts`).
      La courbe est cherchée par changements de signe sur une grille de
      8 px : les rebroussements de la deltoïde et de la cardioïde sont
      tronqués, et les branches qui se croisent mal reliées. Affiner les
      cellules près des points singuliers (cellules sans changement de signe
      où la courbe est proche, voisines d'un bout de courbe), sans toucher
      au coût des autres : la courbe est recalculée à chaque glissement et à
      chaque zoom. Mesurer le temps avant et après. Ce code est dans le
      moteur : viser moins de 1 Ko.

- [x] **4. Le point mobile d'une macro** (`src/objects/locus_object.ts`,
      `findDependencyChain` ; lire `MACROS.md`). `c, P, s =
      DroiteSimson(A, B, C)` : P et s n'ont pour parent que le nœud
      `macro_object`, si bien que s ne paraît pas dépendre de P.
      `Lieu(s, P)` ne trace rien, sans message ; `Enveloppe(s, P)` trace la
      droite s, ce qui est faux.
      - Un nœud dépend du pilote quand celui-ci est un de ses finals
        (`driver.output.node`), et avec lui ses autres finals et ce qui en
        dépend. Vérifier que le balayage garde l'alpha du pilote quand le
        nœud recalcule son corps, et que l'état est rendu intact.
      - `locusRequest` doit refuser (`UNREAD`) une chaîne qui contient un
        nœud ou dont le pilote est un final : la courbe est alors le lieu
        balayé (jusqu'à l'étape 7).
      - Rien de calculable : un message à la saisie, plutôt qu'un objet
        vide. À vérifier dans le lecteur aussi, et avec un lieu dans le
        corps d'une macro.

- [x] **5. Courbes paramétrées et coordonnées polaires.** (2026-11-24) Se fait par
      `PARAMETRIQUES.md` (son propre mémo et ses étapes) : la session dit à
      l'auteur de lancer « lis PARAMETRIQUES.md et fais ce qu'il dit ». À
      cocher ici quand `Courbe((1 + cos(t); t), t, 0, 2π)` fonctionne (point
      polaire `(r; θ)`, en plus du couple).

- [x] **6. Macros dans les séquences.** Demande de l'utilisateur, jugée
      importante. `Séquence(Orthocentre((n, 0), B, C), n, 1, 5)` est refusé
      (« Écriture incomprise ») : une séquence (`Seq`,
      `src/objects/sequence_object.ts`, `sequence` de `src/editor/figure.ts`)
      ne répète que des formules de points, nombres, segments, droites,
      cercles, polygones et coniques. **Conception d'abord, à valider par
      l'auteur avant de coder** :
      - quels initiaux (formules de n, objets de la figure, éléments d'une
        liste) et quels finals (une nature de liste existante ? un seul
        final par séquence, lequel ?) ;
      - calcul : le corps évalué une fois par n dans la construction privée
        du nœud ; coût à 100 termes, et pendant un glissement ;
      - numéros des intersections (`branches`) : propres à chaque terme ;
      - `.dgo` purement additif (`DGO.md`), une ligne relue par l'éditeur,
        jamais de ligne `nom = …` ; budget du moteur à fixer avec l'auteur ;
      - exception à ajouter dans `AGENTS.md` si le chantier la demande ;
      - les commandes intégrées sans équivalent dans les séquences
        (`Orthocentre` en est une) relèvent-elles du même mécanisme ?

- [x] **7. Traduire les macros pour Giac** (`locus_equation.ts`). Un final
      d'application se construit depuis le corps de sa méthode, initiaux
      traduits comme des objets de la figure (doublures : `standIns`,
      `initialSlots`, `local` de `macro_object`), y compris quand le pilote
      est lui-même un final (étape 4). Vaut pour `EquationLieu`, `Enveloppe`
      et `Prove`. Cible : `Enveloppe(s, P)` de la macro DroiteSimson donne
      la deltoïde entière. Utile aux géométries de Moulton et de Hilbert que
      l'utilisateur veut explorer ; leurs droites brisées, qui ne sont pas
      algébriques, resteront hors de portée de Giac : le lui dire.

- [x] **8. Manuel** — seulement quand l'auteur le dit (12 langues). À
      couvrir : dans la vue CAS, `g := Dérivée(f)` définit la fonction
      `g(x)`, et de même `g = Dérivée(f)` dans la Construction (commit
      `d6612ab9`) ; exemples de la cardioïde et de la deltoïde pour
      `EquationLieu` et `Enveloppe` ; lieu d'un objet par le point mobile
      d'une macro ; macros dans les séquences.

Après l'étape 4, l'auteur peut répondre à l'utilisateur : ses figures
étaient bien faites, il suffit de rouvrir son classeur.

## Avancement

**Étape 1 — 2026-11-24.** Défauts reproduits dans l'éditeur, puis corrigés
et revus à la capture :
- rayon au carré entre parenthèses (cercle fixe et `C1`) ; la cardioïde est
  entière, sauf sa pointe (étape 3) ;
- en relisant le fichier, un second défaut de même nature : dans `on`,
  `-${s.r}` sans parenthèses alors que `s.r` peut être une somme (cercle par
  un point, qui bouge avec le pilote ou dans `Prove`). Toute intersection
  avec un tel cercle était fausse : `Prouver` disait faux que le triangle
  équilatéral construit par deux cercles a ses côtés égaux. Corrigé ; les
  `On` (points sur objet) n'étaient pas touchés. Aucun autre `^` ni signe
  sans parenthèses ;
- tests : `cas_locus` (lieu et enveloppe sur un cercle de rayon
  irrationnel, rayon 1,25, cercle mobile par un point et de rayon 1,25),
  `cas_prove` (deux cercles par un point), qui échouent sans la correction ;
- le texte des requêtes sur un cercle `C1`, fixe ou d'une intersection
  change, rayons entiers compris : leur réponse enregistrée est redemandée
  à Giac.

Restent, vus à la capture et prévus à l'étape 2 : les points parasites de la
deltoïde, les deux droites verticales de l'orthocentre. Poids : moteur
394 703 octets, inchangé ; `locus_equation-*` 5 273 → 5 279. Suite complète :
navigateur 1621 sur 1621 (le seul échec, un seuil trop strict du nouveau
test, corrigé et relancé seul), unitaires et `tsc` passants.

**Étape 2 — 2026-11-24.** Deltoïde : courbe de degré 4, sans point
parasite ; orthocentre : le cercle seul (les deux droites venaient bien de
M = B et M = C). 19 figures calculées dans l'éditeur, 7 revues à la
capture.
- **Objets fixes construits** (`stills`, `still`) depuis leurs points, tous
  ceux que `build` sait écrire, pas seulement la liste prévue ; repli sur
  les coordonnées, équations retirées. Une `Int` fixe avec un cercle n'est
  construite que si son autre point est connu.
- **Points sur objet fixes** ramenés exactement sur leur support (`onto`) :
  sans cela, B et C pris sur un cercle (la figure la plus courante)
  ramenaient les parasites. Restent arrondis : les points sur un arc et les
  intersections fixes avec un cercle dont l'autre point est inconnu.
- **Dégénérescences** (`distinct`, une variable par condition) : points
  confondus (`Line`, `Seg`, `Ray`, `Med`), points alignés (`TC`, `C3p`),
  droites parallèles et cercles concentriques (`Int`). Elles couvrent
  `|d|²` de l'enveloppe, qui n'a plus besoin de sa propre condition. Le
  jacobien ne porte que sur les équations des objets mobiles.
- **Trouvé en chemin** : un objet imbriqué (`Perpendiculaire(M, Droite(O,
  M))`) n'était pas dans la chaîne de dépendances ; il restait figé pour
  Giac comme pour le lieu balayé, tous deux faux. Corrigé dans
  `findDependencyChain` (`locus_object.ts`).
- **Durées** : `Enveloppe` et `EquationLieu` de 4 à 120 ms (premier appel,
  démarrage de Giac compris), 300 ms pour un hexagone de Pascal à cinq
  points sur le cercle ; loin des 5 s.
- **Réponses** : celles que les tests connaissaient ne changent pas, ni le
  mécanisme de Watt. Le texte des requêtes de lieux change presque
  toujours : leurs réponses enregistrées sont redemandées à Giac. Celui de
  `Prove` ne change pas (vu à la lecture du code).
- **Tests** (`cas_locus`) : deltoïde, orthocentres, objet imbriqué, balayage
  d'un objet imbriqué ; ils échouent sans les corrections.

Restent : les pointes (étape 3) ; une enveloppe réduite à un point (droite
de Steiner, Pascal) garde le lieu balayé, car Giac répond deux équations.
Poids : moteur 394 703 → 394 768 octets ; `locus_equation-*` 5 279 → 6 436.
Suite complète : navigateur 1623 sur 1623, unitaires 310 sur 310, `tsc`.

**Étape 3 — 2026-11-24.** Défauts reproduits (pointes coupées, nœuds mal
reliés, deux branches à moins de 8 px en pointillés), puis corrigés dans
`trace` ; 25 courbes tracées dans l'éditeur, une quinzaine revues à la
capture avant et après, ainsi que les deux onglets du classeur d'origine
(servi sans y toucher) :
- **Cellules douteuses coupées en quatre**, jusqu'au 1/64 de pixel :
  quatre croisements sur leurs bords (col), une arête qui cache deux
  changements de signe (`dips` le présume par les valeurs des quatre nœuds
  alignés, `hides` le confirme), une courbe qui s'écarte de sa corde
  (`bends`). La voisine est coupée aussi quand elle ignore un croisement de
  leur arête commune : pas de bout perdu. Un croisement a la même clé sur
  une arête et sur ses moitiés, d'où le raccord sans couture.
- **Plafond** de 1000 cellules coupées (`HALVED`).
- **Pôles** : près d'une pointe, f peut grandir entre deux nœuds sans
  pôle ; le point est cherché plus finement avant d'être écarté.
- **Durées** d'un tracé (880 × 620, médiane de 25, avant → après) : courbe
  lisse 3,1 → 3,5 ms, orthocentre 3,5 → 3,8, cardioïde 4,8 → 5,9, folium
  3,2 → 4,0, astroïde 2,9 → 6,3, deltoïde 4,2 → 8,9, rosace à point
  quadruple 3,1 → 10,4 ; cas extrême (bruit sur toute la fenêtre, plafond
  atteint) 56 → 142.
- **Test** (`cas_locus`) : pointe, nœud, branches voisines ; il échoue avec
  l'ancien tracé.

Restent : les points de la figure étant arrondis, une pointe de la deltoïde
laisse des traits isolés de moins de 0,1 px, invisibles. Une boucle entière
contenue dans une cellule de 8 px et sans nœud dedans, ou un point isolé de
la courbe, n'est pas vue. Hors chantier (ancien) : une branche à moins de
8 px de son asymptote verticale s'arrête (`y = 1/x`). Poids : moteur
394 768 → 396 301 octets (+1,5 Ko, 0,4 Ko compressé ; 1 Ko visé, dépassé).
Suite complète : navigateur 1624 sur 1624, unitaires 310 sur 310, `tsc`.

**Étape 4 — 2026-11-24.** Défaut reproduit (`Lieu` et `Enveloppe` ne
traçaient rien, éditeur et lecteur), puis corrigé ; deltoïde revue à la
capture dans les deux, P glissé (la droite reste tangente), message compris.
- **Chaîne** (`findDependencyChain`) : ce qui mène du pilote au lieu, par les
  enfants. Pour un pilote final d'une macro, elle passe par les objets de son
  corps (macros emboîtées comprises) et non par le nœud : seul ce que le
  point déplace est recalculé, et un pilote sur un polygone ou une courbe,
  dont le balayage donne les coordonnées, les garde. L'état des points des
  corps traversés est rendu.
- **Trouvés en chemin**, corrigés : un lieu du corps d'une macro dont le
  pilote est un initial figeait cet initial pour le reste du corps ; les
  côtés et sommets d'un polygone (`Milieu(Côté(p, 2))`) ne suivaient pas le
  pilote.
- **Giac** : `locusRequest` refuse un pilote final ; une chaîne qui contient
  un nœud l'était déjà. Pour l'étape 7 : la chaîne liste déjà les objets du
  corps, dans l'ordre.
- **Éditeur** : `Lieu`, `EquationLieu` et `Enveloppe` d'un objet que le point
  mobile (ou le curseur) ne déplace pas sont refusés : « Rien à tracer : cet
  objet ne dépend pas de P » (`locus_still`, 12 langues) ; un tel lieu déjà
  enregistré s'ouvre comme avant. L'outil Lieu trouve le point d'une macro
  (`driverOf`) ; une macro se définit avec un tel lieu (`analyse`).
- **Tests** : `macros` (Simson comparée à la même construction sans macro,
  autre macro en aval, lieu dans un corps ; polygone et macro emboîtée ;
  initial balayé), `editor` (message, côté d'un polygone). Deux tests
  d'`editor` traçaient un point fixe : ils en tracent un mobile.

Restent : un lieu dans un corps dont le point tracé et le pilote sont tous
deux des initiaux ne trace rien (hors chantier) ; `Prove` sur des finals
(étape 7). Poids : moteur 396 301 → 396 519 octets ; `locus_equation-*`
6 436 → 6 446. Suite complète : navigateur 1628 sur 1628, unitaires 310 sur
310, `tsc`.

**Étape 6 — 2026-11-24.** Faite en l'absence de l'auteur, qui a demandé de
finir le chantier sans s'arrêter : **la conception ci-dessous a été arrêtée
sans lui, elle reste à valider.** Revue à la capture dans l'éditeur et dans
le lecteur compilé (Simson, orthocentres, droites hyperboliques,
demi-droites, secteurs).
- **Même mécanisme pour les macros et les commandes** : une suite répète un
  objet écrit dans sa définition, dont les arguments lisent la variable
  (`Séquence(Orthocentre((n, 0), B, C), n, 1, 5)`,
  `Séquence(DroiteH(Hz, A, (n, 1)), n, 0, 3)`), à toute profondeur
  (`Cercle(MaMacro(A, n), 1)`). Les suites de formules sont inchangées ;
  `Cercle(O, P)` par un point, qui ne dessinait rien, est un tel objet.
- **Initiaux** : objets de la figure, points écrits avec n, commandes et
  macros imbriquées, éléments d'une liste (`Élément(L, n)`), nombres
  (formules de n, pour un initial nombre).
- **Finals** : un par suite. `Élément(Macro(…), k)` dit lequel ; sans lui,
  le premier. `c, _, s = Séquence(Macro(…), n, 1, 5)` crée une suite par
  final nommé, chacune sur sa ligne.
- **Natures** : point, nombre, angle, segment, droite, cercle, conique,
  polygone, et deux nouvelles, demi-droite et arc ou secteur. Le reste
  (sphère, plan, courbe, lieu, texte) est refusé à la saisie.
- **Calcul** : un seul exemplaire privé de l'objet, recalculé à chaque
  terme ; 10 000 termes au plus. 100 droites de Simson : 0,7 ms par
  glissement.
- **Intersections** : chaque terme repart de la branche enregistrée, sans
  mémoire des termes précédents ; la figure enregistrée ne dépend donc pas
  de ce qui a été glissé.
- **Format** : nature `object` de `Seq`, référence `["var", nom]`, `Mac`,
  `Out` et `Ex` permis dans l'objet répété (`DGO.md`, note 22). Les macros
  ainsi appliquées suivent dans les bibliothèques (`mapApplied`).
- **Tests** : `sequences` (nouveau fichier, 7 tests).

Restent : l'image d'un objet (autre qu'un point) par une macro de
transformation n'est pas répétée ; un vecteur est dessiné comme un segment,
sans flèche. Pas d'exception à ajouter dans `AGENTS.md` (celles de l'éditeur
et des macros suffisent). Poids : moteur 400 361 (après les courbes
paramétrées) → 403 061 octets (+2,7 Ko ; le budget n'avait pas été fixé) ;
éditeur `main-*` 347,8 → 351,2 Ko. Suite complète : navigateur 1662 sur
1662, unitaires 310 sur 310, `tsc`.

**Étape 7 — 2026-11-24.** `Enveloppe(s, P)` de la macro DroiteSimson donne
la deltoïde entière, la même équation que la construction sans macro ;
revue à la capture.
- **Finals** construits depuis le corps de leur méthode, macros emboîtées
  comprises : une doublure d'un initial est l'objet de la figure qu'elle
  double (`real`), et ce qui bouge avec le pilote est trouvé par les
  arguments de chaque objet (`moves`), à travers les applications. Seul ce
  que lit l'objet tracé est construit.
- **Pilote** final d'une macro, ou initial d'une ou de plusieurs
  applications. Un lieu dans le corps d'une macro se traduit comme avant.
- **`Prove`** : mêmes finals. Un nombre tapé comme initial (`1/2`) est une
  constante, un curseur non.
- **Requêtes** des figures sans macro inchangées, texte compris (comparées à
  l'ancien code sur 8 lieux et les points de 3 figures) : les réponses
  enregistrées sont relues.
- **Corrigé en chemin** : depuis l'étape 4, un objet écrit dans la ligne
  (`EquationLieu(Milieu(A, M), M)`) était refusé comme ne dépendant pas du
  point mobile.
- **Tests** : `cas_locus` (Simson par deux macros et sans macro, macro
  emboîtée, objet écrit dans la ligne), `cas_prove` (médianes par macro,
  initial nombre), `macros`.

Restent hors de portée de Giac : les macros dont le corps emploie des
formules (points `Fp`), la plupart de celles de la bibliothèque
(hyperboliques comprises), des arcs ou des bissectrices ; c'est alors le lieu
balayé. À dire à l'utilisateur pour Moulton et Hilbert. Poids : moteur
403 061 octets, inchangé ; `locus_equation-*` 6 446 → 6 886.

**Étape 8 — 2026-11-24.** Manuel, 12 langues (l'auteur ayant demandé de
finir tout le chantier) : `expressions.html` (suites de commandes et de
macros), `commandes.html` (`Séquence`), `macros.html` (section « Suites et
lieux », `#suites-lieux`), `calcul-formel.html` (`g = Dérivée(f)` et
`g := Dérivée(f)`, cardioïde, deltoïde, ce que Giac ne traduit pas). Les
exemples ont été tapés tels quels dans l'éditeur, dans chaque langue, sauf
`g = …` (tapé en français) et `g := …` (que couvre `cas_editor`). `npm run manual -- check` sans
remarque ; aucune capture refaite. Les traductions n'ont pas été relues par
un locuteur.

Suite complète à la fin du chantier : navigateur 1664 sur 1664, unitaires 310 sur 310,
`tsc`.

**Compléments à l'étape 6 — 2026-11-25.** Précision de l'utilisateur : par
« macros dans les séquences », il entendait surtout les transformations
(outils et macros point → point), pour le disque de Poincaré et des pavages.
- **Point écrit dans la ligne, ou élément de liste, à transformer** :
  accepté par les outils, dans une suite ou non (`Rotation(A, (1, 1), 30°)`,
  `Inversion(g, Élément(L, n))`), et par les macros point → point dans une
  suite (`Moitié(A, (n, 1))`).
- **Terme non défini** d'une suite de cercles : plus d'erreur, rien n'est
  dessiné.
- **Inversion d'une droite ou d'un cercle** : chaque terme est droit ou non
  selon qu'il passe par le centre, y compris au glissement, à toute
  profondeur (inverse d'un inverse, rotation d'un inverse) et dans le corps
  d'une macro. La suite relit sa définition, une fois par combinaison
  d'inverses droits ou non rencontrée (`form` de `sequence_object.ts`). Un
  terme que cette forme ne permet pas (centre d'une droite) est non défini.
- **Tests** : `sequences` (2 de plus), qui échouent sans les corrections.

L'image d'un objet par une macro point → point et celle d'une suite entière
sont faites ci-dessous. Hors suite, la forme de l'inverse d'une droite reste celle
de sa création. Poids : moteur 405 337 → 406 405 octets (+1,1 Ko) ; éditeur
inchangé.

**Images de suites — 2026-11-25.** Conception validée par l'auteur le même
jour, en vue des pavages du disque de Poincaré.
- **`Élément(S, n)` d'une suite d'objets** est un objet de la nature de
  l'élément (`list_element_object.ts`, balise `El`), partout où un objet
  s'écrit (`Inversion(Élément(G, i), P)`). Hors suite, sa nature est celle de
  sa création.
- **Image d'une suite** ou d'une liste de points par une transformation
  (`list_image_object.ts`, sans nouvelle balise), sur une ligne, à
  transformer ou à répéter (`Séquence(Rotation(A, S, n*60°), n, 1, 6)`),
  termes à la suite.
- **Macro point → point** : image d'un objet dans une suite, ou d'une suite ;
  refusée si c'est une courbe quelconque. Ses points d'essai sur une droite
  ou un cercle ne sont plus à des places rondes, où le centre de la macro
  a toutes les chances d'être (hors suite aussi).
- **Calcul** : `repeating_list_object.ts`, commun aux suites et aux images. Un
  objet répété a des *choix* (image droite ou non, nature d'un élément),
  refaits à chaque terme ; il est relu une fois par combinaison rencontrée.
- **Polygones inversés** : échantillonnés une fois, puis transformés par leurs
  sommets.
- **Pavage {7, 3}** revu à la capture dans le lecteur compilé : trois
  inversions successives, 2 800 arcs, 20 ms par glissement du centre.
- **Tests** : `list_images` (8 tests).
- **Manuel** (12 langues) : `expressions.html#transformer-une-suite`,
  `commandes.html`, `macros.html`. Exemples tapés dans l'éditeur compilé, dans
  chaque langue, sauf ceux des macros. Traductions non relues par un locuteur.

Restent : une suite ne se désigne pas à la souris par un outil ; le premier
élément d'une suite décide si la macro conserve droites et cercles ; une
macro ne prend pas une suite écrite dans la définition. Poids : moteur
406 405 → 411 271 octets (**+4,9 Ko, 3 Ko étaient prévus**) ; éditeur
`main-*` +0,8 Ko. Suite complète : navigateur 1677 sur 1678, unitaires 310
sur 310, `tsc` ; `sheet` (« give GEO of their names at the caret ») échoue
aussi sur la version d'avant en suite complète, et passe seul.

**Suites de courbes — 2026-12-02.** Demande d'Yves (`RETOURS.md`, point 4) :
`Séquence(Rotation(O, V1, 360*u/k), u, 0, k-1)`, V1 une courbe paramétrée
de l'espace, était refusé. Une suite répète désormais une courbe
paramétrée (son image par une transformation ou une macro comprise) ou un
lieu : nature `curve` de `list_object`, ses points (Vec3, `null` où la
courbe n'est pas définie) en un élément, dessinés en ligne brisée
(`repeated` de `repeating_list_object.ts`). Courbes de fonctions (leur
domaine suit la vue), sphères, plans et textes restent refusés ; une suite
de courbes n'est pas une liste dont on prend un élément (`isListed`), ni
transformée comme une suite. Effet de bord voulu : l'image d'une droite par
une macro non linéaire, un lieu, se répète (`list_images`, `Cubique`).
Vasque d'Yves (k = 11, 11 000 points) : 13 ms par mise à jour de k.
Tests : `sequences` (« repeat curves… », rotation autour d'un axe et
lieu compris), `list_images`. Moteur +105 octets.
