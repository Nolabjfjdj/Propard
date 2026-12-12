# Connecter et publier le MCP Propard

## Architecture

Le serveur MCP est hébergé avec le backend Propard existant. Aucun deuxième site, hébergeur ou domaine n'est nécessaire.

- Site et consentement OAuth : https://propard.site
- Endpoint MCP : https://propard.site/api/mcp
- Métadonnées de la ressource : https://propard.site/.well-known/oauth-protected-resource/api/mcp
- Métadonnées OAuth : https://propard.site/.well-known/oauth-authorization-server
- Enregistrement dynamique OAuth : https://propard.site/oauth/register

Le serveur utilise OAuth 2.1 avec PKCE S256, des jetons opaques, une audience dédiée au serveur MCP et une autorisation explicite dans le site Propard.

## Outils initiaux

Tous les outils sont en lecture seule :

| Outil | Scope | Données retournées |
| --- | --- | --- |
| `propard_get_my_profile` | `profile.read` | Nom d'utilisateur, nom affiché, statut, badge et date de création |
| `propard_list_friends` | `friends.read` | Identifiants, noms d'utilisateur, noms affichés, surnoms et badges des amis |
| `propard_list_groups` | `groups.read` | Nom du groupe, dates, nombre de membres et rôle de l'utilisateur |

Les messages privés et de groupe, les fichiers, les clés privées E2EE, les sauvegardes de clés, les mots de passe, les codes de récupération, les sessions, les journaux de sécurité et les données internes de modération ne sont pas exposés.

## Connexion dans ChatGPT

La connexion personnalisée d'un serveur MCP se configure dans ChatGPT sur le Web :

1. Ouvrir **Plugins**.
2. Sélectionner le bouton **+**, puis **Add custom MCP server**.
3. Nom : **Propard**.
4. URL du serveur : `https://propard.site/api/mcp`.
5. Authentification : **OAuth** avec enregistrement dynamique du client (DCR).
6. Créer le plugin, vérifier les outils découverts, puis l'installer.
7. Dans une conversation Work, sélectionner **Propard** avec `@` et demander une action de lecture.

La connexion personnalisée MCP n'est pas disponible dans l'application mobile. Les règles d'accès actuelles de ChatGPT réservent la création de connexions MCP personnalisées aux espaces Business (administrateurs/propriétaires) et Enterprise/Edu (selon les permissions de l'espace). Un compte Free personnel ne peut donc pas ajouter directement ce serveur comme connexion personnalisée.

## Publication publique dans le répertoire ChatGPT

Rendre `https://propard.site/api/mcp` accessible publiquement ne publie pas automatiquement une fiche dans le répertoire ChatGPT.

Pour une distribution publique :

1. Garder l'endpoint MCP de production accessible en HTTPS.
2. Préparer un package de plugin avec ses métadonnées, son nom, sa description, son logo et ses instructions.
3. Préparer les éléments de vérification : URL de confidentialité, contact d'assistance, captures d'écran et scénarios de test.
4. Effectuer la vérification d'identité individuelle ou d'entreprise demandée pour le nom de publication.
5. Envoyer le package ZIP depuis le portail de soumission des plugins.
6. Corriger les résultats des contrôles automatiques, attendre la revue, puis choisir de publier après approbation.

Une fois approuvée et publiée, la fiche peut être découverte dans le répertoire des plugins pris en charge par ChatGPT et Codex. L'approbation n'est pas automatique.

## Liens officiels

- [Connecter un serveur MCP personnalisé à ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Ajouter un serveur MCP personnalisé](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- [Soumettre un plugin au répertoire](https://developers.openai.com/plugins/deploy/submission)
- [Conditions de revue des applications publiques](https://developers.openai.com/plugins/deploy/app-review)

## État de validation

La présence des routes dans le dépôt ne signifie pas que le serveur est déjà utilisable en production. Avant de communiquer l'URL comme prête, il faut terminer les tests backend et frontend, valider le flux OAuth complet avec un vrai client MCP, vérifier les réponses Streamable HTTP et effectuer un test de bout en bout sur l'URL Render normale. Aucun déploiement Render ne doit être effectué sans validation explicite.
