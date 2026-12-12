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
| `propard_get_my_profile` | `profile.read` | Nom d'utilisateur, nom affiché, statut et badge |
| `propard_list_friends` | `friends.read` | Noms d'utilisateur, noms affichés, surnoms et badges des amis |
| `propard_list_groups` | `groups.read` | Nom du groupe, nombre de membres et rôle de l'utilisateur |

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

La connexion personnalisée MCP n'est pas disponible dans l'application mobile. Les règles d'accès actuelles de ChatGPT réservent la création de connexions MCP personnalisées aux espaces Business (administrateurs/propriétaires) et Enterprise/Edu (selon les permissions de l'espace). Un compte Free personnel ne peut donc pas créer directement cette connexion personnalisée. Une fiche publiée dans le répertoire public est une autre voie, mais sa disponibilité et son utilisation dépendent du forfait, de la région, de l'espace de travail, du rôle et de l'interface ChatGPT. Il faudra vérifier l'éligibilité du compte au moment de la publication.

## Publication publique dans le répertoire ChatGPT

Après publication, l'utilisateur final n'a plus à saisir manuellement l'URL MCP : il recherche **Propard** dans le répertoire, installe la fiche, puis connecte son compte Propard via OAuth et choisit les autorisations demandées.

Rendre `https://propard.site/api/mcp` accessible publiquement ne publie pas automatiquement une fiche dans le répertoire ChatGPT.

Pour une distribution publique :

1. Garder l'endpoint MCP de production accessible en HTTPS.
2. Le package de base est préparé dans `plugins/propard/` : `plugin.json`, `mcp.json` et le logo. Il faudra encore valider le package avec le portail de soumission et compléter les champs de présentation.
3. Préparer les éléments de vérification : URL de confidentialité, contact d'assistance, captures d'écran et scénarios de test.
4. Effectuer la vérification d'identité individuelle ou d'entreprise pour le nom de publication et disposer de la permission `api.apps.write` dans l'organisation OpenAI.
5. Utiliser un projet OpenAI avec résidence des données globale : les soumissions de plugins MCP ne sont actuellement pas acceptées pour les projets en résidence de données UE.
6. Préparer un compte de démonstration dédié, sans MFA, avec des données fictives et un accès testable par l'équipe de revue. Ne jamais fournir un compte personnel.
7. Envoyer le package ZIP depuis le portail de soumission, puis compléter le nom, le logo, la description, l'entreprise, les URLs de confidentialité et de CGU, les informations sur les outils MCP, les prompts/résultats de test et les informations de localisation.
8. Corriger les résultats des contrôles automatiques, attendre la revue, puis choisir de publier après approbation.

Une fois approuvée et publiée, la fiche est ajoutée au répertoire universel partagé entre ChatGPT et Codex. Sa présence sur les pages principales du répertoire n'est pas garantie : OpenAI réserve cette mise en avant à certaines fiches. L'approbation n'est pas automatique.

Le dépôt contient aussi les scénarios de revue à préparer. La publication publique exige que le serveur soit réellement accessible en HTTPS et que l'équipe de revue puisse terminer l'autorisation OAuth avec le compte de démonstration. La revue vérifie notamment que les outils ne retournent pas d'identifiants internes ou de données personnelles inutiles.

## Liens officiels

- [Connecter un serveur MCP personnalisé à ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Ajouter un serveur MCP personnalisé](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- [Soumettre un plugin au répertoire](https://developers.openai.com/plugins/deploy/submission)
- [Conditions de revue des applications publiques](https://developers.openai.com/plugins/deploy/app-review)

## État de validation

La présence des routes dans le dépôt ne signifie pas que le serveur est déjà utilisable en production. Avant de communiquer l'URL comme prête, il faut terminer les tests backend et frontend, valider le flux OAuth complet avec un vrai client MCP, vérifier les réponses Streamable HTTP et effectuer un test de bout en bout sur l'URL Render normale. Aucun déploiement Render ne doit être effectué sans validation explicite.
