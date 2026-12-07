# Export des figures pour l'édition

Chantier : permettre à ceux qui publient des livres, des manuels scolaires ou
des revues d'exporter les figures de DocGeo en illustrations vectorielles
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
- **Polices** : embarquées dans le PDF ; dans le SVG, textes convertis en
  tracés ou police déclarée, à trancher à l'étape 1.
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
fichier : aucun filtre CSS. Les opacités sont mélangées au fond blanc, pour
donner des gris pleins qui s'impriment mieux que des transparences.
L'option « gris » de l'impression emploie la même conversion.

Les hachures et les pointillés restent un choix de l'auteur, dans le style
de chaque objet.

## Hors de la fenêtre

- **Style d'ouvrage** : un jeu de réglages (polices, épaisseurs, taille des
  points, palette) appliqué à toutes les figures d'un ouvrage pour leur donner
  une identité graphique homogène. C'est un réglage de la figure, ou un
  fichier de style partagé, choisi une fois et non à chaque export.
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

- [ ] 1. Export SVG pur : `foreignObject` remplacés (textes, formules, champs),
      polices, groupes nommés, `.dgo` embarqué.
- [ ] 2. Dimensions physiques : largeur en mm, échelle réelle, épaisseurs et textes
      en points.
- [ ] 3. Niveaux de gris écrits dans le fichier, partagés avec l'impression.
- [ ] 4. Export PDF vectoriel, chargé à la demande.
- [ ] 5. Export PNG haute résolution.
- [ ] 6. Fenêtre « Exporter… » (réutilisant celle de l'impression) et ouverture des
      fichiers exportés comme figures.
- [ ] 7. Style d'ouvrage.
- [ ] 8. Export par lots en ligne de commande.
- [ ] 9. Manuel (12 langues) et mention de licence.

## Questions ouvertes

- Formules : MathJax en sortie SVG (lourd, chargé à la demande) ou tracés des
  glyphes de KaTeX ?
- Textes du SVG : convertis en tracés (rendu sûr, texte non modifiable) ou
  laissés en `<text>` avec police déclarée ?
- Bibliothèque PDF : écriture maison du SVG pur en PDF, ou svg2pdf.js et
  jsPDF ?

## Décisions

(Aucune pour l'instant.)
