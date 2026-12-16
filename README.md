# PDFFound

Extension Chrome (Manifest V3) d'**auto-audit** pour WordPress. Sur le site que vous consultez, elle interroge l'**API REST média** de WordPress (`/wp-json/wp/v2/media`, publique par défaut) et liste les documents accessibles publiquement : `.pdf`, `.sql`, `.csv`, `.xlsx`, `.xls`.

Objectif : permettre à un propriétaire de site (ou à un prestataire mandaté) de voir **d'un coup d'œil quels documents son WordPress expose sans le vouloir** — un export de base `.sql`, un tableur `.csv`/`.xlsx`, ou des PDF internes (devis, contrats, CV…) qui n'auraient jamais dû être publics.

L'extension **n'exploite aucune faille** : elle lit un endpoint prévu pour être public et ne récupère que des **URL** (elle ne télécharge pas le contenu des fichiers). Elle agit sur **un seul site à la fois**, celui de l'onglet actif, sur clic manuel.

## ⚠️ Usage autorisé uniquement

Utilisez PDFFound **sur un site dont vous êtes propriétaire, ou pour lequel vous avez une autorisation écrite**.

Interroger systématiquement le site d'un tiers pour en inventorier les fichiers, sans accord, peut constituer une collecte déloyale et, si des données personnelles sont concernées (des CV, par exemple), relève du RGPD. En France, sonder un système sans autorisation tombe sous l'article 323‑1 du Code pénal. Cet outil est **mono‑cible** par conception : il ne prend pas de liste de sites et ne doit pas être détourné en scanner de masse.

## Pourquoi c'est utile

Par défaut, l'API REST de WordPress expose la médiathèque en lecture à tout le monde. Beaucoup de sites y déposent, sans s'en rendre compte, des fichiers sensibles. PDFFound rend cette exposition visible pour que vous puissiez la corriger :

- un `.sql` dans la médiathèque = probable fuite de base de données ;
- un `.csv`/`.xlsx` = souvent un export (clients, RH, compta) ;
- un `.pdf` nominatif (CV, bulletin, contrat) = donnée personnelle exposée (RGPD).

## Installation (mode développeur)

1. `chrome://extensions` → activez le **mode développeur**.
2. **Charger l'extension non empaquetée** → sélectionnez le dossier du projet.
3. Épinglez PDFFound, ouvrez **votre** site, cliquez sur l'icône puis **Scanner**.

## Fichiers du projet

- `manifest.json` — déclaration de l'extension (MV3, `activeTab`).
- `popup.html` — interface du popup (bouton Scanner, résultats, Copier/Télécharger).
- `popup.js` — logique : détection WordPress, pagination de `/wp-json/wp/v2/media`, extraction des URL.

## Que faire des résultats (remédiation)

Pour chaque fichier qui ne devrait pas être public :

- **Retirer le fichier** de la médiathèque s'il n'a rien à y faire (exports, sauvegardes, documents RH).
- **Restreindre l'API REST média** aux utilisateurs connectés (filtre `rest_authentication_errors`, ou plugin de durcissement type SecuPress / iThemes Security).
- **Bloquer les extensions sensibles** au niveau du serveur (`.sql`, `.csv`, `.xlsx`, `.bak`…) en dehors des emplacements légitimes.
- **Vérifier les droits** sur `/wp-content/uploads/` et désactiver le listing de répertoire.
- Pour tout document contenant des **données personnelles**, traiter l'exposition comme un incident RGPD (retrait + journalisation).

## Idées d'amélioration

- Afficher, à côté de chaque résultat, un rappel de remédiation (surtout pour `.sql`/`.csv`).
- Ajouter dans le popup un bandeau « usage autorisé uniquement » et une confirmation au premier lancement.
- Un mode « rapport » exportant la liste **avec** les conseils de correction, pour la remettre au responsable du site.

## Licence

À publier sous la licence open source de votre choix (MIT, par exemple). La mention « usage autorisé uniquement » ci‑dessus fait partie des conditions d'utilisation.


								DEFECT GI
