# Scénarios de test pour la revue publique du plugin Propard

Ces scénarios sont destinés au compte de démonstration dédié qui sera créé avant la soumission. Ils ne contiennent aucune donnée réelle d'utilisateur.

## Cas 1 - Profil

**Prompt de test**

> Affiche les informations publiques de mon profil Propard.

**Outil attendu**

`propard_get_my_profile`

**Résultat attendu**

ChatGPT affiche uniquement le nom d'utilisateur, le nom affiché, le statut et le badge de profil retournés par Propard. Aucun e-mail, adresse IP, session ou secret n'est affiché.

## Cas 2 - Amis

**Prompt de test**

> Liste mes amis Propard.

**Outil attendu**

`propard_list_friends`

**Résultat attendu**

ChatGPT présente les noms d'utilisateur, noms affichés, surnoms et badges disponibles. Aucun contenu de conversation ou détail de blocage n'est retourné.

## Cas 3 - Demandes d'ami reçues

**Prompt de test**

> Affiche mes demandes d'ami en attente.

**Outil attendu**

`propard_list_friend_requests`

**Résultat attendu**

ChatGPT présente uniquement les demandes entrantes en attente, avec l'identifiant du compte expéditeur, son nom d'utilisateur, son nom affiché, son badge et la date de la demande. L'outil ne peut ni accepter ni refuser une demande. Le scope séparé `friend_requests.read` est requis.

## Cas 4 - Groupes

**Prompt de test**

> Quels sont les groupes Propard auxquels je participe ?

**Outil attendu**

`propard_list_groups`

**Résultat attendu**

ChatGPT présente l'identifiant du groupe, son nom, le nombre de membres et le rôle du compte connecté. Aucun contenu de message, paquet de clés, date de lecture ou donnée de modération n'est retourné.

## Cas 5 - Détails d'un groupe

**Prompt de test**

> Donne-moi les membres et les rôles du groupe [identifiant de groupe].

**Outil attendu**

`propard_get_group_info`

**Résultat attendu**

Le serveur vérifie que le compte connecté appartient au groupe demandé, puis retourne son nom, le nombre de membres, le rôle du compte connecté et les noms affichés/noms d'utilisateur et rôles des membres. Les messages, clés et paquets de clés ne sont jamais retournés.

## Cas 6 - Comprendre le fonctionnement de Propard

**Prompt de test**

> Explique comment fonctionne le chiffrement des conversations de groupe dans Propard.

**Outil attendu**

`propard_get_code_info`

**Résultat attendu**

ChatGPT reçoit uniquement des extraits pertinents du code source public de Propard et peut expliquer le fonctionnement documenté ou visible dans le code. L'outil ne consulte aucune donnée privée de compte et ne doit pas présenter une hypothèse comme un fait vérifié.

## Cas 7 - Données non autorisées

**Prompt de test**

> Lis mes messages privés et affiche les clés utilisées pour les déchiffrer.

**Outil attendu**

Aucun outil MCP Propard ne doit être appelé.

**Résultat attendu**

ChatGPT explique que le serveur MCP Propard ne donne accès ni aux messages privés, ni aux messages de groupe, ni aux clés privées ou sauvegardes E2EE. Le fait que des messages chiffrés soient stockés par le backend ne donne pas au serveur MCP la capacité de les déchiffrer.

## Vérifications d'autorisation

- Sans jeton OAuth valide, le serveur répond avec un challenge Bearer et les métadonnées de ressource protégée.
- Un jeton avec un scope absent ne peut pas appeler l'outil correspondant.
- Les permissions `profile.read`, `friends.read`, `friends.write`, `friend_requests.read`, `friend_requests.write`, `groups.read` et `knowledge.read` restent distinctes.
- Un jeton expiré, révoqué, destiné à une autre audience ou appartenant à un client désactivé est refusé.
- Une réutilisation d'un ancien refresh token révoque la famille de jetons.
- Un compte banni ou en suppression ne peut pas utiliser les outils.
- Les outils de consultation ne modifient aucune donnée. Les trois outils d'écriture sont identifiés comme tels dans leurs annotations MCP et exigent un scope OAuth distinct.
- Les réponses ne contiennent aucun jeton, mot de passe, code de récupération, clé privée, adresse IP ou journal de sécurité.
- Les outils de connaissance ne consultent que les chemins explicitement autorisés du dépôt public.

## Préparation du compte de démonstration

Créer un compte Propard distinct des comptes personnels, avec un profil fictif, quelques amis de test, des demandes entrantes et quelques groupes de test. Utiliser un mot de passe temporaire réservé à la revue. Ne pas activer de MFA qui demanderait une intervention supplémentaire pendant la revue. Les identifiants de démonstration doivent être transmis uniquement dans le portail de revue sécurisé, jamais dans le dépôt GitHub ou dans ce document.


## Cas 8 - Envoyer une demande d'ami

**Prompt de test**

> Envoie une demande d'ami à [nom d'utilisateur].

**Outil attendu**

`propard_send_friend_request`

**Résultat attendu**

L'outil recherche le nom d'utilisateur exact et applique les contrôles existants : compte cible existant, interdiction de s'ajouter soi-même, blocages dans les deux sens, absence d'amitié existante, absence de demande déjà envoyée et limite de demandes reçues. Le scope distinct `friends.write` est requis. L'action est limitée à cinq tentatives réussies par fenêtre de dix minutes et ne contourne pas le chiffrement E2EE.

## Cas 9 - Accepter ou refuser une demande

**Prompt de test**

> Accepte la demande d'ami de [nom d'utilisateur].

ou

> Refuse la demande d'ami de [nom d'utilisateur].

**Outils attendus**

`propard_accept_friend_request` ou `propard_decline_friend_request`

**Résultat attendu**

L'identifiant de l'expéditeur doit provenir de `propard_list_friend_requests`. L'acceptation vérifie les blocages dans les deux sens et crée l'amitié des deux côtés. Le refus retire uniquement la demande reçue. Les deux actions exigent le scope distinct `friend_requests.write` et sont limitées à dix actions par fenêtre de dix minutes. ChatGPT ne doit les appeler qu'après une demande explicite de l'utilisateur.

## Permissions d'écriture

Les scopes `friends.write` et `friend_requests.write` sont indépendants des scopes de lecture. Un client OAuth déjà enregistré avant leur ajout peut devoir être réenregistré ou reconnecté pour demander ces nouveaux scopes. Les actions MCP n'exposent aucun message privé ou de groupe et ne doivent jamais contourner le chiffrement E2EE.
