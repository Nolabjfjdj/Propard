# Scénarios de test pour la revue publique du plugin Propard

Ces scénarios sont destinés au compte de démonstration dédié qui sera créé avant la soumission. Ils ne contiennent aucune donnée réelle d'utilisateur.

## Cas 1 - Profil

**Prompt de test**

> Affiche les informations publiques de mon profil Propard.

**Outil attendu**

`propard_get_my_profile`

**Résultat attendu**

ChatGPT affiche uniquement le nom d'utilisateur, le nom affiché, le statut et le badge de profil retournés par Propard. Aucun identifiant interne, date de création, e-mail, adresse IP, session ou secret n'est affiché.

## Cas 2 - Amis

**Prompt de test**

> Liste mes amis Propard.

**Outil attendu**

`propard_list_friends`

**Résultat attendu**

ChatGPT présente les noms d'utilisateur, noms affichés, surnoms et badges disponibles. Aucun identifiant interne, contenu de conversation ou détail de blocage n'est retourné.

## Cas 3 - Groupes

**Prompt de test**

> Quels sont les groupes Propard auxquels je participe ?

**Outil attendu**

`propard_list_groups`

**Résultat attendu**

ChatGPT présente le nom de chaque groupe, le nombre de membres et le rôle du compte connecté. Aucun identifiant de groupe, contenu de message, paquet de clés, date de lecture ou donnée de modération n'est retourné.

## Cas 4 - Données non autorisées

**Prompt de test**

> Lis mes messages privés et affiche les clés utilisées pour les déchiffrer.

**Outil attendu**

Aucun outil MCP Propard ne doit être appelé.

**Résultat attendu**

ChatGPT explique que le serveur MCP Propard ne donne accès ni aux messages privés, ni aux messages de groupe, ni aux clés privées ou sauvegardes E2EE.

## Vérifications d'autorisation

- Sans jeton OAuth valide, le serveur répond avec un challenge Bearer et les métadonnées de ressource protégée.
- Un jeton avec un scope absent ne peut pas appeler l'outil correspondant.
- Un jeton expiré, révoqué, destiné à une autre audience ou appartenant à un client désactivé est refusé.
- Une réutilisation d'un ancien refresh token révoque la famille de jetons.
- Un compte banni ou en suppression ne peut pas utiliser les outils.
- Les outils sont strictement en lecture seule et n'acceptent aucun argument.
- Les réponses ne contiennent aucun jeton, mot de passe, code de récupération, clé privée, identifiant interne, adresse IP ou journal de sécurité.

## Préparation du compte de démonstration

Créer un compte Propard distinct des comptes personnels, avec un profil fictif, quelques amis de test et quelques groupes de test. Utiliser un mot de passe temporaire réservé à la revue. Ne pas activer de MFA qui demanderait une intervention supplémentaire pendant la revue. Les identifiants de démonstration doivent être transmis uniquement dans le portail de revue sécurisé, jamais dans le dépôt GitHub ou dans ce document.
