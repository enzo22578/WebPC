# Google Apps Script

`Code.gs` synchronise les notifications Leboncoin vers l'onglet `Annonces`. Il ne scrape pas le site et ne contacte pas Leboncoin : il lit les messages trouvés par la requête Gmail `from:no.reply@leboncoin.fr newer_than:14d`.

## Installation

1. Créez ou ouvrez le Google Sheet qui servira de catalogue.
2. Ouvrez **Extensions > Apps Script** et remplacez le contenu de l'éditeur par `Code.gs`.
3. Enregistrez, sélectionnez `setupSheets` et cliquez **Exécuter**. Autorisez Sheets et Gmail.
4. Exécutez `syncLeboncoinEmails` une première fois et vérifiez `Annonces` et `Logs`.
5. Pour automatiser la synchronisation, ouvrez **Déclencheurs** (icône horloge), ajoutez un déclencheur pour `syncLeboncoinEmails`, sélectionnez **Basé sur le temps > Minuteur minutes > Toutes les 15 minutes**.

Les nouveaux messages individuels des fils Gmail sont triés du plus ancien au plus récent. La colonne A de `Logs` contient les identifiants déjà traités. Les messages qui échouent ne sont pas marqués comme traités et peuvent être retentés au prochain passage. Les mises à jour automatiques ne modifient que `id`, `titre`, `prix`, `lien`, `statut` et `maj_le`; les colonnes d'enrichissement manuelles sont préservées.

Les courriels de suppression font passer les lignes correspondantes à `Supprimé`, sauf si leur statut est déjà `Vendu`. Le site ne montre ni les annonces `Supprimé` ni `Archivé`.

## Commentaires générés par Gemini (facultatif)

Le script peut générer un court commentaire en français lorsqu'un PC est ajouté ou passe en `Vendu`, y compris si vous ajoutez la ligne ou modifiez le statut directement dans Sheets. Il ne remplace pas le champ manuel `description` : le texte est enregistré dans une nouvelle colonne `commentaire_ai`, ajoutée par `setupSheets()`, puis affiché sur les cartes et dans la fiche. Une colonne `commentaire_ai_statut` garde trace du statut pour lequel le texte a été généré, afin d'éviter les appels répétés et de régénérer le commentaire lors du passage en vendu. Si Gemini n'est pas configuré ou répond avec une erreur, la synchronisation continue et le problème est indiqué dans le journal d'exécution Apps Script.

1. Révoquez toute clé Gemini déjà partagée dans une conversation ou ailleurs et créez-en une nouvelle dans Google AI Studio.
2. Dans Apps Script, ouvrez **Paramètres du projet > Propriétés du script** et ajoutez `GEMINI_API_KEY` avec la nouvelle clé. Ne la collez ni dans le code, ni dans GitHub, ni dans la feuille.
3. Facultatif : ajoutez `GEMINI_MODEL` (valeur par défaut : `gemini-2.5-flash`) si vous souhaitez sélectionner un modèle disponible pour votre clé.
4. Exécutez `setupSheets()` pour ajouter l'en-tête `commentaire_ai` à la feuille, puis republiez l'onglet `Annonces` au format CSV pour inclure cette colonne dans les données publiques.
5. Vérifiez les quotas et tarifs Gemini applicables à votre compte. Le site statique n'appelle jamais Gemini et ne reçoit pas la clé.

Les FPS restent indépendants de Gemini. Si `fps_estimes` est vide, le site peut afficher une fourchette locale indicative pour les GPU/CPU connus; une estimation saisie manuellement dans la feuille est prioritaire. Ce calcul n'est pas une mesure de benchmark.

## Bulle de contact par e-mail

Le formulaire statique appelle `doPost(e)` dans ce script. Le destinataire est lu exclusivement dans la propriété de script `CONTACT_EMAIL`; aucune adresse personnelle n'est enregistrée dans le dépôt. Les notifications sont envoyées en texte brut par le compte Google qui déploie l'application et le champ Reply-To reprend l'adresse validée du visiteur.

1. Dans **Paramètres du projet > Propriétés du script**, ajoutez `CONTACT_EMAIL` avec votre adresse de réception.
2. Enregistrez le script et autorisez `GmailApp.sendEmail` à la première exécution en publiant une nouvelle version.
3. Choisissez **Déployer > Nouveau déploiement > Application Web**, définissez **Exécuter en tant que : Moi** et **Qui a accès : Tout le monde**, puis déployez.
4. Copiez l'URL `/exec` fournie et renseignez-la dans `CONTACT_SCRIPT_URL` du fichier `config.js` du site. N'ajoutez aucun secret à ce fichier.
5. Soumettez un message de test depuis le site et vérifiez sa réception avant de le partager.

L'accès public est nécessaire au formulaire statique. Le script contrôle le format/longueur des champs, ignore le champ-piège de robots, exige un délai minimal de saisie et plafonne les envois à 15 par jour pour ce déploiement. Apps Script et Gmail appliquent également leurs propres quotas. Si le formulaire reste indisponible après le déploiement, vérifiez l'accès public de l'application et que l'URL configurée se termine par `/exec`.

## Export GitHub facultatif

`pushToGitHubJson()` est une fonction optionnelle distincte. Elle exporte l'onglet en `data/annonces.json` (ou dans le chemin configuré) via l'API Contents de GitHub. Pour l'utiliser, créez un Fine-Grained Personal Access Token limité au dépôt cible et au droit **Contents: read and write**, puis stockez-le dans **Paramètres du projet > Propriétés du script**. Ajoutez les propriétés `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`; définissez éventuellement `GITHUB_PATH` et `GITHUB_BRANCH`. Ne placez jamais le token dans le code ou dans le Sheet. Une exécution Apps Script peut créer un commit sur la branche indiquée.

Après activation de l'export, définissez dans `config.js` `DATA_JSON_URL` sur une URL HTTPS publique vers le JSON. Cette option ne remplace pas le CSV si `SHEET_CSV_URL` est renseigné.
