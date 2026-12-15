# Familles d'objets chargées à la demande

Chantier **non ouvert** (proposé le 2026-12-15). À son ouverture, ajouter
une ligne à `AGENTS.md` qui renvoie à ce mémo.

Le lecteur charge aujourd'hui tout le moteur, quelle que soit la figure.
Or, dans DocEval, la figure proposée est le plus souvent simple et plane :
elle n'a besoin ni de la 3D, ni du calcul formel, ni du tableur, ni de la
tortue. Le but est que le lecteur ne charge que les familles d'objets dont
la figure se sert, comme il le fait déjà pour les importeurs, KaTeX et la
vue CAS. Le poids total ne baisse pas ; c'est ce que charge une figure
plane qui baisse, d'environ **90 à 100 Ko sur 476** (environ 20 %).

## État de départ (2026-12-15, `901ee1db`)

Le lecteur charge au démarrage `main` et 8 fichiers `engine-*` :
**476 Ko, 160 Ko gzip**. Mesure faite par les cartes de sources d'un build
(`npx vite build --sourcemap --outDir <scratchpad>`), en ne comptant que
les fichiers chargés par `index.html` (`__vite__mapDeps` de l'entrée).

- `src/objects/` : 278 Ko, en une centaine de fichiers, aucun au-dessus de
  18 Ko : rien d'inutile à retirer, tout est à déplacer.
- `src/import/dgp_formula.ts` : 55 Ko (analyseur 13, interpréteur,
  compilation en fermetures, traduction en JavaScript environ 5).
- `src/dgo.ts` : 33 Ko, dont 12 pour la table `BUILDERS`.

Pistes écartées, mesurées :

- **Autre minifieur** : terser en 3 passes donne 475,6 Ko contre 475,9 avec
  Oxc (celui de Vite 8), et un gzip un peu plus gros.
- **Raccourcir les noms de propriétés** : ils pèsent environ 94 Ko non
  compressés, mais gzip les compresse déjà bien, et les clés du `.dgo` et
  du DOM rendent l'opération risquée. Gain réel faible.

## Les familles et leur poids

Poids minifiés, non compressés, attribués par les cartes de sources. Ce
sont des estimations : les branches propres à une famille dans les classes
générales (`intersection_object`, `point_on_object`, `point_object`,
`transformed_object`…) n'y sont pas comptées.

| Famille | Modules | Poids |
|---|---|---|
| 3D | `surface_object` 10,4, `hidden_line` 7,6, `grid_object` (sol) 6,8, `revolution_object` 5,5, `polyhedron_object` 5,3, `parametric_surface_object` 5,2, `surface_gl` 4,7, `sphere_object` 3,2, `polygon_part` 3,1, `cylinder_section_object` 2,9, `solid_curve_object` 2,8, `solid_part_object` 2,8, `net_object` 2,3, `plane_object` 2,3, `floor_occlusion` 2,1, `axes_3d` 1,9, et une quinzaine de petits (`plane_section`, `disk`, `net_vertex`, `cube_vertex`, `sphere_section`, `plane_line`, `plane_intersection`, `cylinder_intersection`…) | ≈ 72 Ko |
| Calcul formel | `cas_formula` 8,9, `algebraic_object` 3,7, `compileCas` 2,0, `cas` 1,5, `cas_cache` 1,4, `cas_exact`, `locus_equation` | ≈ 17 Ko |
| Tableur | `sheet` 5,0, lecture des références de cellules | ≈ 6 Ko |
| Calculs rares | tortue (`turtleCall` 1,9, palette et cap dans `expression_list_object`), équations différentielles (`compileODE` 2,0), statistiques, `zeros` | ≈ 6 à 8 Ko |
| Programmes (facultatif) | `button_object` 3,5, `event_object` 1,0, `script_console` 3,0, instructions et traduction en JavaScript de `dgp_formula` | ≈ 15 Ko |

`primitive_quadric_object` n'est **pas** de la 3D : c'est la base des
coniques planes. `workbook.ts` est le classeur de pages `.dgo`, pas le
tableur.

## Mode d'emploi d'une session

Le chantier avance d'une étape par discussion. Quand on demande « Lis
FAMILLES.md et fais ce qu'il dit » :

1. Prendre la **première étape non cochée** de la liste « Étapes », et
   elle seule. Relire « Décisions » : elles font foi.
2. Si l'étape tranche une question ouverte, mesurer les options et choisir ;
   noter le choix et sa raison dans « Décisions ».
3. Réaliser l'étape. Lancer tous les tests (`npm test`, tests navigateur).
   Ouvrir **le lecteur construit** dans un navigateur (Playwright) sur une
   figure plane, une figure 3D, une figure avec calcul formel, une avec
   tableur, une avec tortue, un `.dgp` et un `.ggb` : un découpage peut
   casser l'ordre des modules sans qu'aucun test unitaire ne le voie.
4. Mesurer avec l'outil de l'étape 1 : moteur initial d'une figure plane,
   chaque famille à part, et l'éditeur.
5. Mettre à jour ce mémo : étape cochée, avec la date, les poids mesurés et
   ce qui a été fait, en deux ou trois lignes.
6. Terminer par un court bilan et attendre le feu vert pour committer.

Ne pas ajouter d'étape à la liste : une question qui surgit se règle dans
l'étape en cours ou est notée « hors chantier ».

## Principes

- **Une famille est un ou plusieurs chunks chargés par `import()`**, qui
  s'enregistrent en s'important : constructeurs de `BUILDERS` (`dgo.ts`),
  fonctions de compilation de `dgp_formula.ts`, crochets du dessin. Le
  moteur ne garde que le registre et la détection.
- **La lecture d'une figure devient asynchrone en tête, synchrone
  ensuite** : on détecte les familles dont elle a besoin, on les charge, puis
  `readDgo` s'exécute comme aujourd'hui, sans `await` au milieu. Aucune
  figure n'est jamais dessinée à moitié en attendant une famille.
- **Pas de changement du format `.dgo`** tant que la détection depuis le
  contenu suffit (voir `DGO.md` : le format est purement additif).
- **L'éditeur importe toutes les familles statiquement** : un outil crée
  un objet sans attendre, et l'éditeur ne change ni de poids ni de
  comportement. Seuls le lecteur et le mode intégré y gagnent.
- **Les importeurs** (`dgp_commands`, `ggb_translate`), déjà chargés à la
  demande, peuvent importer les familles statiquement : une figure `.dgp`
  ou `.ggb` charge alors tout, ce qui est accepté.
- **Une classe générale ne nomme aucune classe d'une famille** : pas
  d'`instanceof sphere_object` dans `point_on_object`. La branche propre à
  une famille passe dans une méthode de la classe de cette famille
  (polymorphisme), ou dans un crochet que la famille installe en se
  chargeant. Ces méthodes relèvent du moteur, pas de l'éditeur.
- **Le registre coûte au plus 2 Ko** au moteur initial pour tout le
  chantier.

## Étapes

1. [ ] **Outil de mesure et de contrôle.** Un script `tools/size/` qui
   construit dans un dossier temporaire avec cartes de sources et
   manifeste (`build.manifest`), suit les imports statiques depuis
   `index.html`, et donne : le poids initial du lecteur (non compressé et
   gzip), sa répartition par fichier source, le poids de chaque famille.
   Il échoue si un module déclaré d'une famille se retrouve dans les
   imports statiques du lecteur. Liste des modules par famille dans le
   script. Aucun changement du moteur à cette étape.

2. [ ] **Ouverture asynchrone, sans encore rien découper.** Un module
   `src/families.ts` : `needFamilies(figure: Json): Promise<void>`, qui
   pour l'instant ne charge rien. Tous les chemins qui lisent une figure
   l'attendent avant `readDgo` : `importDgo` et ses appelants (`main.ts`,
   ouverture par dépôt de fichier, `?url=`), `embed.ts` (`DOCGEO_READY` et
   chaque figure envoyée par l'hôte), `fit.ts`, changement de page d'un
   classeur (`workbook.ts`), état élève (`figure_state.ts`). Trancher ici
   la détection : par les balises des entrées et la vue de la figure (3D
   ou plane), et pour les formules par les noms de fonctions qu'elles
   contiennent (tables de l'analyseur, qui reste dans le moteur), ou, à
   défaut, par un champ additif écrit à l'enregistrement. Le
   comportement ne change pas ; tous les tests passent.

3. [ ] **Premier lot : les feuilles de la 3D** (≈ 13 Ko). Modules que
   seul `dgo.ts` (et `point_on_object` pour `solid_part_object`) importe :
   `surface_gl` (chargé avec la première surface dessinée en WebGL),
   `net_object` et `net_vertex_object`, `solid_curve_object` et
   `cylinder_section_object`, `solid_part_object`. Leurs entrées de
   `BUILDERS` passent dans le chunk de la famille. Valide le mécanisme et
   l'ordre des modules dans le build sans toucher aux `instanceof`.

4. [ ] **Retirer les `instanceof` vers la 3D des classes générales.**
   Recenser les imports de `sphere_object` (13 modules),
   `polyhedron_object` (9), `revolution_object` (8), `hidden_line` (9),
   `parametric_surface_object`, `surface_object`, `plane_object`… dans les
   classes qui servent aussi en plan (`point_on_object`,
   `intersection_object`, `transformed_object`, `point_object`,
   `macro_object`, `list_object`, `grid_object`…). Remplacer chaque test
   par une méthode de la classe 3D, ou par un crochet installé par la
   famille (les parties cachées, `hidden_line`, ne sont calculées que dans
   une figure 3D : la droite, le segment, le point, le cercle et le
   polygone appellent un crochet nul en plan). Les `at(…, sphere_object)`
   de `BUILDERS` partent avec les constructeurs 3D. Poids du moteur au plus
   inchangé.

5. [ ] **La famille 3D entière** (≈ 72 Ko avec l'étape 3). Solides,
   surfaces, plans, sol (`grid_object`), axes 3D, occultation par le sol,
   parties de polyèdres (`polygon_part`), et les branches 3D sorties à
   l'étape 4. `vertex_object` reste dans le moteur : le sommet d'un
   polygone plan (`Vtx`) en dépend ; seule sa branche des polyèdres part. Détection : la
   vue de la figure est 3D. Vérifier ce que `projection.ts` garde pour le
   plan. Dans l'éditeur, passer une figure en 3D n'attend rien (familles
   importées statiquement).

6. [ ] **Le calcul formel** (≈ 17 Ko). `cas_formula`, `cas`,
   `cas_cache`, `algebraic_object`, `compileCas`, `cas_exact`,
   `locus_equation`. Détection : commande de calcul formel dans une
   formule, vue CAS, courbe algébrique, réponses en cache dans la figure.
   Le chargeur de Giac, déjà asynchrone, reste où il est. Mettre à jour
   `CAS.md` et la phrase « 16,8 Ko » d'`AGENTS.md`.

7. [ ] **Le tableur** (≈ 6 Ko). `sheet.ts`, aujourd'hui importé par
   `construction.ts`, `construction_object.ts`, `objects_collector.ts`,
   `fit.ts`, `cas.ts` et `dgo.ts` : inverser ces dépendances par un
   crochet. Détection : vue ou page tableur, référence de cellule dans une
   formule. Mettre à jour `TABLEUR.md`.

8. [ ] **Les calculs rares des formules** (≈ 6 à 8 Ko). Tortue (y
   compris sa palette et son cap, à sortir d'`expression_list_object`),
   équations différentielles, statistiques, recherche de zéros. La
   compilation d'un nœud appelle une fonction du registre, remplie par la
   famille. Détection par les noms de fonctions des formules.

9. [ ] **Les programmes** (facultatif, ≈ 15 Ko). Boutons, événements
   (« onchange », « ondrag »…), console, instructions de l'interpréteur et
   leur traduction en JavaScript. Ne le faire que si les étapes 1 à 8
   n'atteignent pas 90 Ko, ou si la mesure montre que les figures de
   DocEval n'ont presque jamais de programme. Une figure à clics sur les
   objets (événement `Evt` « click » qui change une expression, comme
   `symA_et_symC.dgo`) chargerait alors cette famille. Mettre à jour
   `BLOCS_BLOCKLY.md` s'il y a lieu.

10. [ ] **Bilan et règles durables.** Mesure finale (figure plane, chaque
    famille, éditeur). Dans `AGENTS.md` : le poids qui compte devient celui
    du moteur initial d'une figure plane, chaque famille mesurée à part ;
    tout nouveau code propre à la 3D, au calcul formel ou au tableur va
    dans sa famille, jamais dans une classe générale. Mettre à jour le
    mémoire « Build size ». Rien à changer au manuel : le chantier est
    invisible pour l'utilisateur.

## Risques connus

- **Ordre des modules** : un chunk chargé à la demande qui importe une
  classe avant `construction` a déjà cassé le lecteur construit, sans
  qu'aucun test ne le voie. Toujours tester le build dans un navigateur.
- **Imports circulaires** entre une famille et les classes générales :
  une famille importe le moteur, jamais l'inverse (contrôlé par l'outil de
  l'étape 1).
- **Mode intégré** : l'hôte ne doit recevoir `ready` qu'une fois les
  familles de la figure chargées ; une figure envoyée ensuite par l'hôte
  passe aussi par `needFamilies`.
- **Classeur** : une page peut avoir besoin d'une famille que la première
  page n'avait pas ; le changement de page attend ses familles.
- **Détection incomplète** : une famille manquante doit donner une erreur
  claire en développement, jamais une figure à moitié lue en silence. Les
  tests parcourent les figures de `tests/` et vérifient que chacune
  s'ouvre dans le lecteur construit.

## Décisions

(aucune pour l'instant)
