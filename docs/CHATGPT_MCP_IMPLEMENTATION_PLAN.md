# Plan d'implementation MCP ChatGPT pour Propard

## Statut

Plan technique base sur le code de `main` inspecte le 12 decembre 2026. Ce document ne signifie pas que le serveur MCP ou OAuth sont deja implementes.

## Decisions d'architecture

- Heberger le serveur MCP sur la meme origine publique que Propard, avec un endpoint dedie `/api/mcp`, sous reserve de validation du routage Render et Cloudflare.
- Utiliser MCP HTTP avec streaming et OAuth 2.1.
- Exiger PKCE avec S256 pour les flux d'autorisation par code.
- Publier les metadonnees OAuth Protected Resource et Authorization Server requises par la specification MCP.
- Preferer Client ID Metadata Documents si leur validation securisee est implementee; sinon utiliser Dynamic Client Registration compatible avec ChatGPT. Ne jamais accepter un redirect_uri arbitraire au moment de l'autorisation.
- Conserver les jetons MCP separes des JWT de session Propard. Un jeton MCP doit etre limite a son utilisateur, ses scopes, son audience et sa duree de vie.
- Ne jamais exposer le JWT de session Propard au serveur MCP ou a ChatGPT.

## Contrainte de connexion Propard

Le frontend conserve actuellement le JWT dans `localStorage` via `propard_token`; le backend utilise un middleware Bearer JWT et ne repose pas sur une session cookie pour l'authentification utilisateur.

La page OAuth d'autorisation doit donc etre integree au frontend Propard. Elle doit verifier la session deja ouverte via l'API Propard, afficher le nom du client et les permissions demandees, puis demander une approbation explicite. Le frontend transmettra au backend uniquement le resultat d'autorisation necessaire, avec le JWT Propard dans l'en-tete Authorization. Le mot de passe et les cles E2EE ne doivent jamais etre demandes par cette page.

Si l'utilisateur n'est pas connecte, le frontend le redirige vers la connexion Propard puis revient a la demande OAuth initiale sans perdre ni modifier les parametres valides.

## Scopes initiaux

- `profile.read`: lire uniquement le profil de base du compte connecte.
- `friends.read`: lister les amis du compte connecte avec les champs publics minimaux.
- `groups.read`: lister les groupes dont le compte connecte est membre, avec nom, identifiant, avatar et nombre de membres si autorise.

Aucun scope d'ecriture dans la premiere version. Aucun scope de lecture de messages, de fichiers, de notes, de coffre, de demandes d'ami, de donnees de moderation ou de donnees de securite.

## Outils MCP initiaux

- `propard_get_my_profile`
- `propard_list_friends`
- `propard_list_groups`

Chaque outil doit appliquer les scopes du jeton et interroger les donnees au nom de l'utilisateur authentifie. Les reponses doivent etre construites par liste blanche de champs, jamais en renvoyant directement un document Mongoose.

Les outils ne doivent jamais retourner les champs suivants : mot de passe, JWT Propard, sessions, jetons de recuperation, codes de recuperation, cles privees, sauvegardes de cles, donnees de coffre, alias IP, journaux de securite ou roles internes du personnel.

## Protection E2EE

- Les messages prives et de groupe ne sont pas exposes dans la premiere version.
- Aucun contenu de message n'est dechiffre sur le backend MCP.
- Aucune cle privee ou cle de groupe n'est transmise a ChatGPT.
- Les paquets de cles de groupe ne sont pas retournes par les outils MCP.
- L'envoi de messages reste absent. Il faudra un composant client de chiffrement compatible et teste avec le protocole actuel avant d'ajouter cette capacite.

## Stockage OAuth a implementer

Les donnees OAuth doivent etre stockees dans des modeles dedies avec expiration et index TTL :
- clients enregistres et leurs redirect URIs valides;
- demandes d'autorisation liees a un utilisateur, un client, un redirect URI, un code challenge PKCE et des scopes;
- codes d'autorisation a usage unique, stockes sous forme de hash;
- jetons d'acces opaques stockes sous forme de hash, avec utilisateur, client, audience, scopes et expiration;
- jetons de rafraichissement rotatifs, stockes sous forme de hash, avec detection de reutilisation et revocation.

Les secrets et jetons bruts ne doivent jamais etre ecrits dans les logs. Les endpoints OAuth doivent avoir des limites de debit et des validations strictes des types, tailles, audiences, scopes et redirect URIs.

## Endpoints a implementer

### MCP Resource Server
- `POST /api/mcp` et les methodes HTTP necessaires au transport MCP Streamable HTTP.
- `GET /.well-known/oauth-protected-resource`.

### OAuth Authorization Server
- `GET /.well-known/oauth-authorization-server`.
- `GET /oauth/authorize` pour afficher l'ecran de consentement frontend.
- `POST /oauth/authorize/approve` pour valider l'accord avec une session Propard valide.
- `POST /oauth/token` pour echanger un code PKCE ou renouveler un jeton.
- `POST /oauth/revoke` pour revoquer un jeton.
- `POST /oauth/register` uniquement si DCR est retenu comme methode d'enregistrement.

Les noms et chemins finaux doivent etre alignes avec les metadonnees publiees et les tests d'interoperabilite ChatGPT.

## Tests obligatoires avant activation

1. Refuser les requetes MCP sans jeton et annoncer correctement les metadonnees de ressource protegees.
2. Refuser les jetons expirés, revoques, d'une mauvaise audience ou d'un autre utilisateur.
3. Refuser les scopes non accordes et les scopes inconnus.
4. Refuser les redirect URIs non enregistres, les codes reutilises et les challenges PKCE invalides.
5. Verifier qu'un code d'autorisation ne peut etre echange qu'une seule fois.
6. Verifier la rotation et la detection de reutilisation des jetons de rafraichissement.
7. Verifier que les outils ne retournent que les champs explicitement autorises.
8. Verifier qu'aucun contenu de message, secret ou jeton brut n'apparait dans les logs.
9. Tester le flux de consentement avec une session Propard existante et avec une session expiree.
10. Tester le protocole MCP Streamable HTTP et l'ajout du serveur dans ChatGPT avant activation publique.

## Ordre de realisation

1. Ajouter les modeles OAuth, les helpers PKCE/token et leurs tests unitaires.
2. Ajouter la decouverte OAuth et les endpoints d'autorisation/token/revocation.
3. Ajouter la page frontend de consentement en reutilisant `AuthContext` et `api.js`.
4. Ajouter le transport MCP et les trois outils read-only.
5. Ajouter les tests d'integration, puis effectuer une revue de securite.
6. Configurer les variables d'environnement et les URLs publiques sur Render/Cloudflare.
7. Activer et connecter le serveur dans ChatGPT uniquement apres validation complete.

Aucun deploiement Render ne doit etre effectue automatiquement pendant cette implementation.
