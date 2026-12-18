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

## Export GitHub facultatif

`pushToGitHubJson()` est une fonction optionnelle distincte. Elle exporte l'onglet en `data/annonces.json` (ou dans le chemin configuré) via l'API Contents de GitHub. Pour l'utiliser, créez un Fine-Grained Personal Access Token limité au dépôt cible et au droit **Contents: read and write**, puis stockez-le dans **Paramètres du projet > Propriétés du script**. Ajoutez les propriétés `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`; définissez éventuellement `GITHUB_PATH` et `GITHUB_BRANCH`. Ne placez jamais le token dans le code ou dans le Sheet. Une exécution Apps Script peut créer un commit sur la branche indiquée.

Après activation de l'export, définissez dans `config.js` `DATA_JSON_URL` sur une URL HTTPS publique vers le JSON. Cette option ne remplace pas le CSV si `SHEET_CSV_URL` est renseigné.
