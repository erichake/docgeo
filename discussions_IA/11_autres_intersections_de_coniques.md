# Autres intersections de deux coniques

Discussion du 29 novembre 2026. Les réponses de Claude Code y sont abrégées.

---

## MOI

Ne code rien pour l'instant.

Je te donne en image un mail d'Yves, qui rédige un article pour
MathemaTICE. Il y montre une conique et un cercle qui se coupent en quatre
points I, J, K, L. Selon la position de la figure, I est
`Intersection(Cnk, Cerc, 1)` ou `Intersection(Cnk, Cerc, 3)` : les numéros
ne sont pas stables. Il propose :

> Comme DGPad conservait une intersection commune (un point de
> définition), on pourrait faire pareil avec les coniques : quand un cercle
> – ou une conique – a deux points d'intersection, on les garde, et les
> autres sont des « AutresIntersections ». […] Quand on a deux
> intersections, on les note, et les autres pourraient être
> AutreInterCnk(a, b, I, J, 1) et AutreInterCnk(a, b, I, J, 2), et s'il y
> en a 4, on en prend deux (dans l'ordre qu'il a actuellement) et on
> applique ça.

On a déjà beaucoup parlé de ces intersections cercle-conique et
conique-conique, et il s'avère important de ne pas opter pour la gestion par
continuité : il faut du déterminisme pour éviter de nombreuses situations
incohérentes. J'ai essayé de reproduire la figure d'Yves dans GeoGebra, et
il me semble que ce logiciel ne provoque pas ce comportement.

Dis-moi si tu comprends bien sa proposition, et si elle est pertinente et
faisable.

## CLAUDE CODE

**Ce que montrent ses captures.** Une intersection cercle-conique suit
aujourd'hui sa position précédente : elle n'est pas déterministe. Le numéro
écrit dans `Intersection(Cnk, Cerc, n)` n'est que le rang du point par
angle autour du centre de gravité des quatre, recalculé : I reste le même
point mais passe du numéro 1 au numéro 3.

**GeoGebra** suit lui aussi ces points par continuité : c'est fluide, mais
cela dépend du chemin parcouru.

**La proposition** prolonge `AutreIntersection` aux coniques : quand deux
points communs I et J sont connus, les deux autres sont définis par
rapport à eux.

**Elle est juste.**

- Avec deux points connus, le calcul est exact et déterministe : le
  faisceau des deux coniques contient une conique dégénérée, formée de la
  droite (IJ) et d'une autre droite, qui porte K et L. Ce sont deux racines
  ordonnées comme celles d'une droite et d'un cercle : elles ne s'échangent
  qu'à une tangence. C'est le cas des constructions de Hilbert d'Yves, où
  la conique passe par deux points du cercle.
- Avec un seul point connu, il reste trois racines, sans ordre stable.
- Sans point connu, prendre I et J « dans l'ordre actuel » ne fait que
  reporter le problème sur eux. Aucune numérotation de quatre racines n'est
  d'ailleurs à la fois déterministe et sans saut : une ellipse de même
  centre que le cercle, tournée d'un demi-tour, revient à la même figure
  avec ses points permutés, sans qu'ils se soient jamais confondus.

**Faisable et léger** : quelques dizaines de lignes dans le moteur, un ajout
additif au `.dgo`, et l'outil Intersection qui l'écrit quand deux points
sont déjà sur les deux courbes.

## MOI

Tu as compris. Tu peux donc coder.

## CLAUDE CODE

Fait.

- **`AutreIntersection(k, c, n, P, Q)`** : d'une conique et d'un cercle ou
  d'une conique, le point n (1 ou 2) parmi leurs deux points communs
  autres que P et Q. Le numéro est placé avant les points, car
  `AutreIntersection(a, b, P)` existe déjà et l'éditeur refuse qu'une forme
  de commande commence une autre.
- **Calcul** par le faisceau, sans suivi : le n° 1 est celui depuis lequel,
  en allant vers le n° 2, P est à gauche. Ces numéros ne changent que là où
  les points se confondent, ou l'un avec P. Indéfinis si P ou Q n'est pas
  sur les deux courbes.
- **Outil Intersection** : dès que deux points de la figure sont sur les
  deux courbes, il écrit `AutreIntersection` pour les autres croisements.
  Avec quatre croisements et aucun point, il fait les deux premiers par
  `Intersection(k, c, n)` et les deux autres par `AutreIntersection` de
  ceux-ci. Ces deux premiers restent suivis par continuité.
- **Vérifié** : un point de définition qui fait deux tours redonne
  exactement les mêmes positions, sans saut ; le `.dgo` relu est identique.
  Quand le cercle passe de quatre à deux croisements, I et J restent sur
  les deux points réels, K et L deviennent indéfinis, sans doublon.
- **Bug corrigé en route** : deux croisements de même abscisse (toute
  figure symétrique par rapport à un axe horizontal, ou un cercle et une
  ellipse de même centre) étaient perdus. Chaque point est maintenant
  affiné par la méthode de Newton sur les deux coniques à la fois.
- **Poids du moteur** : +1,2 Ko.

## MOI

Fais le manuel, et commit.

## CLAUDE CODE

Manuel (« Saisie » et « Menu Outils ») dans les 12 langues, commit.

## MOI

Fais un .md reprenant cette discussion dans le dossier « discussions_IA »,
puis un autre commit.
