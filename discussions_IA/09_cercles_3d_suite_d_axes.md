# Cercles 3D autour d'une suite d'axes

Discussion du 26 novembre 2026. Les réponses de Claude Code y sont abrégées.

---

## MOI

Un utilisateur m'écrit qu'il « patauge sur les cercles 3D » :

> La doc dit `Cercle(d, P)` (une droite, l'axe, puis un point du cercle).
> Mais ça ne prend pas ; par contre ça accepte l'inverse (point, axe), mais
> ça ne l'affiche pas. Avec une séquence d'axes `LesAxes`, ça accepte avec
> des () ou des [] mais n'affiche rien :
>
> `b = Cercle(hMax, LesAxes[3])`
>
> `Séquence(Cercle((x(A), y(A), k*z(hMax)/45), LesAxes[k]), k, 0, n-1)`

Comprends-tu le problème ?

## CLAUDE CODE

Oui. Ce n'est pas un problème d'affichage, et la doc est juste : l'ordre
est bien `Cercle(d, P)`, l'axe puis le point.

- `Cercle(d, P)` fonctionne avec une droite nommée, ou avec
  `Élément(LesAxes, 3)`.
- En revanche, `Cercle(LesAxes[3], P)` était **refusé**. Dans un argument de
  commande, `LesAxes[3]` (comme `LesAxes(3)`) n'était pas lu comme une
  droite de la suite, mais comme une formule, c'est-à-dire comme un nombre.
- D'où le piège : dans l'ordre inverse, `Cercle(hMax, LesAxes[3])` était
  **accepté** comme `Cercle(centre, rayon)`, avec pour « rayon »
  `LesAxes[3]`, qui n'est pas un nombre. Le cercle était donc indéfini, et
  rien ne s'affichait.

Il y a deux bugs à corriger :

1. `L[n]` et `L(n)` doivent désigner l'élément de la suite quand elle
   contient des objets (des droites ici).
2. `Cercle(P, L[n])` ne doit pas être accepté avec une droite pour rayon :
   il faut une erreur plutôt qu'un cercle invisible.

## MOI

Oui, corrige.

## CLAUDE CODE

C'est corrigé, testé et commité, et le manuel est mis à jour dans les 12
langues (commande `Élément` de la page des commandes).

Quand `S` est une suite d'objets (droites, cercles…), on peut maintenant
écrire dans l'argument d'une commande :

- `S(n)`, compté à partir de **1**, comme dans GeoGebra ;
- `S[n]`, compté à partir de **0**, comme une formule lit une liste
  (`L[0]` est son premier point).

L'éditeur réécrit ces deux formes avec `Élément(S, n)`, qui compte à partir
de 1. Par exemple, `Cercle(LesAxes[k], P)` devient
`Cercle(Élément(LesAxes, k + 1), P)`. L'ordre inverse,
`Cercle(P, LesAxes[k])`, est maintenant refusé avec un message d'erreur.

La séquence de la figure s'écrit donc telle quelle :

```
Séquence(Cercle(LesAxes[k], (x(A), y(A), k*z(hMax)/45)), k, 0, n-1)
```

Il faut seulement mettre **l'axe en premier**, puis le point.
