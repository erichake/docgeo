# Kiosque — outils choisis par l'enseignant — mémo de chantier

Ouvert le 2026-12-13. Conception décidée avec l'auteur le même jour
(« Décisions de l'auteur »). Étape 1 faite le 2026-12-13.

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
- **Trace** (option retenue) : une figure enregistrée cadenas ouvert en
  garde la marque dans le `.dgo` ; rouverte, un petit cadenas ouvert le
  signale. Valider un jeu d'outils dans « Préparer pour l'élève » efface
  la marque (un élève averti le peut aussi : dissuasion, pas sécurité).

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

### Fuites acceptées

Ce qui contourne le kiosque sans le chercher vraiment n'est pas bouché
s'il faut pour cela du code : éditer le `.dgo` à la main, enregistrer la
figure depuis le lecteur (`index.html`, qui ignore `ks` et l'omet : 0
octet pour lui). Le kiosque n'est pas une sécurité.

## Questions ouvertes

- Le professeur peut-il enregistrer ses propres jeux dans le navigateur,
  à côté des jeux types ? (à trancher à l'étape 3)
- Contenu exact des jeux types « 6ᵉ », « Collège », « Lycée » : la session
  le propose, l'auteur valide (étape 3).

## Étapes

- [x] **1. Identifiants et format.** Identifiant stable de chaque outil
  (un `Tool` n'en a pas : nom interne de sa commande, surcharge ou
  libellé ; macros de la figure par leur nom), champ du `.dgo` (lire
  `DGO.md`), lecture et écriture, aller-retour testé. Le lecteur ignore
  le champ, mêmes octets.
- [ ] **2. Kiosque élève.** Palette filtrée, familles vides retirées,
  anneau à trous, filtre de toutes les lignes écrites, du collage et de
  la complétion, interrupteurs globaux, onglet de la bibliothèque masqué.
- [ ] **3. « Préparer pour l'élève ».** Mode réglage de la palette
  (interrupteurs par outil, case à cocher par famille), points de départ dont « Les
  outils de cette figure », jeux types (contenu validé par l'auteur).
- [ ] **4. Cadenas et trace.** Cadenas de la palette, confirmation,
  marque dans le `.dgo`, cadenas ouvert à la réouverture.
- [ ] **5. Page hôte.** `?outils=…` et mode intégré (`EMBED.md`) : côté
  élève sans sortie, côté professeur sans kiosque.
- [ ] **6. Manuel.** Dans les 12 langues, sur l'ordre de l'auteur.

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
