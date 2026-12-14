# Kiosque — outils choisis par l'enseignant — mémo de chantier

Ouvert le 2026-12-13. Conception décidée avec l'auteur le même jour
(« Décisions de l'auteur »). Étapes 1 à 6 faites le 2026-12-13 :
chantier terminé.

Objectif : le professeur crée une figure et choisit les outils et les
commandes que verra l'élève (au collège, pas de coniques). L'élève qui
l'ouvre ne voit que ceux-là : un **mode kiosque**, pas un système
sécurisé. Un élève qui veut tricher le peut ; il ne doit pas tomber
dessus par hasard, et sa triche doit se voir. Le professeur, lui, ne doit
jamais être gêné pour retrouver tous ses outils.

Contre-modèle : la « Barre d'outils personnalisée » de GeoGebra (dialogue
à part, deux listes abstraites, sens du glisser qu'on ne devine pas :
glisser un outil vers la colonne « Outils » le retire de la barre).

Tout relève de l'éditeur (`src/editor/`, règles de `EDITOR.md`). Le
lecteur n'a pas d'outils : il ignore le champ du `.dgo`, **0 octet** pour
lui.

## Ce que l'auteur fait

1. Dire « lis KIOSQUE.md et fais ce qu'il dit » dans une session ouverte
   sur `docgeo_MAIN`.
2. Trancher les questions qu'une étape soulève : la session les pose, puis
   reporte les réponses dans ce mémo.
3. Demander les commits quand une étape est acceptée.

## Mode d'emploi de ce mémo

Une session qui reçoit « lis KIOSQUE.md et fais ce qu'il dit » :

1. lit les documents de « À lire avant de coder » ;
2. fait la **première étape non cochée** de « Étapes », et seulement
   celle-là, sauf si l'auteur demande d'enchaîner ;
3. pose ses questions à l'auteur **avant** de coder quand un choix de
   conception n'est pas tranché ici ;
4. à la fin de l'étape : tests (`npm run test`), `npx tsc --noEmit`,
   poids mesuré par `npm run build`, essai dans le navigateur de
   l'éditeur construit ;
5. coche l'étape ici, avec la date, ce qui a été fait, ce qui reste, le
   poids avant/après du moteur, du lecteur et de l'éditeur ;
6. ne committe pas sans demande (commits en anglais, sur `master`) ;
7. ne touche pas au manuel (`public/tutorials/`) ni à `npm run manual`
   avant que l'auteur le dise : noter dans l'étape « Manuel » ce qu'il
   faudra couvrir.

La liste des étapes est figée : une question nouvelle se règle dans une
étape existante ou est notée « hors chantier ».

## À lire avant de coder

- `EDITOR.md` : « Anneau d'outils », « Palette d'outils », « Menu des
  outils », « Langage textuel », « Intégration dans une page web ».
- `DGO.md` : « Règles d'évolution » (ajout pur), avant d'écrire le champ.
- `EMBED.md` : le mode intégré de l'éditeur (`editor.html?embed`).
- `MACROS.md` : macros de la figure et bibliothèque.
- `src/editor/tools.ts` (familles, `Item`, `Tool`), `src/editor/palette.ts`.

## Décisions de l'auteur (2026-12-13)

### Le professeur choisit dans la palette elle-même

- **Mode « Préparer pour l'élève »** : un bouton de l'en-tête de la palette
  la fait passer en réglage. Chaque outil devient un interrupteur : un clic
  le garde ou le retire ; retiré, il reste à sa place, pâle et barré, et
  revient d'un clic. Une **case à cocher au titre de chaque famille** la
  garde ou la retire entière en un clic (à moitié cochée si la famille est
  en partie gardée) ; le reste du titre replie ou déplie la zone, comme
  hors du mode. Une famille retirée reste visible, pâle, pour être remise
  d'un clic. Ce qu'on voit est ce que l'élève aura, aux mêmes places
  et avec les mêmes icônes.
- **Points de départ**, en tête du mode : « Tout », « Rien », des jeux
  types (« 6ᵉ », « Collège », « Lycée »…) et **« Les outils de cette
  figure »**, qui coche exactement les outils que demande la construction
  (les outils qui écrivent les commandes de ses objets).
- **Macros de la figure** : des outils comme les autres, que le
  professeur peut donner à l'élève (un outil « Carré » fabriqué par lui).

### Les commandes suivent les outils

- Le catalogue est unique : autoriser un outil autorise sa commande dans
  la ligne de saisie et sa complétion. Pas de seconde liste.
- **Toute ligne écrite passe par le même filtre** : ligne de saisie,
  réécriture d'une ligne de la construction, définition dans les
  propriétés. Une commande interdite est refusée par un message simple ;
  la complétion ne la propose pas.
- En plus des familles, quelques interrupteurs globaux pour ce qui n'est
  pas un outil : ligne de saisie, expressions et calcul, bibliothèque de
  macros. Les programmes et la 3D sont déjà des familles.

### Ce que voit l'élève

- La palette ne montre que les outils gardés ; les familles vides
  disparaissent.
- L'anneau, s'il est autorisé, garde ses **places fixes, avec des trous**
  (l'élève retient la place des outils).
- La complétion ne propose que les commandes permises ; l'onglet de la
  bibliothèque de macros est absent.

### Où vit le jeu d'outils

- **Dans la figure** : un champ ajouté au `.dgo` (ajout pur, `DGO.md`),
  liste d'identifiants d'outils indépendants de la langue, plus les
  interrupteurs globaux. Le lecteur l'ignore.
- **Par la page hôte** : `?outils=…` dans l'adresse de l'éditeur, ou le
  mode intégré (DocTools, DocShare), impose un jeu sans toucher à la
  figure.

### Sortir du kiosque : un contexte, pas un mot de passe

- **Figure servie par une page hôte** : la vraie séparation. Côté élève,
  kiosque **sans aucune sortie** ; côté professeur, jamais de kiosque,
  tous les outils et le mode « Préparer pour l'élève ».
- **Fichier ouvert directement dans l'éditeur** : un **cadenas fermé**
  dans l'en-tête de la palette. Un clic demande confirmation (« Afficher
  tous les outils ? Le professeur a choisi les outils de cette figure. »)
  et rend tous les outils. L'enregistrement garde le jeu d'outils : la
  figure rouvre en kiosque. Pour le professeur qui revient à sa figure,
  un clic.
- **Pas de mot de passe** : il ne protégerait rien (le `.dgo` se lit) et
  serait un cauchemar (oublié, figure partagée entre collègues).
- **Pas de trace** (retenue à l'étape 4, retirée le 2026-12-13) : le
  cadenas ne sait pas qui l'ouvre. Un professeur qui l'ouvre pour
  retoucher sa figure l'aurait marquée, et chaque copie distribuée aurait
  montré la marque : le piège que le chantier devait éviter.

### Identifiants et portée (étape 1, 2026-12-13)

- Un identifiant par **bouton de la palette**, en anglais : le nom
  interne de sa commande, ou un nom propre quand plusieurs boutons
  écrivent la même commande (repris des noms d'icônes : `PointOn`,
  `CircleRadius`, `ReflectLine`…). Liste figée par un test.
- **Un jeu pour tout le fichier** : clé `ks` à la racine, à côté de `pg`
  dans un classeur (`DGO.md`). Pour des jeux différents, des fichiers
  différents.

### Le collage passe par le filtre (2026-12-13)

Proposé par l'auteur pendant l'étape 1 : des objets collés d'une autre
figure sont comparés aux commandes permises (balise de chaque entrée →
sa commande dans le catalogue) ; s'il y en a une interdite, le collage
est refusé par un message simple. Fait à l'étape 2, avec le filtre des
lignes écrites.

### Le filtre (étape 2, 2026-12-13)

- **Par bouton** : une forme d'une commande est permise si un bouton gardé
  l'écrit : avec seulement « Cercle (centre et point) », `Cercle(A, 3)`
  est refusé. Une forme qu'aucun bouton n'écrit suit les boutons de sa
  commande (la sphère de rayon donné suit « Sphère ») ; une commande sans
  bouton (Côté, Sommet, Foyer, Liste, Suite, Intégrale…) suit
  l'interrupteur « expressions et calcul ».
- **« Expressions et calcul »** couvre toute ligne qui n'est ni un appel
  de commande ni un point libre : `a = 3`, `A = (x(B) + 1, 2)`,
  `f(x) = x²`, `y = 2x + 1`, inégalités, listes `{…}`, vue CAS. Les nombres
  et formules en argument d'une commande (`Cercle(A, 2a)`) restent permis :
  seuls comptent les objets créés.
- **« Ligne de saisie »** décide de toutes les lignes écrites : coupé, la
  ligne de saisie disparaît, sa zone entière avec elle (un seul trait sous
  l'en-tête de la construction), les lignes de la construction et la
  définition des propriétés passent en lecture seule (les programmes
  restent l'affaire de la famille « Programmes »). Pendant le réglage, la
  couper la laisse à sa place, pâle et bordée de pointillés, comme un outil
  retiré ; « Expressions et calcul » et « Bibliothèque de macros » n'ont
  rien de visible à montrer ainsi.
- **Anneau** : il reste la préférence du menu Affichage, sans
  interrupteur. Un clic dans le vide ou au croisement de deux objets ne
  crée un point que si l'outil « Point » est gardé.

### « Préparer pour l'élève » (étape 3, 2026-12-13)

- **Jeux types** (validés par l'auteur ; ils règlent aussi les
  interrupteurs) :
  - **6ᵉ** : Point, Point sur objet, Intersection, Milieu, Segment,
    Droite, Demi-droite, Perpendiculaire, Parallèle, Médiatrice, Cercle
    (centre et point), Cercle (centre et rayon), Compas, Polygone, Angle,
    Symétrie axiale ; aucun interrupteur.
  - **Collège** : 6ᵉ, plus Bissectrice, Angle de mesure donnée, Tangente,
    Centre, Cercle circonscrit, Centre du cercle circonscrit, Centre de
    gravité, Orthocentre, Centre du cercle inscrit, Arc, Demi-cercle,
    Polygone régulier, Symétrie centrale, Translation, Rotation,
    Homothétie et, en 3D, Sphère, Cylindre, Cône, Cube, Prisme, Pyramide,
    Section, Patron ; ligne de saisie.
  - **Lycée** : tout sauf la famille « Programmes » et « Nouvelle
    macro » ; ligne de saisie, expressions et calcul.
- **Accès** (2026-12-13, décision de l'auteur) : « Préparer pour
  l'élève… » est le premier article du menu Outils, quand aucun kiosque ne
  s'applique ; il ouvre la palette en réglage. La toque de l'en-tête ne
  reste que dans une iframe (pas de barre de menus, ni onglets ni
  cadenas) : avec onglets, cadenas, toque et croix, l'en-tête de 244 px
  ne tenait pas sur une ligne. Les onglets prennent la place libre et
  rétrécissent au besoin (texte en 12 px quand le cadenas est là : seul le
  grec abrège alors « Macros »). Manuel : `menu-outils.html#eleve` et la
  ligne du menu Outils d'`interface.html` (12 langues), captures
  régénérées. Poids : moteur et lecteur inchangés, éditeur initial +515 o.
- **Pas de jeux du professeur dans le navigateur** : une figure modèle
  sert de réserve, « Les outils de cette figure » couvre le cas courant.
- **Après « Valider »**, le professeur garde tous ses outils, sans trace
  (comme cadenas ouvert) ; le jeu est écrit dans la figure, qui rouvre en
  kiosque.
- **Interrupteurs** : trois cases à cocher en tête du mode, sous les
  points de départ. Valider un jeu qui garde tout (outils, macros de la
  figure, interrupteurs) retire `ks` de la figure : pas d'autre bouton
  pour retirer le kiosque.

### Cadenas (étape 4, 2026-12-13)

- Le cadenas est dans l'en-tête de la palette dès que le fichier a un jeu
  d'outils : **fermé**, kiosque appliqué ; **ouvert**, tous les outils
  (après le cadenas ou « Valider »). L'ouvrir demande confirmation ; le
  refermer, sans confirmation, rend la vue élève (le professeur voit ce
  qu'aura l'élève).
- **Confirmation** (2026-12-13, demande de l'auteur) : « Annuler » y est
  le bouton principal, qui a le focus (option `cautious` de `confirmed`).
- **Trace retirée** (2026-12-13, décision de l'auteur) : la marque `o: 1`
  et le petit cadenas ouvert sont supprimés (voir « Pas de trace »). Pour
  un élève sans aucune sortie, le lien `tools=` ou le mode intégré.

### Page hôte (étape 5, 2026-12-13)

- **Paramètre d'adresse `tools`** (en anglais, comme `embed`, `lang`,
  `url`), avant `url=` : sa présence fait le côté élève, kiosque **sans
  aucune sortie** (ni cadenas, ni marque, ni « Préparer »), en mode intégré
  comme dans un lien direct. Sa valeur : identifiants d'outils,
  interrupteurs, jeux types (`grade6`, `middle`, `high`, combinables :
  `tools=grade6,Tangent`) et noms de macros de la figure, séparés par des
  virgules. Vide, le jeu de la figure que donne l'hôte (`load`, ou `url=`
  au démarrage). Le jeu imposé ne touche pas au `ks` de la figure et reste
  quand l'élève ouvre ou crée une autre figure.
- **Mode intégré sans `tools`** : côté professeur, jamais de kiosque, pas de
  cadenas ni de marque, « Préparer pour l'élève » toujours là. Pas de
  paramètre propre à la requête `load`.
- Hors mode intégré et sans `tools` : le cadenas de l'étape 4.

### Fuites acceptées

Ce qui contourne le kiosque sans le chercher vraiment n'est pas bouché
s'il faut pour cela du code : éditer le `.dgo` à la main, enregistrer la
figure depuis le lecteur (`index.html`, qui ignore `ks` et l'omet : 0
octet pour lui). Le kiosque n'est pas une sécurité.

## Étapes

- [x] **1. Identifiants et format.** Identifiant stable de chaque outil
  (un `Tool` n'en a pas : nom interne de sa commande, surcharge ou
  libellé ; macros de la figure par leur nom), champ du `.dgo` (lire
  `DGO.md`), lecture et écriture, aller-retour testé. Le lecteur ignore
  le champ, mêmes octets.
- [x] **2. Kiosque élève.** Palette filtrée, familles vides retirées,
  anneau à trous, filtre de toutes les lignes écrites, du collage et de
  la complétion, interrupteurs globaux, onglet de la bibliothèque masqué.
- [x] **3. « Préparer pour l'élève ».** Mode réglage de la palette
  (interrupteurs par outil, case à cocher par famille), points de départ dont « Les
  outils de cette figure », jeux types (contenu validé par l'auteur).
- [x] **4. Cadenas et trace.** Cadenas de la palette, confirmation,
  marque dans le `.dgo`, cadenas ouvert à la réouverture.
- [x] **5. Page hôte.** `?outils=…` et mode intégré (`EMBED.md`) : côté
  élève sans sortie, côté professeur sans kiosque.
- [x] **6. Manuel.** Dans les 12 langues, sur l'ordre de l'auteur.

## Avancement

- **Étape 1 (2026-12-13).** Chaque `Tool` a un `id` (`src/editor/tools.ts` :
  nom de la commande, ou nom propre donné par `labelled`) ; un bouton de la
  palette a celui de son premier outil, plus `NewProgram` pour le bouton
  « Nouveau programme ». `src/editor/kiosk.ts` : `TOOL_IDS`, `readKiosk`
  (tolérant : identifiants inconnus et valeurs mal formées ignorés, `ks`
  qui n'est pas un objet = pas de kiosque), `kioskEntry`. Champ `ks` à la
  racine du fichier (`DGO.md`, « Racine »), lu à l'ouverture d'un `.dgo`
  dans l'éditeur (`openFile`, par où passent aussi la page hôte, les
  fichiers récents et le brouillon), remis à `null` pour une nouvelle
  figure, une `.dgp` ou une `.ggb`, écrit à chaque enregistrement, et dans
  « Enregistrer la page » d'un classeur. `writeWorkbook` du moteur devient
  `describeBook` (sans gzip) pour que l'éditeur ajoute `ks` à la racine.
  Tests : `tests/browser/kiosk.test.ts` (liste figée des identifiants,
  aller-retour, lecteur qui ignore `ks`) ; aller-retour vérifié dans
  l'éditeur construit par son mode intégré (figure, classeur, figure sans
  `ks`). Suite complète verte (`cas_prove` a dépassé son délai sous la
  charge de la suite, vert seul). Poids : moteur 473 556 → 473 546 o
  (−10), lecteur 460 395 → 460 403 o (+8, le gzip passé dans son
  `main.ts`), éditeur initial 830 423 → 831 317 o (+894). Manuel : rien à
  couvrir (aucune interface).
- **Étape 2 (2026-12-13).** Filtre (`src/editor/kiosk.ts`) : chaque objet,
  et chaque objet écrit dans une définition, est décodé en sa commande et
  sa forme (`decodeObject` de `figure.ts`, tiré de `lineOf` ; `decodeEntry`
  rend aussi la forme). `WRITERS` donne pour chaque forme les boutons qui
  l'écrivent (les siens, sinon ceux de sa commande ; « Point » écrit aussi
  les intersections) ; aucun pour une commande sans bouton, qui suit
  `calc`. Hors commandes : point libre → « Point », vecteur libre →
  « Vecteur », courbe paramétrée → « Courbe », programme d'un geste → le
  bouton de ce geste, expression à programme → « Nouveau programme »,
  application de macro → son nom gardé ou `library`, le reste → `calc`.
  `refusedObjects` nomme les objets refusés (nom et balise) : une ligne
  tapée ou réécrite, une définition, un collage d'objets, « Point » ou
  « Liste » tirés d'une expression qui en ajoutent un sont annulés
  (`refuseKiosk`, `refusedByKiosk` dans `main.ts`), message
  `kiosk_refused` (12 langues) ; ceux du professeur restent. Une ligne de
  la vue CAS et l'ajout d'une vue CAS demandent `calc` ; coller une image,
  « Image » ; un texte ou un cadre, `Html` (donc `calc`). Palette : outils
  et macros gardés, familles vides retirées, « Nouveau programme » si
  gardé, onglet « Macros » remplacé par le titre sans `library`. Anneau :
  outils gardés à leurs places, trous laissés, macros gardées. Clic dans
  le vide ou au croisement : point seulement si « Point » est gardé
  (`ringPoints`). Complétion : commandes dont une forme est permise,
  macros gardées (bibliothèque avec `library`), fonctions avec `calc`.
  Sans `input` : ligne de saisie masquée, lignes de la construction et
  définition des propriétés en lecture seule (option `written`), sauf les
  programmes. Menu Macros : « Nouvelle macro » si gardée, macros gardées,
  le reste avec `library`. Tests : `tests/browser/kiosk.test.ts` (formes
  par bouton, repli sur la commande, `calc`, points libres, objet écrit
  dans une définition, complétion). Essai dans l'éditeur construit
  (`?url=` de deux figures à `ks`) : palette et anneau filtrés, lignes
  refusées ou acceptées, objet imbriqué, clic dans le vide, complétion,
  collage permis et refusé, ligne de saisie masquée et lignes en lecture
  seule. Suite complète verte. Poids : moteur 473 546 → 473 610 o (+64,
  `decodeEntry` dans un bloc `engine-*` propre à l'éditeur), lecteur
  460 403 o inchangé, éditeur initial 831 317 → 833 935 o (+2 618). Reste
  pour les étapes suivantes : aucune sortie du kiosque avant le cadenas
  (étape 4), aucun réglage avant l'étape 3 (un `ks` s'écrit à la main).
  Manuel (étape 6) : ce que voit l'élève (palette réduite, anneau à
  trous, message de refus, ligne de saisie absente).
- **Étape 3 (2026-12-13).** Un bouton à toque de l'en-tête de la palette
  (« Préparer pour l'élève »), visible quand aucun kiosque ne s'applique,
  la fait passer en réglage (`palette.ts`) : titre du mode à la place des
  onglets, consigne, points de départ (« Tout », « Rien », 6ᵉ, Collège,
  Lycée, « Les outils de cette figure »), trois cases des interrupteurs,
  « Annuler » et « Valider ». Toutes les zones de la vue sont montrées ;
  un clic sur un outil, une macro de la figure, « Nouvelle macro » ou
  « Nouveau programme » le garde ou le retire (pâle, bord pointillé,
  barré) ; une case au titre de chaque famille la garde ou la retire
  entière (à moitié cochée en partie, titre pâle si vide), le reste du
  titre replie toujours. Le réglage part du jeu du fichier, sinon de
  tout. `kiosk.ts` : `PRESETS` (jeux types validés), `figureKiosk` (le
  premier bouton qui écrit chaque objet, les macros appliquées, `calc` si
  un objet le demande ; « Ligne de saisie » et « Bibliothèque » restent
  comme dans le réglage), `wholeKiosk`, `leavesAll` ; `needs` décrit ce
  qui laisse un objet, partagé avec le filtre. `main.ts` distingue le jeu
  du fichier (`fileKiosk`, écrit) du jeu appliqué (`kiosk`) : « Valider »
  écrit le premier, n'applique rien, marque la figure modifiée ; un jeu
  qui garde tout retire `ks`. Ouvrir une autre figure abandonne le
  réglage. Textes dans les 12 langues. Tests : `figureKiosk` sur une
  figure (objet imbriqué, `calc`), identifiants des jeux types,
  `leavesAll`. Essai dans l'éditeur construit (`?embed`, Playwright) :
  réglage, « Les outils de cette figure », case de famille, outil
  basculé, « Valider » (tous les outils restent, `ks` enregistré),
  réouverture en kiosque sans bouton de réglage, 6ᵉ puis « Tout » qui
  retire `ks`. Suite complète verte (un premier essai qui redessinait la
  palette fermée à chaque ouverture cassait le pincement du mode intégré :
  corrigé). Poids : moteur 473 610 → 474 005 o (+395 : les textes anglais
  de l'éditeur, dans un bloc `engine-*` que le lecteur ne charge pas),
  lecteur 460 403 o inchangé, éditeur initial 833 935 → 838 316 o
  (+4 381). Reste : un jeu rouvert ne se change qu'avec le cadenas
  (étape 4). Manuel (étape 6) : le mode « Préparer pour l'élève » (bouton,
  points de départ, jeux types, cases de famille, interrupteurs, Valider,
  « Tout » qui retire le kiosque).
- **Étape 4 (2026-12-13).** Choix de l'auteur : cadenas toujours présent
  quand le fichier a un jeu, qui se referme ; trace par un petit cadenas
  ouvert à côté (« Cadenas et trace »). `kiosk.ts` : `readOpened`, et
  `kioskEntry(kiosk, opened)` écrit `o: 1`. `main.ts` : `unlocked` (la
  marque) à côté de `fileKiosk` et `kiosk` ; `setKiosk` la prend en
  troisième argument, lue à l'ouverture d'un `.dgo`, mise par l'ouverture
  du cadenas, gardée en le refermant, effacée par « Valider » (`prepare`)
  et pour une nouvelle figure ; écrite à l'enregistrement. Ouvrir le
  cadenas : `confirmed` (« Afficher tous les outils ? », « Le professeur a
  choisi les outils de cette figure. ») ; le refermer lâche l'outil en
  main (`cancel`). Palette : bouton cadenas (fermé : « Afficher tous les
  outils » ; ouvert : « Revenir aux outils de l'élève »), masqué pendant
  le réglage, et marque `dge-palette-trace`, montrée en kiosque seulement.
  Textes dans les 12 langues. `DGO.md` : clé `o`. Tests :
  `tests/browser/kiosk.test.ts` (aller-retour de la marque). Essai dans
  l'éditeur construit (`?embed`, Playwright) : cadenas fermé, confirmation
  annulée puis acceptée (59 boutons, « Préparer » visible), `ks.o`
  enregistré, cadenas refermé avec la marque, réouverture marquée en
  kiosque, « Valider » qui efface la marque, figure sans `ks` sans cadenas.
  Suite complète verte. Poids : moteur 474 005 → 474 248 o (+243, textes
  anglais), lecteur 460 403 o inchangé, éditeur initial 838 316 →
  839 424 o (+1 108). Reste : le cadenas paraît aussi dans le mode intégré
  (étape 5 : côté élève sans sortie, côté professeur sans kiosque).
  Manuel (étape 6) : le cadenas (fermé, ouvert, confirmation, retour à la
  vue élève), la marque et son effacement par « Valider ».
- **Étape 5 (2026-12-13).** Choix de l'auteur : paramètre d'adresse `tools`,
  jeux types admis (« Page hôte »). `kiosk.ts` : `hostKiosk` lit la liste.
  `main.ts` : `HOST_TOOLS` (lu dans l'adresse sans `url=`, qui prend la
  fin), `SIDE` (élève, professeur ou aucun), `imposed` ; `setKiosk`
  applique le jeu imposé côté élève, aucun côté professeur, sinon comme
  avant ; `hosted` prend le jeu de la figure donnée par l'hôte (`load`,
  `url=` au démarrage) quand la liste est vide. Palette : option `side`,
  cadenas et marque masqués dans une page hôte, « Préparer » côté élève.
  `EMBED.md` (« Éditeur intégré ») : le paramètre. Tests :
  `tests/browser/kiosk.test.ts` (lecture de la liste, jeux types). Essai
  dans l'éditeur construit (Playwright, iframe et lien direct) : côté
  professeur sur une figure à `ks` (59 boutons, sans cadenas, « Préparer »
  visible), `?embed&tools` (jeu de la figure, 2 boutons ; figure sans `ks`,
  tous les outils sans « Préparer »), `tools=grade6,calc` (16 boutons, ligne
  de saisie masquée, avant et après `load`, `ks` de la figure enregistré
  intact, marque comprise), lien direct `tools=Segment` et `tools=` avec
  `url=`, lien sans `tools` toujours à cadenas. Suite complète verte.
  Poids : moteur 474 248 o inchangé, lecteur 460 403 o inchangé, éditeur
  initial 839 424 → 839 992 o (+568, mesuré contre HEAD construit à part).
  Manuel (étape 6) : rien pour le professeur dans l'éditeur ; le paramètre
  `tools` relève de la page « Intégration » si le manuel en parle.
- **Étape 6 (2026-12-13).** Manuel dans les 12 langues : section
  « Choisir les outils de l'élève » (`menu-outils.html#eleve`) avec la
  capture `palette-eleve.webp` (réglage parti de 6ᵉ), puis « Ce que voit
  l'élève » (`#vue-eleve` : palette réduite, anneau à trous, point au clic
  dans le vide, filtre par bouton, message de refus, ligne de saisie et
  onglet Macros absents) et « Le cadenas » (`#cadenas` : fermé, ouvert,
  confirmation, retour à la vue élève, trace effacée par « Valider », pas
  de mot de passe) ; paragraphe `#lien-eleve` de `demarrage.html`
  (« Partager une figure par un lien ») pour le paramètre `tools`. Les
  icônes de la toque et des deux cadenas passent de `palette.ts` à
  `ACTION_ICONS` (`prepare_student`, `kiosk_unlock`, `kiosk_lock`) pour
  que le manuel les montre (`data-i`). `npm run manual` : icônes, capture,
  contrôle sans écart dans les 12 langues. Essai dans l'éditeur construit
  (Playwright) : « Préparer », 6ᵉ, « Valider », cadenas ouvert puis
  refermé (16 boutons). Suite complète verte. Poids : moteur 474 248 o et
  lecteur 460 403 o inchangés, éditeur initial +62 o (entrée et ses
  dépendances, mesuré contre HEAD construit à part).
- **Trace retirée (2026-12-13).** Décision de l'auteur (« Cadenas ») :
  plus de marque `o` dans `ks` ni de petit cadenas ouvert (`readOpened`,
  `unlocked`, `kiosk_opened` et le style `dge-palette-trace` retirés) ;
  la confirmation du cadenas met « Annuler » en bouton principal. Une
  figure qui garde `o` s'ouvre comme avant, la clé ignorée. Manuel : la
  trace retirée de « Le cadenas » dans les 12 langues. Suite complète
  verte ; essai dans l'éditeur construit (cadenas fermé à 16 boutons,
  « Annuler » qui a le focus, 59 boutons une fois ouvert, aucune marque).
  Poids : moteur 474 248 → 474 185 o (−63, textes anglais), lecteur
  460 403 o inchangé, éditeur initial −569 o.
