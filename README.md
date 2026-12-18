# WebPC

Catalogue vitrine en français pour présenter des PC gamers d'occasion assemblés à la main. Le site est statique : aucune commande, aucun compte client et aucun paiement. Les transactions se font directement sur Leboncoin (ou Vinted), où les protections de la plateforme s'appliquent.

## Contenu

- `index.html`, `styles.css`, `app.js`, `fps-estimator.js`, `config.js` : site responsive en HTML, CSS et JavaScript natif, sans compilation.
- `data/demo.json` : six exemples fictifs pour prévisualiser le catalogue.
- `apps-script/Code.gs` : synchronisation Gmail vers Google Sheets.
- `apps-script/README_SCRIPT.md` : notes spécifiques au script et à son export GitHub facultatif.

## Personnaliser le site

Modifiez `config.js` :

- `SITE_NAME` : nom affiché dans l'en-tête et le titre de page.
- `CITY_LABEL` : ville ou zone de remise en main propre.
- `LEBONCOIN_PROFILE_URL` et `VINTED_PROFILE_URL` : URL publique de vos profils, ou chaîne vide.
- `SHEET_CSV_URL` : URL CSV publiée de l'onglet `Annonces`. Laissez vide pour utiliser les exemples locaux.
- `SHOW_SOLD_PRICES` : `false` masque les prix des PC vendus.
- `DATA_JSON_URL` : facultatif, URL d'un JSON de catalogue publié. Si renseigné, il est utilisé avant les données de démonstration lorsque le CSV est vide.
- `CONTACT_SCRIPT_URL` : URL de déploiement Web App Apps Script pour activer le formulaire de contact (laissez vide jusqu'au déploiement).

Le site n'inclut ni e-mail personnel ni secret. Les champs saisis dans la feuille sont considérés comme non fiables : seuls les liens HTTP(S) sont acceptés.

## Activer la bulle de contact

Le bouton « Une question ? » ouvre un formulaire qui envoie le message par Gmail via Apps Script. Aucun e-mail de destinataire ni secret n'est inclus dans le site.

1. Dans Apps Script, ouvrez **Paramètres du projet > Propriétés du script** et ajoutez `CONTACT_EMAIL` avec l'adresse qui doit recevoir les messages. Ne mettez pas cette adresse dans `config.js`.
2. Dans **Déployer > Nouveau déploiement**, choisissez **Application Web**, exécuter en tant que vous-même et autorisez l'accès à toute personne. Autorisez Gmail lorsque demandé.
3. Copiez l'URL de l'application Web se terminant par `/exec` dans `CONTACT_SCRIPT_URL` de `config.js`, puis redéployez le site statique.
4. Testez le formulaire avec une adresse que vous pouvez consulter et répondez au message reçu pour vérifier le champ de réponse.

Le point d'entrée est public pour permettre au site statique de l'appeler. Il valide les champs, inclut un champ anti-robot discret et limite l'envoi à 15 messages par jour. Les messages sont envoyés en texte brut et la réponse Gmail est adressée à l'expéditeur. Consultez `apps-script/README_SCRIPT.md` pour les détails de déploiement.

## Google Sheets et publication CSV

1. Créez un Google Sheet et ouvrez **Extensions > Apps Script**.
2. Copiez `apps-script/Code.gs` dans l'éditeur et enregistrez.
3. Exécutez `setupSheets()` une première fois et accordez les autorisations demandées. Les onglets `Annonces` et `Logs` sont créés avec leurs en-têtes.
4. Exécutez `syncLeboncoinEmails()` manuellement pour lancer la première synchronisation. Gmail est interrogé avec `from:no.reply@leboncoin.fr newer_than:14d`.
5. Dans Apps Script, ouvrez **Déclencheurs > Ajouter un déclencheur**, choisissez `syncLeboncoinEmails`, **Basé sur le temps**, puis **Toutes les 15 minutes**.
6. Dans Sheets, publiez l'onglet `Annonces` sur le Web au format CSV. Copiez l'URL de publication dans `SHEET_CSV_URL`. Vous pouvez aussi utiliser `https://docs.google.com/spreadsheets/d/ID_DU_SHEET/gviz/tq?tqx=out:csv&sheet=Annonces` si les droits de partage le permettent.
7. Testez le lien CSV dans une fenêtre privée : la feuille doit être accessible en lecture publique pour que le site statique la charge. Ne publiez pas de données privées dans cette feuille.

Les colonnes principales sont :

`id | titre | prix | lien | lien_vinted | statut | specs | image_url | galerie_urls | fps_estimes | description | maj_le`

Le script ajoute aussi les colonnes `commentaire_ai` et `commentaire_ai_statut` à la fin de la feuille pour les notes facultatives générées par Gemini. La première est affichée sur le site; la seconde sert de marqueur interne. Elles sont facultatives pour le site; republiez la feuille en CSV après leur ajout.

Le statut doit être `En ligne`, `Vendu`, `Supprimé` ou `Archivé`. Les champs enrichis (`lien_vinted`, `specs`, `image_url`, `galerie_urls`, `fps_estimes`, `description`) sont remplis manuellement et ne sont pas écrasés par le script.

## Ajouter ou modifier un PC

Dans `Annonces`, ajoutez une ligne avec un `id` (identifiant numérique de l'annonce si disponible), un titre, un prix, un lien Leboncoin et le statut `En ligne`. Pour les caractéristiques, entrez des paires séparées par des points-virgules, par exemple :

`CPU: Ryzen 5 5600; GPU: RTX 3060; RAM: 16 Go DDR4; SSD: 1 To NVMe; OS: Windows 11`

Renseignez `image_url` avec une URL directe vers une photo HD. Pour plusieurs images, mettez leurs URL dans `galerie_urls`, séparées par une virgule ou `|`. Ajoutez les FPS de la même façon dans `fps_estimes`, par exemple `Fortnite: 160 FPS; CS2: 200 FPS`. Une cellule vide ou une URL invalide affiche une image de secours. Les champs texte et les valeurs CSV peuvent contenir des accents, virgules ou guillemets.

Si `fps_estimes` est vide, le site fournit automatiquement une fourchette indicative en 1080p élevé à partir des modèles CPU/GPU reconnus dans `specs`. Cet estimateur heuristique n'est pas un benchmark mesuré et peut être imprécis; une valeur saisie dans la feuille est toujours prioritaire. Les GPU non reconnus n'affichent pas de prédiction. La liste des modèles et les paramètres sont dans `fps-estimator.js`.

Passez manuellement le statut à `Vendu` si nécessaire, ou à `Archivé` pour retirer une annonce de la galerie. Les statuts `Supprimé` et `Archivé` ne sont jamais affichés. Un événement de suppression Gmail ne remplace pas un statut `Vendu`.

## Prévisualiser et déployer gratuitement

Pour tester en local, servez le dossier avec un serveur statique (les modules JavaScript ne fonctionnent pas toujours depuis `file://`). Par exemple, avec Python installé : `python3 -m http.server 8000`, puis ouvrez `http://localhost:8000`.

### Cloudflare Pages

1. Connectez le dépôt GitHub à Cloudflare Pages.
2. Choisissez la branche `main`, le dossier racine `/` comme répertoire de sortie et laissez la commande de build vide.
3. Déployez. Le site est directement servi depuis les fichiers statiques.

### Render Static Sites

1. Créez un **New > Static Site** et connectez le dépôt.
2. Choisissez `main`, laissez la commande de build vide et indiquez `.` comme **Publish Directory**.
3. Créez le site. Aucun serveur ni abonnement payant n'est nécessaire pour le catalogue statique.

## Limites

Le site ne scrape pas Leboncoin. Il n'automatise ni achat ni paiement : le bouton ouvre l'annonce sur Leboncoin. Le script ne lit que les courriels correspondant à la requête indiquée et journalise leurs identifiants pour éviter les doublons. Consultez `apps-script/README_SCRIPT.md` avant d'activer l'automatisation.
