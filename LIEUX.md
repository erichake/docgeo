# Lieux, enveloppes et macros — mémo de chantier

Ouvert le 2026-11-24, à partir des remarques d'un utilisateur sur
`EquationLieu`, `Enveloppe` et les macros. Rien n'est codé.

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

- [ ] **1. Le rayon mal écrit** (`src/import/locus_equation.ts`).
      `(${number(o.R)})^2` au lieu de `${number(o.R)}^2` : la requête
      contient `403225/100000^2`, un cercle 600 fois trop petit, dès que le
      rayon n'est pas entier. Parenthèses aussi au cas `C1`. Vérifié : la
      cardioïde devient juste.
      Test : un lieu et une enveloppe sur un cercle de rayon non entier
      (`tests/browser/cas_locus.test.ts`), et relire les autres nombres de
      ce fichier suivis de `^`. Les réponses fausses déjà enregistrées dans
      des `.dgo` sont rangées par requête : elles ne seront plus lues.

- [ ] **2. Arrondis et cas dégénérés** (même fichier ; lire `CAS.md`,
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

- [ ] **3. Pointes et croisements** (`trace`, `src/objects/algebraic_object.ts`).
      La courbe est cherchée par changements de signe sur une grille de
      8 px : les rebroussements de la deltoïde et de la cardioïde sont
      tronqués, et les branches qui se croisent mal reliées. Affiner les
      cellules près des points singuliers (cellules sans changement de signe
      où la courbe est proche, voisines d'un bout de courbe), sans toucher
      au coût des autres : la courbe est recalculée à chaque glissement et à
      chaque zoom. Mesurer le temps avant et après. Ce code est dans le
      moteur : viser moins de 1 Ko.

- [ ] **4. Le point mobile d'une macro** (`src/objects/locus_object.ts`,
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

- [ ] **5. Courbes paramétrées et coordonnées polaires.** Se fait par
      `PARAMETRIQUES.md` (son propre mémo et ses étapes) : la session dit à
      l'auteur de lancer « lis PARAMETRIQUES.md et fais ce qu'il dit ». À
      cocher ici quand `Courbe((1 + cos(t); t), t, 0, 2π)` fonctionne (point
      polaire `(r; θ)`, en plus du couple).

- [ ] **6. Macros dans les séquences.** Demande de l'utilisateur, jugée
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

- [ ] **7. Traduire les macros pour Giac** (`locus_equation.ts`). Un final
      d'application se construit depuis le corps de sa méthode, initiaux
      traduits comme des objets de la figure (doublures : `standIns`,
      `initialSlots`, `local` de `macro_object`), y compris quand le pilote
      est lui-même un final (étape 4). Vaut pour `EquationLieu`, `Enveloppe`
      et `Prove`. Cible : `Enveloppe(s, P)` de la macro DroiteSimson donne
      la deltoïde entière. Utile aux géométries de Moulton et de Hilbert que
      l'utilisateur veut explorer ; leurs droites brisées, qui ne sont pas
      algébriques, resteront hors de portée de Giac : le lui dire.

- [ ] **8. Manuel** — seulement quand l'auteur le dit (12 langues). À
      couvrir : dans la vue CAS, `g := Dérivée(f)` définit la fonction
      `g(x)`, et de même `g = Dérivée(f)` dans la Construction (commit
      `d6612ab9`) ; exemples de la cardioïde et de la deltoïde pour
      `EquationLieu` et `Enveloppe` ; lieu d'un objet par le point mobile
      d'une macro ; macros dans les séquences.

Après l'étape 4, l'auteur peut répondre à l'utilisateur : ses figures
étaient bien faites, il suffit de rouvrir son classeur.

## Avancement

(rien encore)
