# Le viaduc de Millau en 3D

Discussion du 29 novembre 2026. Les réponses de Claude Code y sont abrégées.

---

## MOI

Au lancement du logiciel Cabri-Géomètre, une figure célèbre était celle du
Golden Gate, qui simulait la 3D.

J'ai mis ici une archive zip, dans laquelle j'ai mis trois photos du viaduc
de Millau et un fichier SketchUp de ce viaduc (par contre ce fichier montre
un viaduc rectiligne, alors que le vrai viaduc est courbe…).

Je me demandais si à partir de cela tu pouvais élaborer une figure 3D DocGeo
qui pourrait représenter ce merveilleux viaduc ?

## CLAUDE CODE

La figure est prête, sur le Bureau : `ViaducMillau.dgo`, 2 Ko. C'est une
vraie 3D, pas une simulation comme le Golden Gate de Cabri : on la tourne
au clic droit.

**Données réelles**, prises de mémoire plutôt que dans le fichier SketchUp,
à vérifier : travées de 204 m + 6 × 342 m + 204 m, hauteurs des 7 piles
dans la liste `H = [94.5, 244.96, …]` (en mètres), tablier courbe de rayon
20 km (`R = 200`, l'unité étant l'hectomètre), pente de 3,025 %.

**Ce qu'elle contient :**

- les piles, évasées vers le bas, qui se dédoublent en deux fûts sous le
  tablier ; les pylônes en Y renversé de 87 m ;
- 154 haubans, 11 paires par pylône, en éventail dans le plan central ;
- la vallée du Tarn, une surface `sol(x, y)` ajustée pour passer sous le
  pied de chaque pile ;
- deux voitures sur un curseur animé, un ciel en dégradé, un cartouche de
  données.

Chacun des objets s'écrit en une ligne dans l'éditeur : les piles, le
tablier et les haubans sont des `Séquence` imbriquées, construites sur la
courbe `axe` du tablier.

**Éclairage.** Le moteur ne trie pas les faces de plusieurs objets selon la
profondeur. La « couleur dynamique » des séquences y supplée : chaque face
est éclairée par un soleil fixe, et devient transparente quand elle est
tournée à l'opposé de la caméra (sa formule lit `theta()` et `phi()`).

**Bogue du moteur trouvé en route** : une figure qui contient une surface
`z = g(x, y)` ne s'ouvre pas en perspective. Elle plante sur « Map maximum
size exceeded ». Voulez-vous que je le corrige ?

## MOI

Oui, corrige le bogue de la perspective.

## CLAUDE CODE

Corrigé. En perspective, la caméra est à 10 unités de l'origine : elle se
trouvait ici au milieu du viaduc. Les morceaux du relief proches d'elle, ou
derrière elle, prenaient à l'écran des tailles énormes, et la grille des
cellules d'écran du moteur explosait. Seule la partie de la surface située
devant la caméra est maintenant dessinée, et ses triangles ne sont plus
rangés que dans les cellules de la fenêtre. Un test de non-régression
reproduit le plantage.

## MOI

Oula… En mode perspective, j'ai surtout toute une série de « glitch » quand
je pivote le repère…

*(Capture : haubans en faisceaux, pylône géant, bandes de tablier en
travers de la vue.)*

## CLAUDE CODE

Le défaut est général, pas propre au relief. La caméra était à 10 unités
fixes de l'origine, quel que soit le zoom : environ 400 pixels à l'échelle
par défaut. Dès qu'une figure dépassait cette taille, une partie passait
derrière la caméra et s'affichait à l'envers.

- **Distance de la caméra en pixels**, comme dans GeoGebra (2 500 pixels) :
  2 000 pixels. Zoomer ne fait plus entrer la caméra dans la figure.
- **Points derrière la caméra**, ou presque contre elle : ils ne sont plus
  dessinés. Un objet qui passe derrière elle disparaît au lieu de se
  retourner.

Conséquence pour les figures existantes : la perspective est nettement plus
douce, et s'accentue quand on zoome. Le changement est noté dans `DGO.md`,
à la clé `pe`.

## MOI

Ok. Quelques remarques :

1. Selon le zoom et le déplacement de la vue, on peut arriver à des images
   dans lesquelles les piliers semblent suspendus dans les airs, et pendant
   le déplacement, on a l'impression que le pied des piliers « glisse » sur
   le sol, ce qui n'est pas trop réaliste.
2. Ton idée des voitures est excellente. Elle me donne une idée : tu
   pourrais mettre un curseur « vitesse maxi » (compris entre 70 et 110), et
   des voitures rouleraient indéfiniment à une vitesse prise aléatoirement
   entre 70 km/h et 110 km/h (130 km/h est en infraction…). Il y aurait donc
   plusieurs points bleus et rouges, qui disparaissent arrivés aux
   extrémités du viaduc, mais avec d'autres qui arrivent.

## CLAUDE CODE

**1. Piles suspendues.** Deux causes, toutes deux dans la surface
`sol(x, y)` : elle n'est dessinée que dans une boîte qui suit la vue (d'où
des piles sur fond de ciel), et son maillage est recalculé à chaque
déplacement (d'où le sol qui bouge sous les pieds).

- `sol` est cachée et ne sert plus que de fonction d'altitude.
- Le relief est un bloc fixe de 32 × 18 facettes d'un hectomètre, posé sur
  `sol`. La grille est parcourue du plus loin au plus proche selon l'angle
  de vue (ses bornes lisent `phi()`) : les collines proches recouvrent les
  plus lointaines, sans tri de profondeur. Les facettes sont éclairées par
  le même soleil que les piles.
- Des bords en terre font de la vallée un bloc, comme une maquette. Toujours
  à l'avant, ils sont dessinés en dernier.
- Le Tarn devient un ruban d'eau de 50 m au fond de la vallée : en trait,
  les facettes opaques le masquaient.

**2. Circulation.**

- Un curseur « Vitesse maximale » va de 70 à 110 km/h.
- Dans chaque sens, une voiture entre environ toutes les 8 s, à une vitesse
  tirée entre 70 km/h et la vitesse maximale, et disparaît au bout du
  viaduc : une douzaine à la fois par sens, en temps réel, pilotées par un
  curseur `temps` caché et animé.
- Les tirages « aléatoires » sont des fonctions fixes du numéro de la
  voiture, périodiques : le cycle se referme sans saut au bout d'une heure.
  Revers : bouger le curseur change la vitesse de toutes les voitures, et
  celles qui sont sur le viaduc font un bond.

**Fluidité** (mode développement) : 17 ms par pas de rotation, 60 images/s
pendant l'animation. Il a fallu écrire le calcul des positions directement
dans les séquences : le moteur recalcule le tracé d'une fonction même
cachée, et une fonction qui lisait le temps faisait tomber l'animation à
18 images/s.

## MOI

Ok, commit.

## CLAUDE CODE

Fait sur `master` : le correctif de la perspective, avec son test et sa
note dans `DGO.md`. La figure reste sur le Bureau, hors du dépôt.

---

## Pistes laissées ouvertes

- Ne plus recalculer le tracé d'une fonction cachée (gain net quand une
  figure s'en sert comme d'une fonction auxiliaire), en veillant aux points
  posés sur une courbe cachée, qui ont besoin de ce tracé.
- Le Tarn et les piles restent dessinés par-dessus tout le relief : une
  colline proche qui devrait en cacher une partie ne le fait pas.
