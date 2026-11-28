# Enveloppe d'une droite et angle orienté

Discussion du 28 novembre 2026. Les réponses de Claude Code y sont abrégées.

---

## MOI

Quand j'ouvre le fichier « Essai Lieu elementaire.dgo », j'obtiens la
figure suivante :

    O = (-4.6451, -1.463)
    c1 = Cercle(O, 4.786)
    A = Point(c1, 0.3552)
    M = Point(c1, 0.9925)
    k = Curseur(2, 7, 2)
    α = Angle(A, O, M)
    AngleDouble = k*α
    B = Rotation(O, A, AngleDouble)
    drtAB = Droite(A, B)
    d = Lieu(drtAB, M)
    f = Enveloppe(drtAB, M)

Pourquoi l'enveloppe de la droite n'est pas tracée ? Pourquoi ne s'est-elle
pas créée quand j'ai appliqué l'outil « Lieu » ?

## CLAUDE CODE

Il n'y a pas de bug : l'enveloppe est créée et calculée, mais elle se
réduit à un point, le point A. Quand M bouge, A ne bouge pas : toutes les
positions de `Droite(A, B)` passent par A, et l'enveloppe d'un faisceau
de droites concourantes est leur point commun. Les 1000 points calculés
pour `d` sont tous égaux à A. La page « Par Symetrie » a le même défaut
(B symétrique de A par rapport à (OM)) : Giac y répond `x = …, y = …`,
le point A.

L'outil Lieu a bien créé `d = Lieu(drtAB, M)` : pour une droite, `Lieu`
calcule son enveloppe, comme dans DGPad.

Pour une cardioïde (k = 2) ou une néphroïde (k = 3), il faudrait la droite
(MB) et un angle α orienté (0 à 360°). L'éditeur ne sait pas orienter un
angle : je peux ajouter une case « Angle orienté ».

## MOI

Ce que tu me dis est bien alambiqué… Je viens de faire la figure dans
GeoGebra en utilisant la commande « Enveloppe » et cela fonctionne. Tu peux
tester. J'aimerais que le comportement soit le même dans DocGeo.

## CLAUDE CODE

Je l'ai refaite dans GeoGebra : je n'obtiens pas de courbe.

| Construction | `Enveloppe` dans GeoGebra |
|---|---|
| `B = Rotation(A, k α, O)`, `Droite(A, B)` | `?` |
| `B = Rotation(A, k α, O)`, `Droite(M, B)` | `?` |
| `B = Symétrie(A, Droite(O, M))`, `Droite(A, B)` | `x = 4`, la tangente en A |
| `B = Symétrie(A, Droite(O, M))`, `Droite(M, B)` | une cardioïde |

Peux-tu m'envoyer ton `.ggb` ?

## MOI

Mince, non, tu as raison : la même figure dans GeoGebra donne la même
erreur (`Enveloppe(drtAB, M) = ?`).

## CLAUDE CODE

DocGeo fait donc comme GeoGebra : la droite (AB) tourne autour de A fixe,
il n'y a pas d'enveloppe. Pour la courbe attendue, la droite (MB) ; mais
dans DocGeo, `Angle(A, O, M)` n'est pas orienté (0 à 180°) : au-delà du
demi-tour, B part en −k·u au lieu de k·u. Avec un angle orienté, le test
donne bien la cardioïde et la néphroïde. J'ajoute la case ?

## MOI

Oui.

## CLAUDE CODE

Case « Angle orienté » ajoutée dans les propriétés d'un angle (rubrique
Angle) : cochée, l'angle va de 0 à 360° dans le sens direct (`ao` à 1,
déjà dans le format `.dgo`) ; décochée, de 0 à 180°. Ce qui dépend de
l'angle est recalculé, le changement s'annule. Éditeur seulement, test
dans `editor_properties.test.ts`.

## MOI

Ah mais non ! Je ne veux pas remplacer la droite (A, B) par la droite
(M, B) ! Je veux que cela fonctionne avec l'existant ! Un indice : dans une
même figure où le point A est fixé, cela fonctionne très bien !

## CLAUDE CODE

La figure qui marche (« pour Yves1.dgo ») ne diffère pas par A fixé, mais
par le point qu'on fait tourner :

| | pour Yves1 (marche) | Essai Lieu (ne marche pas) |
|---|---|---|
| Image | `Nt = Rotation(O, Mt, k*ang)` : le point mobile | `B = Rotation(O, A, k*α)` : le point fixe A |
| Droite | `Droite(Nt, Mt)` : ses deux points bougent | `Droite(A, B)` : passe toujours par A |
| Enveloppe | une courbe | le point A |

Aucun logiciel ne peut tracer de courbe avec la construction actuelle.
Pour retrouver « pour Yves1 », il faut `B = Rotation(O, M, AngleDouble)`
**et** la droite (MB).

## MOI

Est-ce utile pour d'autres figures de garder la case « Angle orienté » ?

## CLAUDE CODE

Oui :

- les angles importés de DGPad (option 0–360°) et de GeoGebra (orientés
  par défaut) l'ont déjà, sans qu'on puisse la changer dans l'éditeur ;
- elle compte dès qu'un angle entre dans un calcul et peut dépasser 180°
  (rotation d'un angle mesuré, `k*α`, tour complet) ;
- elle ne coûte presque rien, dans l'éditeur seulement.

Limite : le mode « toujours rentrant » de GeoGebra (180 à 360°), gardé à
l'import, n'est pas réglé par la case.

## MOI

On la garde. Fais le manuel, archive cette discussion et commite.

## CLAUDE CODE

Manuel (page Propriétés, ligne Angle) dans les 12 langues, `EDITOR.md`
(« Marques d'angles »), cette archive, commit.
