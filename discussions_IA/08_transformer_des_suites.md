# Transformer des suites : vers les pavages hyperboliques

Discussion du 25 novembre 2026. Les réponses de Claude Code y sont abrégées.

---

## MOI

Un utilisateur me dit ceci dans un mail :

> Je voulais te dire une précision, dans ma tête, quand je parlais qu’il
> faudrait qu’il y ait les macros dans les séquences, j’étais encore « en
> mode DGPad », par macro j’entends surtout les transformations comme
> rotation homothétie inverses, qui sont maintenant des outils de DocGeo donc
> faut penser aux outils aussi, c’est le plus important.
>
> GGB permet de mettre ses outils et même ses macros dans les séquences,
> c’est comme ça que j’avalisait la nephroide avec ses cercles dans GGB pour
> montrer aux étudiantscqu’on pouvait mettre des macros perso dans ls
> séquences de GGB.
>
> Effectivement je pensais surtout aux applications genre objet initial un
> point objet final un point (en particulier pour le disque de Poincaré. Mais
> si on peut mettre des cercles et des arcs de cercles en objet final, on
> pourrait faire de la géométrie hyperbolique avec des séquences et fire des
> pavages bien plus simplement.

Comprends-tu ce qu'il voudrait ?

## CLAUDE CODE

Oui. Il a surtout besoin de répéter dans une suite des **transformations** :
les outils intégrés (rotation, homothétie, inversion…) et ses macros « un
point → un point ». Son but est le disque de Poincaré : avec des cercles et
des arcs comme objets finals, il pourrait faire des **pavages hyperboliques**
à coups de séquences.

L'étape 6 de `LIEUX.md` en couvre déjà une bonne partie. Je l'ai testé avec
un test temporaire, sans rien modifier au code.

**Ce qui marche.** Rotation, homothétie, symétrie et inversion d'un point de
la figure ou construit dans la ligne ; l'image de cercles, de segments,
d'arcs, de polygones et de droites par les outils ; les macros dont le final
est un cercle, composées ou non ; les suites imbriquées.

**Ce qui bloque.**

1. Un point écrit dans la ligne, ou un élément de liste, comme objet à
   transformer : `Rotation(A, (n, 1), 30)`, `Inversion(g, Élément(L, n))` et
   `MaMacro(A, (n, 1))` sont refusés.
2. Un terme non défini dans une suite de cercles : erreur JavaScript. Par
   exemple, `Séquence(Inversion(g, Droite((n, 1), (n, 2))), n, -1, 1)` plante
   en n = 0, quand la droite passe par le centre.
3. Une suite qui mêle droites et cercles : la nature est fixée à la
   création, les autres termes disparaissent ou sont dessinés faux. C'est
   gênant pour Poincaré, où les géodésiques passant par le centre sont des
   segments.
4. L'image d'un cercle, d'un segment ou d'un arc par une macro
   point → point dans une suite : refusée.
5. L'image d'une suite entière, ou d'un élément d'une suite de cercles :
   refusée. C'est pourtant ce qui rendrait les pavages simples.

Je commencerais par 1, 2 et 3. Ensuite 4 et 5, qui demandent une conception à
valider avec toi. Veux-tu que j'attaque 1 à 3 ?

## MOI

oui

## CLAUDE CODE

Les corrections 1 à 3 sont faites et testées, sans commit.

- **Point écrit dans la ligne, ou élément de liste** : accepté par les
  outils, dans une suite ou non, et par les macros point → point dans une
  suite.
- **Terme non défini** : plus d'erreur, il n'est simplement pas dessiné.
- **Droites et cercles mêlés** : chaque terme d'une suite d'inverses devient
  droite ou cercle (segment ou arc) selon qu'il passe ou non par le centre,
  y compris quand on glisse un point, pour un inverse d'inverse, un inverse
  tourné et dans une macro.

Deux tests ajoutés, qui échouent avec l'ancien code ; rendu contrôlé à la
capture dans le lecteur compilé. Suite navigateur : 1669 sur 1670 ; l'échec
est un test du tableur (15 s), qui passe relancé seul, et que j'attribue à la
charge sans l'avoir vérifié. Moteur : +1,1 Ko (406,4 Ko).

Veux-tu que je te propose une conception pour 4 et 5, et que je committe ce
qui est fait ?

## MOI

oui, committe et propose une conception pour 4 et 5

## CLAUDE CODE

C'est committé sur `master` (`fd3f44ac`, non poussé). Voici la conception.

**L'idée : un seul mécanisme.** Ce qui manque est un élément de suite vu
comme un objet. Si `Élément(S, n)` rend aussi un cercle, un arc, une
droite…, l'image d'une suite s'en déduit : `Inversion(g, S)` est la suite des
`Inversion(g, Élément(S, k))`.

- **Étape A : `Élément(S, n)` rend un objet**, de la nature de l'élément,
  employé partout où l'on peut écrire un objet dans une ligne, y compris
  `Inversion(Élément(G, i), P)`, où G est la suite des cercles générateurs
  d'un pavage.
- **Étape B : l'image d'une suite** (point 5), sur une ligne, qu'on peut
  retransformer et répéter :

    ```
    S1 = Séquence(Inversion(Élément(G, i), S0), i, 1, 3)
    S2 = Séquence(Inversion(Élément(G, i), S1), i, 1, 3)
    ```

    Termes à plat, 10 000 au plus par suite ; pas de nouvelle balise `.dgo`,
    mais un DocGeo plus ancien n'ouvrira pas ces figures.

- **Étape C : la macro point → point** (point 4) :
  `Séquence(MaMacro(A, Cercle(B, n)), n, 1, 5)` et `MaMacro(A, S)`. À chaque
  terme, le moteur choisit « droit » si trois images sont alignées, « rond »
  sinon ; une courbe quelconque est refusée.

Mes recommandations : polygones inversés échantillonnés une seule fois ; une
seule couleur par suite ; dans l'ordre A, B, C ; plafond de 3 Ko pour le
moteur. Le principal risque est la fluidité, que je mesurerais sur un vrai
pavage.

## MOI

Je valide. Tu vas faire tout le travail, ensuite tu t'occupes des manuels,
ensuite tu vas crééer dans le dossier "discussions_IA" un .md qui relate
cette discussion, et ensuite tu committes.

## CLAUDE CODE

Les trois étapes sont faites, et le manuel est à jour dans les 12 langues.

**Ce qui marche maintenant**

- `Élément(S, n)` est l'objet n° n d'une suite : segment, droite,
  demi-droite, cercle, arc, secteur, conique ou polygone.
- `T = Rotation(O, S, 60°)`, et de même avec les autres transformations, est
  la suite des images, pour une suite d'objets comme pour une liste de
  points. Elle se transforme à son tour, et se répète :
  `Séquence(Rotation(O, S, n*60°), n, 1, 5)`.
- `Séquence(Inversion(Élément(G, i), S), i, 1, 7)` pave pas à pas le disque
  de Poincaré.
- Les macros point → point donnent l'image d'un objet dans une suite, et
  celle d'une suite entière.

**Vérifications**

- Un pavage {7, 3} (trois inversions successives de 7 arcs, 2 800 arcs en
  tout) est juste à la capture dans le lecteur compilé, et prend 20 ms par
  glissement du centre.
- Huit tests ajoutés (`tests/browser/list_images.test.ts`), enregistrement et
  relecture compris. Les exemples du manuel ont été tapés dans l'éditeur
  compilé dans chacune des 12 langues, sauf ceux qui demandent une macro.
  Les traductions n'ont pas été relues par un locuteur.
- Suite complète : 310 tests unitaires sur 310, 1677 tests navigateur sur 1678. L'échec est le test du tableur déjà vu. Mon explication par la charge
  ne tenait pas : il échoue aussi en suite complète sur la version d'avant,
  et passe seul. Je n'en ai pas trouvé la cause.

**Ce qui n'est pas comme prévu**

- **Le moteur prend 4,9 Ko, et non 3** (411,3 Ko) : mon estimation était trop
  basse. Un premier allègement n'a rendu que 0,2 Ko.
- Une suite ne se désigne pas à la souris : pas d'outil, seulement la saisie.
- Hors suite, `Élément(S, n)` garde la nature qu'il avait à sa création ; il
  est non défini si l'élément en change.
- Pour une macro, c'est le premier élément de la suite qui décide si elle
  conserve droites et cercles.
