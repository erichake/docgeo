# Export des figures pour l'édition

Chantier terminé le 2026-12-07. Il permettait à ceux qui publient des
livres, des manuels scolaires ou des revues d'exporter les figures de DocGeo en illustrations vectorielles
prêtes pour la mise en page (InDesign, Illustrator, Affinity, Scribus…).

## Pourquoi DocGeo s'y prête

Le dessin de DocGeo est en SVG de bout en bout. L'impression
(`src/editor/print.ts`) clone déjà ce SVG, en retire les contrôles et règle
le cadrage. Mais un SVG bon pour le navigateur n'est pas encore un fichier que
les logiciels de mise en page acceptent tels quels :

- les textes et formules sont dessinés en HTML dans des `foreignObject`
  (KaTeX, `src/objects/latex.ts`, `panel_object.ts`), qu'Illustrator et
  InDesign perdent ;
- le niveau de gris de l'impression est un filtre CSS (`filter: grayscale(1)`),
  ignoré hors du navigateur ;
- les polices ne sont pas embarquées : le rendu change d'un poste à l'autre ;
- les tailles sont en pixels d'écran, sans dimension physique.

Autre argument face à GeoGebra : sa licence soumet tout usage commercial à un
contrat, y compris l'emploi de ses figures dans un manuel non universitaire,
vendu ou non (geogebra.org/license). Les images produites avec DocGeo doivent
être déclarées libres de droits, y compris pour un usage commercial.

## Mode d'emploi d'une session

Le chantier avance une étape par discussion. Quand on demande « Lis
EXPORT.md et fais ce qu'il dit » :

1. Prendre la **première étape non cochée** de la liste « Étapes », et
   elle seule. Relire « Décisions » : elles font foi.
2. Si l'étape tranche une question ouverte, mesurer les options (poids,
   rendu) et choisir ; noter le choix et sa raison dans « Décisions », et
   retirer la question.
3. Réaliser l'étape avec ses tests unitaires. Vérifier le rendu : avec
   Playwright, l'export (rasterisé) comparé à l'écran sur quelques figures de
   `tests/` (textes, formules, champs, lieux, 3D) ; un SVG exporté ne doit
   contenir aucun `foreignObject`.
4. Mesurer le poids du build : lecteur inchangé, éditeur initial au plus
   +2 Ko par étape, parties chargées à la demande mesurées à part.
5. Mettre à jour ce mémo : étape cochée, avec la date, le poids mesuré et
   ce qui a été fait, en deux ou trois lignes.
6. Terminer par un court bilan et attendre le feu vert pour committer. Ne
   pas toucher au manuel avant l'étape 9.

Ne pas ajouter d'étape à la liste : une question qui surgit se règle dans
l'étape en cours ou est notée « hors chantier ».

## Principe : une fenêtre simple

L'export ne doit pas devenir une usine à gaz. La plupart des exigences de
l'édition ne sont pas des options : elles sont faites une fois pour toutes,
sans rien demander. La fenêtre « Exporter… » n'a que trois réglages :

```
┌─ Exporter ─────────────────────────────────────┐
│ Format    (•) SVG  ( ) PDF  ( ) PNG             │
│ Taille    [ 80 ] mm de large                    │
│           [ ] Échelle réelle : 1 unité = [1] cm │
│ Couleurs  (•) Couleur  ( ) Noir et blanc        │
│                                                 │
│ [aperçu du cadrage]                             │
│                         [Annuler] [Exporter]    │
└─────────────────────────────────────────────────┘
```

- **Format** : SVG, PDF ou PNG. Avec PNG seulement, une ligne de plus pour la
  résolution (300 dpi par défaut).
- **Taille** : largeur en mm, ou échelle réelle (une unité du repère égale à
  une longueur donnée sur le papier), qui fixe alors la largeur. L'échelle
  réelle n'est pas proposée en 3D.
- **Couleurs** : « Noir et blanc » signifie **niveaux de gris** (voir plus
  bas), pas de remplacement automatique des couleurs par des hachures.
- **Aperçu** : le cadrage serré automatique, comme celui de l'impression,
  dont la fenêtre est réutilisée plutôt que d'en créer une seconde.

## Ce qui est toujours fait, sans réglage

- **SVG pur** : aucun `foreignObject`. Textes en éléments `<text>`, formules
  converties en tracés, champs et menus des figures remplacés par leur valeur
  écrite.
- **Polices** : formules en tracés ; textes en police déclarée, nommée
  sans être embarquée dans le PDF (décisions 2 et 10).
- **Structure** : un groupe `<g>` par objet, nommé comme l'objet, pour que le
  graphiste puisse retoucher la figure. Lieux et courbes simplifiés (pas de
  milliers de segments là où quelques centaines suffisent à la précision de
  l'impression).
- **Source embarquée** : le `.dgo` de la figure glissé dans les métadonnées du
  SVG, du PDF et du PNG, pour rouvrir et corriger la figure lors d'une
  réédition. DocGeo ouvre ces fichiers comme une figure.
- **Dimensions physiques** : épaisseurs de trait et corps de texte exprimés en
  points, indépendants du zoom de l'écran et de la taille choisie. Sans style
  d'ouvrage, l'aspect à l'écran est gardé (1 px = 0,75 pt).

## Niveaux de gris

Le « Noir et blanc » convertit chaque couleur réelle du dessin (traits,
remplissages, textes, images) en son gris de même luminance, écrit dans le
fichier : aucun filtre CSS. Les opacités sont gardées (décision 8).
L'option « gris » de l'impression emploie la même conversion.

Les hachures et les pointillés restent un choix de l'auteur, dans le style
de chaque objet.

## Hors de la fenêtre

- **Style d'ouvrage** : un jeu de réglages (polices, épaisseurs, taille des
  points, palette) appliqué à toutes les figures d'un ouvrage pour leur donner
  une identité graphique homogène. C'est un fichier de style partagé, choisi
  une fois et non à chaque export (décision 13).
- **Export par lots** : un dossier de `.dgo` exporté en SVG, PDF ou PNG d'un
  coup, en ligne de commande, pour les ouvrages de plusieurs centaines de
  figures. Mêmes réglages que la fenêtre.
- **Licence** : une phrase dans le manuel et dans « À propos » : les images
  exportées sont libres de droits.

## Poids et place dans le code

L'export relève de l'éditeur (`src/editor/`), comme l'impression. Le lecteur
n'en reçoit rien. La conversion des formules en tracés et l'écriture du PDF
sont chargées à la demande, au premier export, et n'entrent pas dans le build
initial de l'éditeur. AGENTS.md interdit pour l'instant les fonctions
d'export : y ajouter l'exception de ce chantier avant de commencer.

## Étapes

- [x] 1. Export SVG pur : `foreignObject` remplacés (textes, formules, champs),
      polices, groupes nommés, `.dgo` embarqué. Fait le 2026-12-07
      (`src/editor/export.ts`, `glyphs.ts`) : page reconstruite comme pour
      l'impression, mise en page HTML relue dans le navigateur, styles
      calculés écrits en attributs, cadrage serré, lieux simplifiés ; menu
      « Exporter… » qui enregistre directement le SVG, en attendant la
      fenêtre de l'étape 6. Poids : lecteur +0,2 Ko (découpage des modules,
      sans code), éditeur initial +1,1 Ko, à la demande 17,2 Ko de code et
      les polices woff de KaTeX qu'emploient les formules (336 Ko sur le
      disque pour les 20, mises en cache par l'éditeur installé).
- [x] 2. Dimensions physiques : largeur en mm, échelle réelle, épaisseurs et textes
      en points. Fait le 2026-12-07 : `exportSvg(figure, { width | unit })`
      en mm (décision 7), cadre écrit en mm ; réglages offerts à l'étape 6.
      Poids : lecteur inchangé, éditeur initial +0,2 Ko (`drawn` qui garde
      les textes entiers), export à la demande 18,1 Ko (+0,9 Ko).
- [x] 3. Niveaux de gris écrits dans le fichier, partagés avec l'impression.
      Fait le 2026-12-07 (`src/editor/gray.ts`, décision 8) : couleurs
      calculées et images réécrites en gris, avant la mise à plat de
      l'export et dans l'aperçu de l'impression, qui perd son filtre CSS ;
      `exportSvg(figure, { gray })`. Poids : lecteur inchangé, éditeur
      initial +0,3 Ko, à la demande 1,6 Ko partagés, export 18,2 Ko.
- [x] 4. Export PDF vectoriel, chargé à la demande. Fait le 2026-12-07
      (`src/editor/pdf.ts`, décisions 9 et 10) : `exportPdf(figure,
    options)` écrit le SVG pur en PDF 1.7, `.dgo` en fichier joint ;
      vérifié avec Ghostscript et le moteur de macOS (textes, formules,
      champs, lieux, 3D, dégradés, images). Poids : lecteur et éditeur
      initial inchangés (export +0,1 Ko), PDF à la demande 13,5 Ko
      (6,5 Ko gzip), éliminé du build tant que l'étape 6 ne l'appelle pas.
- [x] 5. Export PNG haute résolution. Fait le 2026-12-07 (décision 11) :
      `exportPng(figure, { dpi, …options })` rasterise le SVG pur, 300 dpi
      par défaut, résolution et `.dgo` écrits dans le PNG ; rendu vérifié
      face à l'écran (textes, formules, champs, lieux, 3D, gris). Poids :
      lecteur et éditeur initial inchangés, export à la demande +1,0 Ko,
      éliminé du build tant que l'étape 6 ne l'appelle pas.
- [x] 6. Fenêtre « Exporter… » (réutilisant celle de l'impression) et ouverture des
      fichiers exportés comme figures. Fait le 2026-12-07 (décision 12) :
      `export_window.ts`, cadre partagé `showWindow` de `print.ts` ; SVG,
      PDF ou PNG exportés rouverts par l'éditeur (`exported.ts`). Poids :
      lecteur +8 octets (filtre du dépôt), éditeur initial +0,7 Ko, à la
      demande fenêtre et export 22,0 Ko, PDF 13,5 Ko, lecture 0,6 Ko.
- [x] 7. Style d'ouvrage. Fait le 2026-12-07 (décision 13) : fichier de
      style JSON ouvert ou enregistré dans la fenêtre d'export, gardé par
      l'éditeur ; police, corps, traits, points et palette appliqués à
      l'export seul (`exportSvg(figure, { style })`). Poids : lecteur
      inchangé, éditeur initial +0,3 Ko (messages), à la demande fenêtre et
      export 26,2 Ko (+4,1 Ko), gris partagés +38 octets.
- [x] 8. Export par lots en ligne de commande. Fait le 2026-12-07
      (décision 14) : `npm run export -- <dossiers ou .dgo> --format …
      --width … --scale … --dpi … --gray --background --style … --out …`
      (`tools/export/`), 36 figures de `tests/dgo` en 4 s (SVG), 5,5 s (PNG).
      Poids : lecteur et éditeur inchangés (aucun fichier de `src/` touché).
- [x] 9. Manuel (12 langues) et mention de licence. Fait le 2026-12-07 :
      section « Exporter pour l'édition » de `demarrage.html#exporter`,
      capture `exporter.webp`, menu Fichier de `interface.html` ; phrase de
      licence dans le manuel et dans « À propos » (`images_free`). L'export
      par lots, qui tourne depuis le dépôt (décision 14), reste hors du
      manuel. Poids : lecteur inchangé, éditeur initial +0,3 Ko.

## Décisions

1. **Formules en tracés des glyphes de KaTeX**, pas MathJax : le rendu reste
   exactement celui de l'écran (MathJax mettrait en page autrement, pour
   plusieurs centaines de Ko). Chaque glyphe est placé où le navigateur l'a
   mis, lu dans la police woff de KaTeX (contours TrueType, lus par
   `glyphs.ts`) ; un caractère absent de la police reste en `<text>`.
2. **Textes en `<text>` avec leur police déclarée** (Verdana, Helvetica…),
   pas en tracés : le graphiste peut les corriger et les restyler (style
   d'ouvrage), ces polices sont partout, et le navigateur ne donne pas le
   fichier d'une police du système. Une ligne de texte par `<text>`, placée
   au début de la ligne mesurée.
3. **Fidélité aux applications de mise en page** : seulement des attributs
   SVG 1.1 (aucun `style`, aucune classe), couleurs `#rrggbb` et opacité à
   part, `xlink:href`, images embarquées ; les halos (`paint-order`) en deux
   textes, `dominant-baseline` remplacé par un décalage, les cercles à trait
   non dilaté (`vector-effect`) en tracés. Les champs n'écrivent que leur
   valeur (une case à cocher reste dessinée, un curseur de panneau est
   omis) ; ombres de texte et soulignements ne sont pas exportés. Le fond
   de la figure non plus, par défaut : posée dans la page d'un ouvrage,
   elle n'y fait pas de rectangle plein. La case « Couleur de fond » de
   la fenêtre d'export (`--background` en lots) le peint, en un `rect`
   sous le dessin de chaque vue (cadrage serré pour une vue, colonne pour
   plusieurs), de la couleur de cette vue, en gris si demandé, pas changée
   par la palette d'un style d'ouvrage ; ses images de fond ne sont pas
   exportées.
4. **Groupes nommés** : `id` de l'objet écrit comme Illustrator écrit le nom
   d'un calque (`A'` → `A_x27_`), un doublon suffixé `-2`.
5. **Source embarquée** : le `.dgo` de la page (gzip) en base 64 dans
   `<metadata><docgeo:dgo xmlns:docgeo="urn:docgeo:dgo">`.
6. **Lieux et courbes** : tracés de segments simplifiés (Ramer-Douglas-
   Peucker, tolérance 0,05 px), nombres arrondis au centième.
7. **Dimensions physiques** : le SVG reste en pixels CSS (`viewBox`), son
   cadre `width`/`height` en mm, d'où 1 px = 0,75 pt pour les épaisseurs et
   les corps. Une largeur ou une échelle réelle (d'après l'unité en x de la
   première vue) zoome la figure comme la molette, pas son dessin : unités
   et origines des repères (3D comprise), et places des objets posés à
   l'écran, multipliées par k. Marges, étiquettes, points et textes ne
   grandissant pas, k est cherché par sécante sur la largeur du cadrage
   serré (5 rendus au plus), le cadre recevant ensuite la largeur exacte.
   Si les textes font l'essentiel de la largeur (le zoom n'y change presque
   rien), le rendu d'avant ce zoom inutile est gardé, mis à l'échelle :
   seul cas où traits et textes quittent leur taille d'écran. Un texte qui
   se montre en partie est cadré entier, jamais coupé.
8. **Niveaux de gris** : le gris d'une couleur est celui de sa luminance
   relative (sRGB linéarisé, coefficients 0,2126, 0,7152, 0,0722), écrit
   dans le style de chaque élément avant que l'export ne lise les styles
   calculés ; les images sont redessinées en gris (PNG). Les opacités ne
   sont **pas** mélangées au fond blanc, contrairement au premier plan :
   un remplissage rendu opaque cacherait ce qu'il recouvre (cercles d'un
   diagramme de Venn, arêtes cachées d'un solide, grille et axes sous un
   polygone). `gray.ts` n'importe pas `dom.ts`, qui chargé à la demande
   couperait en deux le bloc du lecteur qui le contient.
9. **PDF écrit maison** depuis le SVG pur, pas jsPDF et svg2pdf.js (plus de
   350 Ko minifiés, qui ne règlent pas les polices) : ce SVG ne contient
   que `g`, tracés et formes simples, `text`/`tspan`, `image`, `clipPath`
   et dégradés (inventaire des 294 figures de `tests/`), tous en
   attributs. Tracés en `m l c h` (arcs et quadratiques en Béziers
   cubiques), transformations en `cm`, opacités en `ExtGState`, groupe
   transparent en XObject de formulaire, dégradés en motifs de
   `shading` (matrice suivie depuis la page), leurs opacités en masque
   doux de luminosité, images en RVB et masque doux. Un trait d'épaisseur
   quasi nulle, que PDF dessinerait au plus fin, est omis. Le `.dgo`
   gzip est joint au PDF (`figure.dgo`, `/EmbeddedFiles` et `/AF`).
10. **Polices du PDF nommées, non embarquées** : le navigateur ne donne
    pas le fichier d'une police du système (décision 2). Chaque police est
    déclarée TrueType par son nom (`Verdana,Bold`…, génériques en Arial,
    TimesNewRoman, CourierNew), avec les largeurs que le navigateur mesure,
    et chaque suite de caractères est placée où le navigateur la met
    (`getStartPositionOfChar`) : une police substituée garde la place du
    texte. Codage WinAnsi, les autres caractères (Ω, π, →…) dans ses codes
    libres par `Differences` (`uni03A9`), d'autres polices du même nom au
    besoin ; `ToUnicode` pour copier le texte.
11. **PNG rasterisé par le navigateur** depuis le SVG pur (image SVG
    dessinée dans un canevas à la taille de la résolution, pas un
    agrandissement de pixels), fond transparent comme le SVG (sauf « Couleur de
    la figure »). Résolution
    déclarée dans un bloc `pHYs` (remplaçant celui du navigateur, s'il en
    écrit un) ; `.dgo` gzip en base 64 dans un bloc `tEXt` de mot-clé
    `docgeo:dgo`, comme dans les métadonnées du SVG.
12. **Fenêtre d'export** : le cadre de celle de l'impression (réglages à
    gauche, aperçu à droite), ses champs et sa case « Niveaux de gris »,
    plutôt que « Noir et blanc » : même mot, même effet que l'impression.
    Largeur vide = taille de l'écran (montrée en indication) ; échelle
    réelle seulement si la première vue est un plan. L'aperçu est le SVG
    exporté lui-même, en image à sa taille physique (réduite pour tenir),
    sur un damier qui montre sa transparence, avec ses dimensions en mm et, en PNG, en pixels. Les fichiers exportés
    (SVG, PDF, PNG) s'ouvrent comme des figures dans l'éditeur seulement
    (sélecteur, dépôt, onglets), pas dans le lecteur ni comme fichiers
    associés de l'application installée : ouvrir toutes les images PNG ne
    doit pas revenir à DocGeo. Un fichier sans figure est refusé avec un
    message.
13. **Style d'ouvrage en fichier partagé**, pas en réglage de la figure : un
    seul fichier pour les centaines de figures d'un ouvrage, que l'export
    par lots reprendra, et une figure ne change pas d'un ouvrage à l'autre
    (le `.dgo` embarqué reste le sien). C'est du JSON (`{"docgeo": "style",
    "font", "text", "line", "point", "palette"}`), tailles en points, lu et
    contrôlé (`readStyle`) : la police n'admet que lettres, chiffres,
    espaces, virgules, apostrophes et tirets, sûre dans la règle CSS qui
    l'impose. La case « Style d'ouvrage » de la fenêtre d'export déplie ses
    champs, que l'éditeur garde (`localStorage`), et ouvre ou enregistre ce
    fichier. Appliqué à l'export seul, sur la figure redessinée : la police
    par une règle CSS posée avant la mise en page (formules exclues,
    toujours en glyphes de KaTeX) ; corps, traits et points en proportion
    de la valeur **la plus fréquente** de la figure (corps, épaisseur hors
    points, diamètre des points), pas du défaut de leur type : figures de
    DGPad (traits de 1), de GeoGebra et de DocGeo prennent la même allure,
    et un trait que l'auteur a épaissi le reste en proportion ; le contour
    des points suit les traits. Les textes de DGPad (`Html`), mis en page
    par leur auteur, gardent leur corps mais prennent la police. Palette :
    une couleur saturée (chroma ≥ 32 sur 255) prend celle de la palette la
    plus proche en teinte, mêlée de blanc si elle était pâle (clarté
    > 191, remplissages) pour le rester ; gris, opacités et images gardés ;
    les niveaux de gris s'appliquent ensuite (`gray.ts` change une couleur
    par une fonction quelconque, le gris par défaut).
14. **Export par lots par l'éditeur sans fenêtre** : l'export a besoin de
    la mise en page du navigateur (textes, formules, polices), d'où une
    commande Node (`tools/export/export.mjs`) qui sert l'éditeur par Vite
    et le pilote dans Chromium par Playwright, comme le générateur du
    manuel, et appelle les fonctions de la fenêtre (`exportSvg`,
    `exportPdf`, `exportPng`) avec ses réglages : `--scale` (cm par unité)
    pour les figures dont la première vue est un plan, `--width` ou la
    taille de l'écran pour les autres, `--style` relu par `readStyle`.
    Un dossier est lu avec ses sous-dossiers, leur arborescence gardée
    sous `--out` (à côté des figures par défaut) ; chaque page d'un
    classeur donne un fichier numéroté (`nom-2.svg`) ; une figure illisible
    est signalée sans arrêter les autres, et la commande sort en erreur.
    Elle tourne depuis le dépôt : une diffusion autonome (paquet npm) est
    hors chantier.
