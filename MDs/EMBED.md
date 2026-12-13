# Mode intégré de DocGeo

DocGeo peut être intégré dans une page hôte, dans une iframe, et piloté par un
protocole `postMessage`. La page hôte fournit la figure, lit ce que l'élève en
a fait et l'enregistre. Rien de ce protocole ne dépend d'une application hôte
particulière.

## Activation

```html
<iframe
    src="apps/docgeo/index.html?embed"
    style="width: 400px; height: 400px; border: 0"
></iframe>
```

En mode intégré :

- DocGeo n'affiche ni sélecteur de fichier ni avis d'import : l'hôte fournit
  la figure (requête `load`) et affiche lui-même les éléments non importés ;
- Cmd-S / Ctrl-S est sans effet (c'est l'hôte qui enregistre, requête `save`) ;
- la figure occupe toute la fenêtre de l'iframe ;
- un `.dgo` chargé est centré : la région enregistrée (`v.w` × `v.h`, voir
  `DGO.md`) est placée au centre de la fenêtre, au pixel près. Dans une iframe
  de la taille de cette région, la figure apparaît donc exactement comme elle
  a été enregistrée ;
- une figure chargée dans une fenêtre de largeur ou de hauteur nulle (iframe
  dont un ancêtre est en `display: none`) est placée au premier
  redimensionnement de la fenêtre vers une taille non nulle, exactement comme
  si `load` avait eu lieu à ce moment-là, avec ce qu'y ont changé les
  requêtes reçues entre-temps (`setState`, `lock`, `setHidden`, `view`,
  `setView`) ; `reset` et
  `setState` donnent ensuite ce même placement.

## Messages

Tous les messages sont des objets portant `docgeo: 1`, la version du
protocole. Une évolution incompatible changerait ce numéro.

- **Requête** de l'hôte : `{ docgeo: 1, id, type, ...paramètres }`.
  `id` est libre (nombre ou chaîne) et renvoyé tel quel.
- **Réponse** : `{ docgeo: 1, id, ok: true, result }` ou
  `{ docgeo: 1, id, ok: false, error }`, `error` étant un message en anglais.
- **Événement** spontané : `{ docgeo: 1, event, ... }`.

DocGeo n'accepte que les messages dont la source est sa fenêtre parente
(`event.source === window.parent`) et ignore tout autre message. Il répond à
`window.parent` avec `targetOrigin` `"*"`. L'hôte doit vérifier que les
réponses viennent de son iframe : `event.source === iframe.contentWindow`.

Les requêtes sont traitées une à une, dans l'ordre d'arrivée : l'hôte peut
envoyer `load` puis `frame` sans attendre la première réponse. Les
`ArrayBuffer` sont transférés, pas copiés, dans les deux sens : un
`ArrayBuffer` passé dans la liste de transfert n'est plus utilisable par
l'expéditeur.

## Événements

| `event`      | Quand                                                                                                                                                                                                                           | Données                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `ready`      | l'application est prête à recevoir des requêtes (aucune figure encore)                                                                                                                                                          | —                      |
| `change`     | à la fin d'une manipulation qui a changé l'état (relâchement d'un point, d'un curseur ou d'un cercle, case cochée, nombre saisi), jamais pendant le glisser ; pas après `load`, `setState`, `reset` ou `rebase`                 | —                      |
| `frame`      | le cadre a été déplacé ou redimensionné (fin du glisser), ou réduit pour tenir dans une fenêtre devenue plus petite                                                                                                             | `{ w, h }`             |
| `viewchange` | à la fin d'un zoom, d'un déplacement ou d'une rotation 3D de la vue (relâchement, molette ou pavé tactile arrêtés depuis 300 ms) ; pas après `load`, `setState`, `reset`, `setView` ni aucune requête qui reconstruit la figure | `{ view }` (`getView`) |

Après un `change`, l'hôte lit l'état ou la valeur voulue par une requête.

## Requêtes

| `type`      | Paramètres                                               | `result`                                                                                             |
| ----------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `load`      | `data` (`ArrayBuffer`), `format` (`dgo`, `dgp` ou `ggb`) | `{ unsupported: string[], axes, grid }` : la figure chargée devient la **figure de base**            |
| `save`      | —                                                        | `{ data: ArrayBuffer }` : le `.dgo` de la figure courante                                            |
| `targets`   | —                                                        | `[{ name, kind: "point" \| "expression", hidden, movable }]`                                         |
| `names`     | —                                                        | `string[]` : les noms de tous les objets de la figure, dans l'ordre de construction                  |
| `value`     | `name`                                                   | valeur de l'objet                                                                                    |
| `getState`  | —                                                        | état courant                                                                                         |
| `setState`  | `state`                                                  | `null` : repart de la figure de base, puis applique l'état, styles des programmes compris (`DGO.md`) |
| `reset`     | —                                                        | `null` : revient à la figure de base                                                                 |
| `rebase`    | —                                                        | `null` : la figure courante devient la figure de base, vue exceptée                                  |
| `lock`      | `except` (tableau de noms)                               | `null` : seuls les objets `movable` nommés restent manipulables                                      |
| `setHidden` | `name`, `hidden` (booléen)                               | `null` : cache ou montre le point ou l'expression, figure de base comprise                           |
| `rename`    | `names` (objet `{ ancien: nouveau }`)                    | `{ ancien: appliqué }` : renomme des objets, figure de base comprise                                 |
| `frame`     | `show` (booléen), `w`, `h` (entiers, pixels)             | `null` : affiche ou masque le cadre                                                                  |
| `view`      | `axes`, `grid` (booléens)                                | `null` : montre ou masque les axes et la grille de toutes les vues                                   |
| `getView`   | —                                                        | vue de chaque colonne de la figure (ci-après)                                                        |
| `setView`   | `view` (tableau, comme `getView`)                        | `null` : zoome, déplace et tourne les vues                                                           |

### `load`

Remplace la figure courante. `.dgp` et `.ggb` sont importés, `.dgo` est lu
(gzip ou JSON clair). `unsupported` liste les éléments non importés, qui sont
perdus (toujours vide pour un `.dgo`). `axes` et `grid` (booléens) disent
si la figure montre des axes, et une grille ou un sol 3D, dans l'une au moins
de ses vues : ce que `view` peut masquer. Un fichier malformé est refusé
(`ok: false`) : il ne reste alors aucune figure.

Une figure importée (`.dgp`, `.ggb`) est aussitôt remplacée par sa traduction
`.dgo` : la figure affichée est exactement celle que `save` enregistrerait,
et celle que `reset` et `setState` reconstruisent.

### `save`

Le `.dgo` de la figure **dans son état courant** (points déplacés, curseurs,
vue), sans modifier la figure de base. Quand le cadre est affiché, la vue
enregistrée est celle du cadre : `v.w` × `v.h` est la taille du cadre, et
l'origine et les positions en pixels sont recalées pour qu'une fenêtre de
cette taille montre exactement ce qu'il y avait dans le cadre, en 2D comme en
3D.

### `targets` et `value`

`targets` liste tous les points et toutes les expressions de la figure, cachés
compris, dans l'ordre de construction. `hidden` vaut `true` pour un objet
caché ou super-caché. `movable` vaut `true` quand une manipulation peut
changer la valeur de l'objet : point libre (punaisé compris), point sur objet,
expression de valeur constante (curseur, case à cocher, menu déroulant, nombre que modifie un
champ de saisie ou le glisser d'un point `Fp`, liste que change un programme). Ce sont les objets de l'état
(`DGO.md`, « État élève »), hors numéros de branche des intersections, qui ne
se manipulent pas directement, et hors rayons des cercles `C1` et vecteurs
libres `VecF`, qui ne sont ni des points ni des expressions. Un point construit (un orthocentre, par
exemple) n'est pas `movable`.

`value` renvoie :

- pour un point, `[x, y]` dans une figure plane et `[x, y, z]` dans une
  figure 3D (selon la figure, pas selon le point), dans la vue courante :
  pour un point punaisé, elles diffèrent donc de celles de l'état, prises
  dans la vue de base, dès que la vue a changé ;
- pour une expression, son nombre (0 ou 1 pour une case à cocher), ou ses
  nombres (`[re, im]` pour un complexe, coordonnées d'un vecteur) ;
- `null` pour un objet non défini, un nombre non fini ou une valeur non
  numérique (texte, liste).

Un nom qui ne désigne ni un point ni une expression est refusé.

### `getState`, `setState` et `reset`

L'état est décrit dans `DGO.md` (section « État élève ») :

```json
{ "M": [2.1, -0.4], "N": 0.35, "k": 31, "cb": 1 }
```

- `getState` renvoie les valeurs des objets modifiables qui diffèrent de la
  figure de base : points, expressions, numéros de branche des intersections
  rayons des cercles `C1` de rayon numérique (celui qu'un glisser du
  cercle change), coordonnées des vecteurs libres et formules des fonctions
  qu'un champ de saisie redéfinit (un texte), sous leur nom. Un point punaisé y figure par ses
  coordonnées dans la vue de base. Toute modification qu'une manipulation peut
  faire à la figure, hors vue et traces, s'y retrouve. État vide : figure non
  manipulée. La vue (zoom,
  déplacement, rotation 3D) n'en fait pas partie.
- `setState` reconstruit la figure de base avec ces valeurs, vue de base
  comprise. Un point sur objet de paramètre numérique y accepte aussi des
  coordonnées, celles que renvoie `value` : il est placé à l'endroit de son
  objet le plus proche (`DGO.md`, note 4 de l'état élève). `setState(getState())` sur la figure de base reproduit la figure
  à l'identique, traces exceptées. Un état malformé (nom inconnu, objet non
  modifiable, valeur de forme incorrecte) est refusé en entier : la figure
  n'est pas modifiée.
- `reset` reconstruit la figure de base, vue comprise (bouton « recharger »).

### `rebase`

`rebase` fait de la figure courante la figure de base : les valeurs des
objets de l'état (points libres et punaisés, points sur objet, expressions
constantes, numéros de branche, rayons des cercles `C1`, vecteurs libres)
deviennent celles de
la figure de base. Il sert à tirer une variante d'une figure : l'hôte applique
l'état de la variante par `setState`, puis `rebase`, et la variante se
comporte ensuite exactement comme une figure chargée :

- `getState` renvoie les différences avec la nouvelle base (état vide juste
  après `rebase`) ;
- `reset` revient à la nouvelle base ;
- `setState` repart de la nouvelle base, puis applique l'état, dont les
  valeurs remplacent celles de la base ;
- `value`, `targets` et `save` sont inchangés.

La vue de base n'est pas modifiée : un zoom ou un déplacement de la vue
courante n'entre pas dans la nouvelle base, et un point punaisé y garde ses
coordonnées dans la vue de base. Le verrouillage n'est pas modifié, aucun
`change` n'est émis. Plusieurs `rebase` se cumulent ; `load` remet la base
au fichier chargé.

### `lock`

`lock { except: [...] }` verrouille la **position des objets libres et
semi-libres** : les points libres et les points sur objet ne peuvent plus être
déplacés par l'utilisateur, sauf ceux nommés dans `except`. Ce qui change un
nombre reste toujours manipulable : curseurs, cases à cocher, champs de
saisie, panneaux, points `Fp`, rayons des cercles `C1`, et les vecteurs
libres, qui ne sont pas des cibles. Un objet verrouillé ne prend plus le pointeur, comme un point fixe : le glisser
commencé dessus agit sur ce qui se trouve dessous.

- Le zoom, la rotation 3D et le déplacement de la vue au bouton droit restent
  possibles, mais le glisser dans une zone vide d'une figure 2D (bouton gauche
  de la souris ou doigt) ne déplace plus la vue.
- `getState`, `setState`, `value`, `save` et `reset` fonctionnent comme sans
  verrouillage : `setState` peut notamment donner une valeur à un objet
  verrouillé. Aucun `change` n'est émis par `lock`.
- Le verrouillage survit à `reset`, à `setState` et à `rebase`. Il est levé par `load` :
  l'hôte renvoie `lock` après chaque `load`.
- Un nouveau `lock` remplace le précédent. `except` nommant tous les points
  `movable` ne verrouille que le déplacement de la vue.
- Un nom qui ne désigne ni un point ni une expression refuse la requête en
  entier, sans changer le verrouillage en cours.

Le verrouillage ne modifie pas la figure : `save` n'en garde aucune trace.

### `setHidden`

`setHidden { name, hidden }` change la visibilité (style `h` de `DGO.md`) du
point ou de l'expression `name` : `hidden: true` le cache (inchangé s'il est
déjà caché ou super-caché), `hidden: false` le montre. La modification
s'applique à la figure courante et à la figure de base : elle survit à
`reset` et `setState`, `save` l'enregistre et `targets` la reflète. Elle ne
fait pas partie de l'état et n'émet pas de `change`.

### `rename`

`rename { names: { A: "P", B: "Q" } }` renomme des objets de la figure,
quels qu'ils soient (points, droites, cercles, expressions…), pour tirer une
variante dont les noms changent aussi. Les objets se référençant par leur
rang, les formules, les textes dynamiques et les programmes suivent : seul le
nom change, étiquette comprise.

- Les renommages s'appliquent tous à la fois : échanger deux noms
  (`{ A: "B", B: "A" }`) est permis. Les nouveaux noms sont pris sans leurs
  espaces de début et de fin.
- Un nouveau nom que garde un objet non renommé, ou qu'un renommage
  précédent de la table a déjà pris, reçoit le premier suffixe libre `_1`,
  `_2`… (`B` → `B_1`, affiché B₁). `result` donne les noms appliqués,
  suffixes compris : l'hôte les emploie ensuite partout où il nomme ces
  objets.
- La modification s'applique à la figure courante et à la figure de base :
  l'état courant est gardé, sous les nouveaux noms, et `reset`, `setState`,
  `rebase` et `save` en partent ; le verrouillage et ce que `setHidden` a
  caché suivent les objets renommés. `targets`, `names`, `value`,
  `getState` et `lock` emploient ensuite les nouveaux noms. Aucun `change`
  n'est émis. Plusieurs `rename` se cumulent ; `load` remet les noms du
  fichier chargé.
- Un nom inconnu (`No object named …`) refuse la requête en entier, sans
  rien changer ; un nouveau nom vide ou qui n'est pas une chaîne aussi
  (`Invalid request`).
- Ne sont pas réécrits : les lignes de la vue CAS, les textes fixes, et, dans
  un classeur, les références des autres pages à ces objets.

### `view`

`view { axes, grid }` montre (`true`) ou masque (`false`) le repère de chaque
vue de la figure, pour qu'une figure conçue avec son repère, utile au
cadrage, s'affiche sans lui :

- `axes: false` masque les axes, leurs graduations et leurs nombres. En 2D,
  la grille reste affichée si elle l'était ; en 3D, le trièdre disparaît ;
- `grid: false` masque la grille, et le sol d'une vue 3D ;
- `true` laisse ce que la figure chargée affiche : une figure enregistrée
  sans axes ou sans grille ne les montre pas pour autant.

Le réglage survit à `reset`, `setState`, `rebase` et `rename` ; `load` le
remet à `{ axes: true, grid: true }`. Il ne fait pas partie de l'état et
n'émet pas de `change`. `save` enregistre la figure telle qu'elle est
affichée, repère masqué compris. La requête reconstruit la figure dans son
état courant (comme `setState`) : l'hôte l'envoie juste après `load`.

### `getView` et `setView`

La vue (zoom, déplacement, rotation 3D) ne fait pas partie de l'état. Une
page hôte peut cependant la garder, par exemple pour montrer une figure
attendue cadrée sur un détail. `getView` renvoie un tableau, un élément par
vue de la figure (`VUES.md`), dans l'ordre :

- `null` pour une vue tableur ou CAS ;
- pour une vue graphique, `{ o: [x, y], u, uy?, th?, ph? }` : `o` l'origine
  du repère en pixels **depuis le centre de la vue**, `u` les pixels par
  unité, `uy` ceux de l'axe Oy s'ils diffèrent (figure plane), et, pour une
  vue 3D, les angles θ et φ de la caméra (`th`, `ph`, comme dans `DGO.md`).

Repérée par rapport au centre, une vue garde le même contenu au centre
d'une fenêtre d'une autre taille, comme la figure chargée (centrée en mode
intégré).

`setView { view }` applique un tel tableau, de la même longueur que celui de
`getView`, `null` exactement aux vues tableur et CAS, `th` et `ph` exactement
aux vues 3D (sinon `Invalid request`, et la vue n'est pas modifiée). C'est
ce que ferait un zoom de l'utilisateur : les coordonnées des objets ne
changent pas (celles d'un point punaisé exceptées), l'état non plus, les
traces sont effacées, et aucun événement n'est émis. Le verrouillage de la
vue (`lk`, `lock`) ne s'y oppose pas.

Toute requête qui reconstruit la figure (`load`, `setState`, `reset`,
`rename`, `view`) revient à la vue de base : l'hôte envoie `setView` après
`setState`. `save` enregistre la vue courante.

L'événement `viewchange` signale la fin d'un changement de vue par
l'utilisateur, et donne la nouvelle vue (`view`, comme `getView`). Il n'est
pas émis tant que la vue est celle que la figure avait à sa dernière
reconstruction ou que `setView` a donnée.

### `frame`

`frame { show: true, w, h }` affiche par-dessus la figure un cadre façon
capture d'écran de `w` × `h` pixels, centré dans la fenêtre (réduit s'il ne
tient pas) :

- il se redimensionne par ses poignées (coins et milieux des côtés), et se
  déplace par le reste de ses bords ou par son étiquette, qui affiche ses
  dimensions ;
- l'extérieur est assombri, et la figure reste manipulable à l'intérieur comme
  à l'extérieur du cadre ;
- il reste dans la fenêtre, et mesure au moins 40 × 40 pixels.

`frame { show: false }` le masque. Le cadre est indépendant de la figure : il
reste affiché après un `load`.

Pour recadrer une figure déjà cadrée, l'hôte envoie `load` puis
`frame { show: true, w: v.w, h: v.h }` : figure et cadre étant centrés, le
cadre entoure exactement la région enregistrée.

### Erreurs

| `error`                          | Cause                                                         |
| -------------------------------- | ------------------------------------------------------------- |
| `Unknown request: …`             | `type` inconnu                                                |
| `Invalid request`                | paramètre absent ou de mauvais type                           |
| `No figure loaded`               | requête autre que `load` ou `frame` sans figure chargée       |
| `Invalid DGO file`, …            | fichier refusé par `load` (message du lecteur ou de l'import) |
| `No point or expression named …` | nom inconnu passé à `value`, `lock` ou `setHidden`            |
| `No object named …`              | nom inconnu passé à `rename`                                  |
| `Invalid state`                  | état refusé par `setState`                                    |

## Vue tableur

La figure montrée (la page `p` d'un classeur, `DGO.md`) peut avoir une vue
tableur, ou n'être qu'un onglet tableur (`TABLEUR.md`). DocGeo montre alors
DocCells dans une iframe de même origine, à l'adresse
`../doccells/index.html?embed&mode=student&lang=…`, relative à sa page : le
dossier `doccells/` doit être posé à côté de celui de DocGeo. Sans lui, la
vue affiche « ⚠ DocCells » et le reste de la figure fonctionne, ses
références aux cellules lues dans les valeurs enregistrées.

- L'élève peut saisir dans les cellules. Ces saisies ne font pas partie de
  l'état (`getState`, `setState`) et n'émettent pas `change`.
- `save` enregistre les cellules telles que l'élève les a laissées.
- `reset` et `setState` rendent les cellules de la figure de base ; `rebase`
  fait des cellules courantes celles de la figure de base.
- `value` d'un objet qui lit des cellules donne la valeur que DocCells
  calcule une fois le classeur chargé, et, avant, celle que donnent les
  dernières valeurs enregistrées dans le `.dgo`.
- En page web (`?fit`, ci-après), la vue tableur occupe sa part de la région,
  sans mise à l'échelle.

## Affichage réduit

L'hôte peut réduire l'iframe par une transformation CSS
(`transform: scale(…)`) en lui gardant sa taille logique `w` × `h` : la
manipulation à la souris et au doigt reste exacte.

## Page web (`?fit`)

Sans protocole, `index.html?fit=…&url=…` montre la figure de `url` (voir
`AGENTS.md`) dans l'iframe d'une page web ordinaire, comme le faisait
`responsive.php` de DGPad. C'est ce code que copie la commande « Intégrer
dans une page web… » de l'éditeur (`EDITOR.md`) :

```html
<iframe
    src="https://…/index.html?fit=548,470,88,72,729.43,97.24,37.441122&amp;url=https://…/thales.dgo"
    style="width:548px;max-width:100%;aspect-ratio:548/470;border:1px solid #ccc"
    allow="fullscreen"
    loading="lazy"
></iframe>
```

- L'éditeur entoure ce code de `<center>`, sauf si l'option « Centrer la
  figure » est décochée.
- La taille dans la page ne dépend que de `width`, écrite en premier : la
  hauteur suit par `aspect-ratio`, aux proportions du cadre, et
  `max-width:100%` garde la figure dans une page étroite. Les nombres de
  `fit` décrivent ce que montre la figure, pas sa taille : le lecteur met la
  région à l'échelle de l'iframe, quelle qu'elle soit.
- `fit=w,h,x,y,ox,oy,u` : la région `w` × `h` de la fenêtre de l'éditeur
  dont le coin est en (`x`, `y`), la figure y ayant son origine en
  (`ox`, `oy`) et `u` pixels par unité ; une figure 3D y ajoute les angles
  θ et φ de la caméra. Le lecteur ouvre la figure comme l'éditeur, lui
  donne cette vue, puis la reconstruit pour cette seule région (`describeDgo`
  puis `readDgo` centré, comme `save` avec le cadre) : la page montre
  exactement ce que contenait le cadre de l'éditeur, objets placés en pixels
  compris. Le fichier publié n'a donc jamais à être réenregistré pour un
  cadrage, et une même figure s'intègre avec des cadrages différents.
- Dans un classeur, la vue de chaque page, dans l'ordre des pages, la
  première après la région, les suivantes chacune après un `;` :
  `fit=w,h,x,y,ox,oy,u;ox,oy,u,θ,φ;…`. Chaque page est cadrée sur la même
  région la première fois qu'on l'affiche, puis retrouvée telle qu'on
  l'a laissée ; « réinitialiser » rend la page affichée telle qu'elle
  s'est ouverte. Une page sans vue valide prend la fenêtre où elle a été
  enregistrée.
- `fit` sans valeur (ou invalide) : la fenêtre enregistrée avec la figure
  (`v.w` × `v.h` d'un `.dgo`, les deux derniers nombres de `SetCoords` d'un
  `.dgp`), ce qui reproduit `responsive.php`.
- La région garde sa taille logique (`construction.fixedSize`, que
  `width` et `height` renvoient) : le `viewBox` du SVG la met à l'échelle de
  la fenêtre, proportions gardées, centrée, sur le fond de la figure. Le
  dessin reste net à toute taille, et les écarts d'un glisser (vue, vecteur
  libre) sont mesurés dans les unités du SVG.
- La molette fait défiler la page hôte ; Ctrl + molette et le pincement du
  pavé tactile zooment la figure.
- Une barre discrète, en haut à droite, visible au survol : réinitialiser
  (la figure telle que la page l'a ouverte), plein écran (seulement si
  l'iframe a `allow="fullscreen"`) et « Modifier la figure », qui ouvre
  `editor.html` avec les mêmes paramètres dans un nouvel onglet. `nobar`
  retire la barre, `noedit` ce dernier bouton ; ces paramètres viennent
  avant `url=`.
- Un fichier déposé sur l'iframe est ignoré.

La page de test `embed_test.html`, à la racine du projet et hors du build,
s'ouvre avec `npm run dev`.

## Éditeur intégré

`editor.html?embed&lang=fr` ouvre l'éditeur complet dans une iframe, piloté
par la page hôte. Ce mode s'active uniquement dans une iframe. Il reste
indépendant du lecteur et n'ajoute aucun code à celui-ci.

Il utilise les mêmes enveloppes `docgeo: 1`, vérification de la fenêtre
parente, réponses par `id`, transferts et traitement séquentiel que le
lecteur, avec deux requêtes :

- `load { data: ArrayBuffer, format: "dgo" | "dgp" | "ggb" }` remplace la
  figure et réinitialise l'historique et les panneaux. Il renvoie
  `{ unsupported: string[] }` ; `name` peut préciser le nom du document.
  Les éléments non importés sont aussi signalés dans l'éditeur.
- `save` renvoie `{ data: ArrayBuffer }`, la figure complète en `.dgo`,
  constructions nouvelles et objets cachés compris, après les opérations
  d'historique en cours. Il ne télécharge aucun fichier.

`ready` est émis après l'initialisation. Le bouton d'enregistrement et
Cmd-S / Ctrl-S émettent `{ docgeo: 1, event: "save" }` : l'hôte demande
alors `save`, puis enregistre le résultat dans son propre stockage.
Cmd-Maj-S / Ctrl-Maj-S garde le téléchargement d'une copie locale.
Le paramètre `url` n'est pas chargé dans ce mode : l'hôte fournit la figure.

Outils de l'élève (`KIOSQUE.md`) : sans paramètre `tools`, l'éditeur intégré
est celui du professeur, sans kiosque ni cadenas, avec « Préparer pour
l'élève ». `tools=…` en fait celui de l'élève : un kiosque sans aucune
sortie (ni cadenas ni réglage), qui ne change pas le jeu enregistré dans la
figure. Sa valeur est une liste séparée par des virgules d'identifiants
d'outils (`TOOL_IDS` de `src/editor/kiosk.ts`), d'interrupteurs (`input`,
`calc`, `library`), de jeux types (`grade6`, `middle`, `high`) et de noms
de macros de la figure : `editor.html?embed&tools=grade6,Tangent,input`.
Vide (`?embed&tools`), c'est le jeu de la figure chargée par `load` (tous
les outils si elle n'en a pas). Les figures que l'élève ouvre ou crée
gardent ce jeu. Le même paramètre vaut hors du mode intégré, avant `url=` :
`editor.html?tools=Segment,Circle&url=…`.

## Exemple

```js
const iframe = document.querySelector("iframe");
let id = 0;
const pending = new Map();

window.addEventListener("message", ({ source, data }) => {
    if (source !== iframe.contentWindow || data?.docgeo !== 1) return;
    if (data.event === "ready") start();
    else if (data.event === "change") onChange();
    else if (data.event === undefined) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        data.ok ? resolve(data.result) : reject(new Error(data.error));
    }
});

function request(type, parameters = {}, transfer = []) {
    return new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject });
        iframe.contentWindow.postMessage(
            { docgeo: 1, id, type, ...parameters },
            "*",
            transfer,
        );
    });
}

async function start() {
    const data = await (await fetch("figure.dgo")).arrayBuffer();
    await request("load", { data, format: "dgo" }, [data]);
    // A variant of the figure, which reset and getState then start from.
    await request("setState", { state: { B: [3, -2], k: 4 } });
    await request("rebase");
    // Only M can be moved.
    await request("lock", { except: ["M"] });
}

async function onChange() {
    const state = await request("getState");
    const value = await request("value", { name: "M" });
}
```
