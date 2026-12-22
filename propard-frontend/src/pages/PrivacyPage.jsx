export default function PrivacyPage() {
  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <a href="/help" style={styles.back}>← Retour</a>

        <h1 style={styles.title}>Politique de Confidentialité</h1>
        <p style={styles.date}>En vigueur depuis le 22 décembre 2026</p>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>1. Responsable du traitement</h2>

          <p style={styles.text}>
            Propard est un projet personnel développé et exploité par BananeVR,
            particulier domicilié en France.
          </p>

          <p style={styles.text}>
            Pour toute question relative à la protection des données personnelles
            ou pour exercer vos droits, vous pouvez contacter :
          </p>

          <p style={styles.text}>
            <a href="mailto:support@propard.site" style={styles.link}>
              support@propard.site
            </a>
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>2. Données traitées</h2>

          <p style={styles.text}>
            Propard applique un principe de minimisation des données et ne demande
            pas, pour la création d'un compte, d'adresse e-mail ou de numéro de
            téléphone.
          </p>

          <p style={styles.text}>
            Selon l'utilisation du service, les catégories de données suivantes
            peuvent être traitées :
          </p>

          <ul style={styles.list}>
            <li>
              Un nom d'utilisateur (pseudo) choisi par l'utilisateur
            </li>
            <li>
              Un nom d'affichage lorsqu'il est renseigné
            </li>
            <li>
              Un avatar lorsqu'il est renseigné
            </li>
            <li>
              Un mot de passe conservé sous forme de hachage et non sous sa
              forme lisible
            </li>
            <li>
              Une adresse IP alias générée aléatoirement et utilisée comme
              identifiant technique sur la plateforme
            </li>
            <li>
              L'adresse IP réelle utilisée lors de la création du compte et des
              connexions réussies, associée au compte, à la date et au type
              d'événement, à des fins de sécurité
            </li>
            <li>
              La date de création du compte
            </li>
            <li>
              Le statut en ligne ou hors ligne nécessaire au fonctionnement
              de certaines fonctionnalités
            </li>
            <li>
              Les relations entre utilisateurs nécessaires au fonctionnement
              des amis, demandes d'amis et blocages
            </li>
            <li>
              Les surnoms éventuellement associés aux relations d'amis
            </li>
            <li>
              Lorsque les notifications Push sont activées, les informations
              techniques de l'abonnement Push (notamment son endpoint et les
              clés nécessaires au fonctionnement du service Push)
            </li>
            <li>
              Une clé publique cryptographique utilisée pour permettre le
              chiffrement de bout en bout des communications
            </li>
            <li>
              Une sauvegarde chiffrée côté client de la clé privée E2EE,
              lorsqu'elle est créée pour permettre la récupération de l'identité
              cryptographique sur un autre navigateur ou appareil
            </li>
            <li>
              Les informations nécessaires au fonctionnement de la messagerie privée
            </li>
            <li>
              Les informations relatives aux groupes, notamment le nom et l'avatar
              du groupe lorsqu'ils sont utilisés, l'identité des membres, leurs rôles,
              les dates d'adhésion et de dernière lecture, ainsi que l'identifiant
              et la version des clés de groupe nécessaires au chiffrement
            </li>
            <li>
              Les contenus des messages de groupe sous forme chiffrée dans le
              fonctionnement normal du service, ainsi que les informations techniques
              associées aux messages, notamment leur auteur, leur groupe et leurs dates
            </li>
            <li>
              Les informations relatives à certaines annonces et à leur
              acceptation lorsqu'une telle fonctionnalité est utilisée
            </li>
            <li>
              Les demandes d'assistance et de récupération de compte : pseudo indiqué,
              type de demande, message initial, référence publique, hachage de la clé
              d'accès, échanges avec le personnel, statut et dates de la demande ainsi
              que, le cas échéant, un code de récupération chiffré et sa date d'expiration
            </li>
                        <li>
              Les informations nécessaires au traitement des signalements
              effectués par les utilisateurs, notamment le contenu signalé
              lorsque celui-ci est fourni dans le cadre du signalement
            </li>
            <li>
              Les demandes d'assistance et de récupération de compte : référence publique,
              type de demande, état, dates, réponse éventuelle, compte associé et membre du
              personnel chargé du traitement, ainsi que l'empreinte du jeton secret d'accès
            </li>
            <li>
              Certaines données techniques nécessaires à la sécurité et au
              fonctionnement du service, notamment les compteurs temporaires de
              limitation des requêtes et les résultats des vérifications anti-robot
            </li>
            <li>
              Lorsqu'une vérification anti-robot est déclenchée, le jeton CAPTCHA
              et les informations techniques nécessaires à sa validation par Cloudflare
              Turnstile
            </li>
            <li>
              Les fichiers joints : taille d'origine, nombre de morceaux, identifiants
              techniques de stockage, métadonnées chiffrées, empreintes d'intégrité,
              vecteurs d'initialisation et paquets de clés chiffrés destinés aux
              participants autorisés
            </li>
            <li>
              Les conversations Propard AI : titres, messages saisis, réponses générées et dates associées, ainsi que les informations de profil, d'amis ou de groupes utilisées pour répondre aux demandes lorsque les outils correspondants sont sollicités
            </li>
            <li>
              Les jetons de notification natifs Apple Push Notification service (APNs)
              lorsque les notifications iOS sont activées
            </li>
          </ul>

          <p style={styles.text}>
            Propard ne demande pas directement votre adresse e-mail ou votre
            numéro de téléphone pour créer un compte.
          </p>

          <p style={styles.text}>
            Propard n'utilise pas l'adresse IP comme identifiant du compte et ne la
            place pas dans le document principal du compte utilisateur. Lors de la
            création d'un compte et de chaque connexion réussie (mot de passe,
            passkey ou code de récupération), le serveur récupère l'adresse IP du
            visiteur au moyen du mécanisme de confiance des proxys décrit ci-dessus.
            L'adresse IP complète est chiffrée côté serveur avec AES-256-GCM avant
            son enregistrement dans une collection de sécurité distincte. Une
            empreinte HMAC est également calculée pour permettre les rapprochements
            techniques sans exposer l'adresse en clair. Les journaux applicatifs envoyés à Render par ce mécanisme ne
            contiennent pas l'adresse IP complète : ils contiennent uniquement
            l'identifiant de l'événement et cette empreinte. Les enregistrements IP sont programmés pour suppression automatique après
            180 jours. La consultation des adresses en clair est réservée au rôle
            propriétaire et chaque consultation est elle-même inscrite dans les
            journaux d'audit du personnel.</p>
          <p style={styles.text}>
            Les actions réalisées par les membres du personnel peuvent également
            donner lieu à des journaux d'audit contenant leur adresse IP. Les
            nouvelles entrées de ces journaux enregistrent cette adresse sous
            forme chiffrée. Les entrées historiques créées avant la mise en place
            de ce chiffrement peuvent encore contenir une adresse IP en clair.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>3. Finalités et bases juridiques</h2>

          <p style={styles.text}>
            Les données personnelles sont traitées uniquement pour des finalités
            déterminées et légitimes. Selon la nature du traitement, les bases
            juridiques utilisées sont notamment les suivantes :
          </p>

          <ul style={styles.list}>
            <li>
              <strong>Création et gestion du compte :</strong> exécution du
              contrat permettant l'utilisation du service.
            </li>
            <li>
              <strong>Authentification et accès au compte :</strong> exécution
              du contrat et sécurité du service.
            </li>
            <li>
              <strong>Messagerie et fonctionnalités sociales :</strong>
              exécution du contrat et fourniture des fonctionnalités demandées
              par l'utilisateur.
            </li>
            <li>
              <strong>Chiffrement et gestion des clés cryptographiques :</strong>
              exécution du contrat et sécurité des communications. Propard
              conserve notamment la clé publique nécessaire aux échanges
              chiffrés ainsi qu'une sauvegarde chiffrée de la clé privée lorsque
              cette sauvegarde est utilisée pour permettre la récupération de
              l'identité E2EE sur un autre navigateur ou appareil.
            </li>
            <li>
              <strong>
                Sécurité, prévention des abus et protection du service :
              </strong>
              intérêt légitime de Propard à maintenir un service sécurisé,
              fonctionnel et à prévenir les utilisations abusives.
            </li>
            <li>
              <strong>Traitement des signalements :</strong> intérêt légitime
              de Propard à faire respecter les règles du service et, lorsque
              cela est applicable, respect des obligations légales.
            </li>
            <li>
              <strong>Respect d'une obligation légale :</strong> lorsque la loi
              impose à Propard de conserver ou de communiquer certaines données.
            </li>
          </ul>

          <p style={styles.text}>
            Lorsqu'un traitement repose sur l'intérêt légitime, Propard veille
            à prendre en compte les droits et libertés des personnes concernées
            ainsi que leurs attentes raisonnables.
          </p>

          <p style={styles.text}>
            Propard ne vend ni ne loue les données personnelles de ses
            utilisateurs à des fins commerciales.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>
            4. Messages privés et chiffrement de bout en bout
          </h2>

          <p style={styles.text}>
            Les messages privés sont chiffrés de bout en bout (E2EE) avant leur
            transmission au serveur dans le fonctionnement normal du service.
            Le serveur reçoit et stocke donc le contenu des messages sous une
            forme chiffrée.
          </p>

          <p style={styles.text}>
            La paire de clés cryptographiques utilisée pour l'identité E2EE est
            générée côté client. La clé privée est conservée localement sur
            l'appareil dans le stockage du navigateur et n'est pas transmise
            au serveur en clair dans le fonctionnement normal du système.
          </p>

          <p style={styles.text}>
            Afin de permettre la récupération de la même identité E2EE sur un
            autre navigateur ou appareil, Propard peut également conserver une
            sauvegarde chiffrée de la clé privée.
          </p>

          <p style={styles.text}>
            Cette sauvegarde est chiffrée côté client avant d'être transmise au
            serveur. Le chiffrement de la sauvegarde utilise une clé dérivée du
            mot de passe du compte à l'aide d'un mécanisme de dérivation de clé,
            puis un chiffrement authentifié. Le mot de passe lui-même et la clé
            privée en clair ne sont pas transmis à Propard dans le cadre de ce
            mécanisme.
          </p>

          <p style={styles.text}>
            La sauvegarde chiffrée est stockée avec les paramètres cryptographiques
            nécessaires à sa tentative de déchiffrement, tels que le sel, le
            vecteur d'initialisation, le nombre d'itérations et le contenu
            chiffré. Ces éléments seuls ne permettent normalement pas de
            reconstituer la clé privée sans le secret nécessaire à la dérivation
            de la clé de sauvegarde.
          </p>

          <p style={styles.text}>
            Lorsqu'un utilisateur se reconnecte sur un autre navigateur ou
            appareil et fournit son mot de passe, le client peut récupérer cette
            sauvegarde et tenter de restaurer la même clé privée E2EE. Cela
            permet d'éviter qu'une nouvelle clé cryptographique soit créée
            automatiquement et rende les anciens messages chiffrés
            inaccessibles.
          </p>

          <p style={styles.text}>
            Si la sauvegarde chiffrée est absente, invalide ou impossible à
            déchiffrer, la récupération de l'identité E2EE peut rester
            impossible. La suppression ou la perte de toutes les copies
            disponibles de la clé privée peut notamment rendre définitivement
            inaccessible le contenu de certains messages chiffrés.
          </p>

          <p style={styles.text}>
            Propard ne dispose normalement pas de la clé privée en clair
            permettant de déchiffrer les messages privés. La présence d'une
            sauvegarde chiffrée côté serveur ne signifie donc pas que Propard
            possède directement la clé privée utilisable en clair.
          </p>

          <p style={styles.text}>
            L'implémentation du chiffrement constitue une mesure technique de
            protection des communications. Elle n'est pas présentée comme ayant
            fait l'objet d'un audit cryptographique professionnel indépendant.
          </p>

          <h3 style={styles.subsectionTitle}>Messages de groupe et chiffrement</h3>

          <p style={styles.text}>
            Les groupes disposent également d'un mécanisme de chiffrement côté client.
            Les clés de groupe sont protégées pour les membres autorisés au moyen de
            paquets de clés chiffrés. Le serveur conserve les éléments nécessaires au
            fonctionnement du groupe, notamment sa liste de membres, les rôles, la
            version de clé et les paquets de clés chiffrés.
          </p>

          <p style={styles.text}>
            Dans le fonctionnement normal du service, le contenu des messages de groupe
            est transmis et stocké sous forme chiffrée. Propard ne reçoit normalement
            pas le contenu de ces messages en clair. La clé de groupe peut être renouvelée
            lorsqu'une modification des membres le nécessite, notamment lors du retrait
            d'un membre.
          </p>

          <p style={styles.text}>
            Les messages de groupe peuvent être modifiés ou supprimés selon les
            fonctionnalités du service. Certaines informations techniques peuvent rester
            conservées lorsque cela est nécessaire au fonctionnement, à la sécurité,
            à la gestion des signalements ou au respect d'une obligation légale.
          </p>

          <p style={styles.text}>
            La fonctionnalité « Signaler » constitue une exception volontaire au
            fonctionnement habituel du chiffrement. Lorsqu'un utilisateur signale un
            message privé, un message de groupe ou une conversation entière, jusqu'à
            2 000 messages présents dans l'historique chargé au moment du signalement
            peuvent être transmis à Propard et enregistrés avec le signalement. Pour
            un signalement de conversation entière, cela inclut les messages envoyés
            par la personne qui signale et ceux des autres participants. Les éléments
            transmis peuvent être consultés par l'équipe de modération afin d'examiner
            le signalement.
          </p>

          <p style={styles.text}>
            Le contenu transmis lors d'un signalement peut être examiné afin de
            déterminer si le contenu enfreint les CGU ou la réglementation
            applicable et afin de permettre la prise de mesures appropriées.
          </p>

          <p style={styles.text}>
            Les messages supprimés sont supprimés de la base de données utilisée
            par le service. Des copies techniques temporaires peuvent toutefois
            subsister lorsqu'elles sont nécessaires au fonctionnement, à la
            sécurité ou au respect d'une obligation légale.
          </p>
        </div>


        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>5. Appels audio et vidéo</h2>

          <p style={styles.text}>
            Lorsque vous utilisez les appels audio et vidéo, Propard traite les
            données techniques nécessaires à l'établissement et au maintien de
            la communication en temps réel.
          </p>

          <p style={styles.text}>
            Les appels audio utilisent le microphone et les appels vidéo peuvent
            utiliser la caméra, uniquement lorsque vous activez ces fonctionnalités
            et accordez les autorisations nécessaires à votre appareil.
          </p>

          <p style={styles.text}>
            Les communications en temps réel utilisent WebRTC. Selon les conditions
            réseau, des serveurs STUN ou TURN peuvent être utilisés pour permettre
            l'établissement ou le relais de la communication. Certains services
            techniques de relais peuvent être fournis par Metered.
          </p>

          <p style={styles.text}>
            Propard ne décrit pas les appels comme faisant partie du système E2EE
            des messages privés. Les flux audio et vidéo sont protégés par les
            mécanismes de sécurité du protocole WebRTC et de la connexion en temps réel,
            sans que cela signifie que Propard possède les mêmes garanties cryptographiques
            que le chiffrement E2EE des messages.
          </p>

          <p style={styles.text}>
            Propard ne prévoit pas de fonctionnalité d'enregistrement des appels dans
            le service. Les utilisateurs restent toutefois responsables des contenus
            qu'ils diffusent et des éventuels enregistrements réalisés par des moyens
            externes au service.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>6. Modération, bannissements et sécurité des comptes</h2>

          <p style={styles.text}>
            Pour assurer la sécurité du service et faire respecter les CGU, Propard
            peut traiter des informations de modération liées à un compte, notamment
            son statut de bannissement, la date du bannissement, sa date d'expiration
            lorsqu'il s'agit d'un bannissement temporaire, ainsi que le motif associé
            lorsqu'il est renseigné.
          </p>

          <p style={styles.text}>
            Lorsqu'un bannissement est appliqué, la session du compte peut être
            invalidée et les connexions actives peuvent être interrompues. Ces mesures
            sont nécessaires à la prévention des abus et à la protection du service.
          </p>

          <p style={styles.text}>
            Les informations de bannissement sont conservées pendant la durée nécessaire
            à la gestion de la mesure, à la sécurité du service, au traitement d'une
            contestation éventuelle ou au respect d'une obligation légale.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>
            5. Signalements et destinataires
          </h2>

          <p style={styles.text}>
            Lorsqu'un utilisateur effectue un signalement, Propard peut traiter
            notamment l'identifiant du message, les utilisateurs concernés, le
            motif du signalement, la date du message et le contenu signalé
            lorsque celui-ci est nécessaire au traitement du signalement.
          </p>

          <p style={styles.text}>
            Les informations nécessaires au traitement d'un signalement sont
            enregistrées dans une collection dédiée de la base de données de
            Propard. Elles peuvent notamment comprendre le contenu du message
            signalé, le compte ayant effectué le signalement, le compte signalé,
            l'identifiant du message, le motif du signalement ainsi que les
            dates associées.
          </p>

          <p style={styles.text}>
            Ces informations sont accessibles uniquement dans le cadre de
            l'administration et de la modération de Propard. Elles sont utilisées
            afin d'examiner les signalements, de faire respecter les présentes
            CGU, de prévenir les abus et, lorsque cela est nécessaire, de
            répondre aux obligations légales applicables.
          </p>

          <p style={styles.text}>
            Les signalements peuvent être classés comme nouveaux, traités ou
            rejetés. Les informations associées à un signalement peuvent être
            supprimées lorsqu'elles ne sont plus nécessaires à son traitement,
            sous réserve des obligations légales ou des nécessités liées à la
            sécurité et à la défense des droits de Propard.
          </p>

          <p style={styles.text}>
            Le contenu transmis dans le cadre d'un signalement constitue une
            exception au fonctionnement habituel du chiffrement de bout en bout :
            lorsqu'un utilisateur choisit volontairement de signaler un message privé
            ou de groupe, le contenu fourni dans le signalement peut être enregistré en clair
            afin de permettre son examen.
          </p>

          <p style={styles.text}>
            Propard ne transmet actuellement plus les signalements à Discord.
            Le système de traitement des signalements est directement intégré
            à l'infrastructure de Propard.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>
            6. Hébergement et prestataires techniques
          </h2>

          <p style={styles.text}>
            Propard utilise plusieurs prestataires techniques nécessaires à son
            fonctionnement, notamment :
          </p>

          <ul style={styles.list}>
            <li>
              <strong>Render</strong> pour l'hébergement et l'exécution du
              service ;
            </li>
            <li>
              <strong>MongoDB Atlas</strong> pour l'hébergement de la base de
              données ;
            </li>
            <li>
              <strong>Metered</strong> pour certains services techniques liés
              au relais TURN utilisé lors des communications en temps réel ;
            </li>
            <li>
              <strong>Cloudflare</strong> pour la vérification anti-robot via Turnstile
              lorsque cette vérification est déclenchée.
            </li>
            <li>
              <strong>Filebase</strong> pour le stockage des objets correspondant aux
              morceaux de fichiers chiffrés ;
            </li>
            <li>
              <strong>Groq</strong> pour le traitement des demandes adressées à Propard AI
              et la génération des réponses ;
          <p style={styles.text}>
            La traduction de messages via Propard AI et la transcription audio de secours transmettent le texte ou l’enregistrement audio à Groq pour traitement. Avant le premier envoi de ce type, Propard demande une confirmation explicite et enregistre ce choix sur le compte. Ces données sont temporairement traitées hors du chiffrement de bout en bout par le prestataire. L’utilisateur peut refuser ; dans ce cas, le contenu n’est pas envoyé à Groq. Tu peux refuser ce traitement avant le premier envoi.
          </p>

            </li>
            <li>
              <strong>Apple</strong> pour l'acheminement des notifications natives iOS
              via Apple Push Notification service (APNs) ;
            </li>

          </ul>

          <p style={styles.text}>
            Les journaux de sécurité contenant les adresses IP chiffrées sont
            conservés dans MongoDB Atlas. Render héberge le serveur et reçoit, pour ce mécanisme,
            des journaux applicatifs qui ne contiennent pas l'adresse IP complète,
            mais uniquement une empreinte HMAC non réversible sans le secret
            conservé séparément dans la configuration sécurisée du service.
          </p>

          <p style={styles.text}>
            Les sauvegardes chiffrées de clés E2EE sont stockées dans la base de
            données de Propard lorsqu'elles sont utilisées par le service. Elles
            sont transmises sous une forme chiffrée depuis le client.
          </p>

          <p style={styles.text}>
            Lorsqu'une vérification anti-robot est nécessaire, le navigateur charge
            le service Cloudflare Turnstile et Propard transmet le jeton de vérification
            au service de validation de Cloudflare. Cloudflare peut traiter les données
            techniques nécessaires à cette vérification conformément à ses propres
            conditions et à sa politique de confidentialité. Turnstile n'est pas
            déclenché pour chaque action et intervient uniquement sur certaines
            fonctionnalités ou lorsque des limites sont atteintes.
          </p>

          <p style={styles.text}>
            Les signalements sont enregistrés directement dans la base de données
            utilisée par Propard et ne sont pas transmis à un service tiers de
            messagerie ou de notification pour leur traitement.
          </p>

          <p style={styles.text}>
            Ces prestataires peuvent traiter certaines données personnelles
            nécessaires à leurs fonctions respectives. Leur intervention est
            limitée aux finalités techniques pour lesquelles ils sont utilisés.
          </p>

          <p style={styles.text}>
            Certains prestataires peuvent traiter ou stocker des données en
            dehors de l'Union européenne. Lorsque des données personnelles sont
            transférées vers un pays situé en dehors de l'Espace économique
            européen, Propard applique ou exige l'application du mécanisme de
            transfert prévu par le RGPD lorsqu'il est applicable, notamment une
            décision d'adéquation ou des garanties appropriées.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Transferts et stockage des fichiers</h2>
          <p style={styles.text}>
            Render indique héberger et exploiter ses services aux États-Unis. Filebase
            utilise un point d'accès S3 mondial et ne propose pas de région de bucket
            sélectionnable dans l'intégration utilisée par Propard. La localisation
            physique précise des objets ne peut donc pas être déterminée à partir du code
            de Propard. Les prestataires peuvent traiter des données dans plusieurs pays,
            selon leurs infrastructures et leurs propres engagements contractuels.
          </p>
          <p style={styles.text}>
            Les transferts de données hors de l'Espace économique européen doivent être
            encadrés par un mécanisme conforme au RGPD lorsqu'il est requis. Les garanties
            effectivement applicables dépendent des contrats et paramètres des prestataires.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>8. Durées de conservation</h2>

          <p style={styles.text}>
            Propard ne conserve pas les données personnelles plus longtemps que
            nécessaire aux finalités pour lesquelles elles sont traitées, sous
            réserve des durées pouvant être imposées par la loi ou nécessaires à
            la constatation, à l'exercice ou à la défense de droits en justice.
          </p>

          <ul style={styles.list}>
            <li>
              <strong>Données du compte :</strong> pendant la durée d'existence
              du compte, sous réserve des périodes de conservation ou
              d'archivage nécessaires pour des raisons légales ou de sécurité.
            </li>
            <li>
              <strong>Suppression du compte :</strong> les données destinées à
              être supprimées sont supprimées conformément au fonctionnement du
              service. Lorsqu'une période de restauration de 30 jours est
              applicable, certaines données restent temporairement conservées
              pendant cette période afin de permettre la restauration du compte.
            </li>
            <li>
              <strong>Messages privés et messages de groupe :</strong> pendant la durée
              nécessaire au fonctionnement de la messagerie et des groupes, jusqu'à leur
              suppression ou jusqu'à la suppression définitive du compte ou du groupe,
              selon le fonctionnement du service, sous réserve des obligations légales
              applicables et des informations techniques pouvant rester nécessaires à la
              sécurité ou au traitement des signalements.
            </li>
            <li>
              <strong>Demandes d'assistance et de récupération :</strong> jusqu'à leur
              résolution puis pendant la durée nécessaire au suivi, à la sécurité et
              aux éventuelles contestations. Le code actuel ne définit pas de suppression
              automatique à échéance fixe pour ces demandes ; la durée doit être définie
              et appliquée par l'exploitant.
            </li>
                        <li>
              <strong>Abonnements aux notifications Push :</strong> tant que
              les notifications sont activées sur l'appareil concerné. Ils
              peuvent être supprimés lorsque l'utilisateur désactive les
              notifications ou lorsque l'abonnement devient invalide.
            </li>
            <li>
              <strong>Clé publique et sauvegarde E2EE :</strong> pendant la
              durée nécessaire au fonctionnement du chiffrement, à la
              récupération de l'identité E2EE et à la fourniture des
              fonctionnalités associées, sous réserve des obligations légales
              applicables. La sauvegarde est conservée sous forme chiffrée.
            </li>
            <li>
              <strong>Signalements :</strong> pendant la durée nécessaire à leur
              traitement, à la gestion d'une contestation éventuelle ou au
              respect d'une obligation légale. Les signalements enregistrés dans
              la base de données de Propard peuvent être supprimés lorsqu'ils
              ne sont plus nécessaires aux finalités pour lesquelles ils ont été
              conservés, sous réserve des obligations légales ou des nécessités
              liées à la sécurité et à la défense des droits de Propard.
            </li>
            <li>
              <strong>Conversations Propard AI :</strong> elles sont conservées dans la base de données jusqu'à leur suppression par l'utilisateur. Le code actuel ne définit pas de durée automatique d'expiration pour ces conversations. Le code conserve au maximum les 80 derniers messages par conversation et ne définit pas de durée automatique d'expiration pour ces conversations.
            </li>
            <li>
              <strong>Adresses IP liées à la sécurité des comptes :</strong>
              180 jours à compter de chaque création de journal, puis suppression
              automatique. Les empreintes HMAC associées suivent la même durée.
              Une conservation séparée peut être prolongée uniquement lorsqu'elle
              est nécessaire à la gestion d'un incident ou d'un contentieux, dans
              les limites prévues par la réglementation.
            </li>
            <li>
              <strong>Données techniques et de sécurité :</strong> pendant la
              durée nécessaire à la sécurité et au fonctionnement du service,
              selon les politiques de conservation applicables aux prestataires
              concernés.
            </li>
          </ul>

          <p style={styles.text}>
            Les durées de conservation peuvent différer selon la finalité et la
            catégorie de données concernée. Les données devenues inutiles sont
            supprimées, anonymisées ou archivées lorsque la réglementation le
            permet ou l'impose.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>9. Suppression du compte</h2>

          <p style={styles.text}>
            L'utilisateur peut demander la suppression de son compte selon les
            fonctionnalités proposées par Propard.
          </p>

          <p style={styles.text}>
            Lorsqu'une période de restauration de 30 jours est prévue, le compte
            est temporairement rendu inactif et certaines informations sont
            conservées pendant cette période afin de permettre une restauration
            volontaire.
          </p>

          <p style={styles.text}>
            À l'issue de cette période, lorsque la suppression définitive est
            effectuée, les données du compte et les relations associées sont
            supprimées conformément au fonctionnement du service, sous réserve
            des données qui doivent être conservées pour respecter une
            obligation légale, assurer la sécurité ou défendre des droits en
            justice.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>10. Mineurs</h2>

          <p style={styles.text}>
            Propard peut être utilisé par des personnes mineures dans les limites
            prévues par ses CGU et la réglementation applicable.
          </p>

          <p style={styles.text}>
            Lorsque le traitement de données personnelles d'un mineur repose
            sur le consentement dans le cadre d'un service de la société de
            l'information, les règles françaises relatives au consentement des
            mineurs s'appliquent. En France, lorsqu'un tel traitement repose sur
            le consentement et concerne un enfant de moins de 15 ans, le
            consentement doit être donné ou autorisé dans les conditions prévues
            par la réglementation, notamment avec l'intervention du titulaire
            de l'autorité parentale lorsque celle-ci est requise.
          </p>

          <p style={styles.text}>
            Les traitements nécessaires au fonctionnement du service ne sont pas
            automatiquement fondés sur le consentement. Leur base juridique est
            déterminée en fonction de leur finalité, conformément au RGPD.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>11. Vos droits au titre du RGPD</h2>

          <p style={styles.text}>
            Conformément au RGPD et dans les conditions prévues par celui-ci,
            vous disposez notamment des droits suivants :
          </p>

          <ul style={styles.list}>
            <li>
              <strong>Droit d'accès :</strong> obtenir la confirmation que vos
              données sont traitées et, lorsque les conditions sont réunies,
              obtenir une copie de celles-ci.
            </li>
            <li>
              <strong>Droit de rectification :</strong> demander la correction
              de données personnelles inexactes ou incomplètes.
            </li>
            <li>
              <strong>Droit à l'effacement :</strong> demander la suppression
              de vos données lorsque les conditions légales sont réunies.
            </li>
            <li>
              <strong>Droit à la limitation :</strong> demander la limitation
              temporaire de certains traitements dans les situations prévues
              par le RGPD.
            </li>
            <li>
              <strong>Droit d'opposition :</strong> vous opposer à certains
              traitements fondés sur l'intérêt légitime lorsque les conditions
              légales sont réunies.
            </li>
            <li>
              <strong>Droit à la portabilité :</strong> recevoir certaines
              données personnelles dans un format structuré, couramment utilisé
              et lisible par machine lorsque les conditions du droit à la
              portabilité sont réunies.
            </li>
          </ul>

          <p style={styles.text}>
            Pour exercer vos droits, contactez :
          </p>

          <p style={styles.text}>
            <a href="mailto:support@propard.site" style={styles.link}>
              support@propard.site
            </a>
          </p>

          <p style={styles.text}>
            Propard répond aux demandes dans les délais prévus par le RGPD.
            Lorsque cela est nécessaire pour protéger les données personnelles,
            des informations complémentaires peuvent être demandées afin de
            vérifier raisonnablement l'identité du demandeur.
          </p>

          <p style={styles.text}>
            Vous disposez également du droit d'introduire une réclamation auprès
            de la Commission Nationale de l'Informatique et des Libertés (CNIL).
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>12. Cookies et stockage local</h2>

          <p style={styles.text}>
            Propard n'utilise pas de cookies publicitaires ou de cookies de
            suivi destinés à établir des profils publicitaires.
          </p>

          <p style={styles.text}>
            Le navigateur peut utiliser son stockage local (localStorage) pour
            conserver certaines informations nécessaires au fonctionnement de
            l'application, notamment la session de connexion et certaines
            préférences d'affichage telles que le thème clair ou sombre.
          </p>

          <p style={styles.text}>
            Le stockage local peut également contenir la clé privée E2EE
            nécessaire au fonctionnement des communications chiffrées sur
            l'appareil. Cette clé privée n'est pas transmise au serveur en clair.
          </p>

          <p style={styles.text}>
            En complément, une sauvegarde chiffrée de cette clé privée peut être
            conservée côté serveur afin de permettre sa récupération lors d'une
            nouvelle connexion sur un autre navigateur ou appareil. Cette
            sauvegarde est chiffrée côté client et ne contient pas le mot de
            passe utilisé pour la protéger.
          </p>

          <p style={styles.text}>
            La suppression du stockage local peut donc supprimer la copie locale
            de la clé privée. Lorsque la sauvegarde E2EE correspondante est
            toujours disponible, le client peut tenter de restaurer cette clé
            lors d'une nouvelle connexion avec le mot de passe du compte.
          </p>

          <p style={styles.text}>
            Ces mécanismes ne sont pas utilisés par Propard pour vendre des
            données personnelles ou réaliser du suivi publicitaire.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>13. Décisions automatisées et profilage</h2>

          <p style={styles.text}>
            Propard ne met pas en œuvre de décision automatisée produisant des
            effets juridiques ou des effets significatifs similaires à l'égard
            des utilisateurs.
          </p>

          <p style={styles.text}>
            Propard n'utilise pas les données personnelles des utilisateurs pour
            établir des profils publicitaires.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>14. Sécurité</h2>

          <p style={styles.text}>
            Propard met en œuvre des mesures techniques destinées à protéger les
            données personnelles contre les accès non autorisés, la perte,
            l'altération ou la divulgation non autorisée.
          </p>

          <p style={styles.text}>
            Ces mesures comprennent notamment le hachage des mots de passe,
            l'utilisation du chiffrement pour les messages privés, la protection
            cryptographique des sauvegardes de clés E2EE, des contrôles d'accès,
            des mécanismes de limitation des requêtes et différentes mesures de
            sécurité applicative.
          </p>

          <p style={styles.text}>
            Certaines actions font l'objet de limites temporaires afin de réduire
            le spam et les abus. Selon la fonctionnalité et le nombre de tentatives,
            une vérification Cloudflare Turnstile peut être demandée. Les compteurs
            de limitation sont des données techniques de sécurité et leur fonctionnement
            peut être réinitialisé ou modifié pour protéger le service.
          </p>

          <p style={styles.text}>
            La sauvegarde de clé E2EE est chiffrée côté client avant son stockage
            sur le serveur. Propard ne reçoit pas le mot de passe utilisé pour
            dériver la clé permettant de déchiffrer cette sauvegarde.
          </p>

          <p style={styles.text}>
            L'implémentation du chiffrement constitue une mesure technique de
            protection des communications. Elle n'est pas présentée comme ayant
            fait l'objet d'un audit cryptographique professionnel indépendant.
          </p>

          <p style={styles.text}>
            Aucune mesure de sécurité ne pouvant garantir un risque nul, Propard
            ne peut garantir une sécurité absolue des données.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>15. Mise à jour de cette politique</h2>

          <p style={styles.text}>
            Cette politique peut être mise à jour lorsque le fonctionnement de
            Propard, les traitements de données, les prestataires utilisés ou
            les exigences légales évoluent.
          </p>

          <p style={styles.text}>
            La date indiquée en haut de cette page correspond à la dernière
            version en vigueur.
          </p>
        </div>


        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>16. Propard AI et traitement par Groq</h2>

          <p style={styles.text}>
            Propard AI est une fonctionnalité facultative utilisée à l'initiative
            de l'utilisateur. Lorsque vous lui adressez une demande, le texte de
            cette demande ainsi qu'un extrait de l'historique récent de la
            conversation avec Propard AI sont transmis au service d'inférence de
            Groq afin de générer une réponse. Le code limite cet historique à
            quatre messages précédents et à 3 000 caractères au total ; le message
            courant peut contenir jusqu'à 6 000 caractères.
          </p>

          <p style={styles.text}>
            Selon la demande et les outils déclenchés, Propard AI peut également
            accéder à certaines informations du compte connecté : pseudo, nom
            d'affichage, avatar, rôle sur la plateforme et date de création du
            compte ; informations limitées sur les amis (jusqu'à dix entrées) ;
            ou informations sur les groupes auxquels l'utilisateur appartient
            (jusqu'à huit entrées). Les informations nécessaires à la réponse
            peuvent être transmises à Groq avec la demande. Propard AI ne reçoit
            pas un accès général à tous les comptes ni à toutes les conversations.
          </p>

          <p style={styles.text}>
            Pour lire le dernier message privé ou de groupe à la demande de
            l'utilisateur, le navigateur récupère le message chiffré puis le
            déchiffre localement avec les clés présentes sur l'appareil. Le texte
            déchiffré est affiché dans l'interface Propard AI, mais ce mécanisme
            ne le transmet pas à Groq et ne l'ajoute pas à l'historique enregistré
            de la conversation IA.
          </p>

          <p style={styles.text}>
            Les conversations Propard AI (titre, messages saisis, réponses et
            dates associées) sont enregistrées dans la base de données de Propard.
            Le code conserve au maximum les 80 derniers messages d'une conversation.
            Aucune durée automatique d'expiration propre à ces conversations
            n'est actuellement définie dans le code. L'utilisateur peut supprimer
            individuellement une conversation depuis l'interface Propard AI.
          </p>

          <p style={styles.text}>
            Groq est un prestataire distinct qui traite les demandes et les
            informations contextuelles nécessaires pour fournir l'inférence.
            Selon sa documentation publique consultée le 15 novembre 2026,
            Groq indique ne pas conserver par défaut les entrées et sorties des
            requêtes d'inférence, mais pouvoir enregistrer temporairement des
            données de requête en cas de problème de fiabilité ou de suspicion
            d'abus, pour une durée pouvant aller jusqu'à 30 jours, sauf obligation
            légale de conservation plus longue. Les métadonnées d'utilisation
            peuvent être conservées séparément. La région exacte de traitement
            applicable à chaque requête et les paramètres contractuels du compte
            API de Propard ne sont pas déterminés par le code de Propard.
            Consultez la
            <a href="https://console.groq.com/docs/your-data" style={styles.link}> documentation de Groq sur les données</a>
            et ses
            <a href="https://console.groq.com/docs/legal" style={styles.link}> politiques juridiques</a>.
          </p>

          <p style={styles.text}>
            Les demandes adressées à Propard AI sont utilisées pour fournir la
            fonctionnalité sollicitée et assurer la sécurité du service. Ne
            transmettez pas à l'assistant de mots de passe, de clés privées,
            de codes de récupération ou d'autres secrets. Les réponses générées
            peuvent être inexactes et doivent être vérifiées.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Demandes d'assistance et récupération de compte</h2>

          <p style={styles.text}>
            Le suivi d'une demande repose sur une référence publique et un lien d'accès
            individuel contenant un secret. Le serveur conserve une empreinte du jeton secret
            dans le champ prévu à cet effet, et non le jeton brut dans ce champ. Le lien permet
            d'accéder à la demande sans adresse e-mail ; toute personne qui le possède peut
            potentiellement consulter les informations associées. Gardez-le confidentiel.
          </p>

          <p style={styles.text}>
            Les demandes et les réponses peuvent être consultées par le personnel autorisé.
            Les données associées sont conservées pendant la durée nécessaire au suivi de la
            demande, à la sécurité du service et au respect des obligations légales applicables.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>17. Intégration MCP et connexion à ChatGPT</h2>

          <p style={styles.text}>
            Propard peut être connecté à un client compatible avec le Model Context
            Protocol (MCP), notamment ChatGPT, lorsque l'utilisateur choisit cette
            connexion et autorise explicitement les accès demandés depuis l'écran
            de consentement Propard. Les outils MCP sont en lecture seule et ne fonctionnent qu'avec les
            autorisations accordées.
          </p>

          <p style={styles.text}>
            Selon les autorisations accordées, les données susceptibles d'être
            transmises au client connecté sont limitées aux informations suivantes :
            les informations publiques du profil (pseudo, nom affiché, statut et
            badge), les informations de la liste d'amis (pseudos, noms affichés,
            surnoms et badges), ainsi que les informations de groupe (nom, nombre
            de membres et rôle de l'utilisateur dans le groupe). Les identifiants
            internes des comptes et des groupes, ainsi que les dates de création
            et d'activité, ne sont pas renvoyés par les outils MCP.
          </p>

          <p style={styles.text}>
            Ces informations sont transmises au client MCP à la suite d'une
            demande effectuée dans ce client. Elles peuvent ensuite être traitées
            par le fournisseur de ce client, notamment OpenAI lorsque ChatGPT est
            utilisé, conformément à ses propres conditions et règles de
            confidentialité. Propard ne détermine pas les durées de conservation,
            les lieux de traitement ou les paramètres de compte appliqués par
            ce fournisseur.
          </p>

          <p style={styles.text}>
            Les outils MCP de Propard ne donnent pas accès aux messages privés,
            aux messages de groupe, aux fichiers, aux clés privées E2EE, aux
            sauvegardes de clés, aux mots de passe, aux codes de récupération,
            aux sessions, aux journaux de sécurité ou aux données internes de
            modération. Les messages chiffrés ne sont pas déchiffrés par le
            serveur MCP.
          </p>

          <p style={styles.text}>
            Pour sécuriser cette connexion, Propard conserve des informations
            techniques OAuth telles que les métadonnées du client, les URI de
            redirection, les autorisations demandées, les dates d'expiration et
            de révocation, ainsi que les empreintes cryptographiques des codes
            et jetons. Les jetons d'accès et de renouvellement sont stockés sous
            forme hachée et non sous leur valeur brute. Les codes d'autorisation
            expirent après cinq minutes, les demandes de consentement après dix
            minutes, les jetons d'accès après une heure et les jetons de
            renouvellement après trente jours, sauf révocation anticipée.
          </p>

          <p style={styles.text}>
            L'utilisateur peut refuser la connexion ou les autorisations
            proposées. Il peut également retirer la connexion depuis l'interface
            du client lorsqu'une fonction de déconnexion ou de révocation est
            disponible. L'API Propard prend en charge la révocation des jetons.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>18. Contact</h2>

          <p style={styles.text}>
            Pour toute question concernant cette politique, le traitement de vos
            données personnelles ou l'exercice de vos droits :
          </p>

          <p style={styles.text}>
            <a href="mailto:support@propard.site" style={styles.link}>
              support@propard.site
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    background: 'var(--bg-primary)',
    display: 'flex',
    justifyContent: 'center',
    padding: '40px 16px'
  },

  card: {
    background: 'var(--bg-secondary)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius)',
    padding: '40px',
    width: '100%',
    maxWidth: '700px',
    height: 'fit-content'
  },

  back: {
    fontSize: '13px',
    color: 'var(--text-secondary)',
    textDecoration: 'none',
    display: 'block',
    marginBottom: '24px'
  },

  title: {
    fontFamily: 'var(--font-mono)',
    fontSize: '26px',
    fontWeight: '700',
    color: 'var(--text-primary)',
    marginBottom: '8px'
  },

  date: {
    fontSize: '13px',
    color: 'var(--text-muted)',
    marginBottom: '32px'
  },

  section: {
    marginBottom: '28px'
  },

  subsectionTitle: {
    margin: '18px 0 8px',
    color: 'var(--text-primary)',
    fontSize: '16px',
    fontWeight: '700'
  },

  sectionTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--text-primary)',
    marginBottom: '10px'
  },

  text: {
    fontSize: '14px',
    color: 'var(--text-secondary)',
    lineHeight: '1.7',
    marginBottom: '8px'
  },

  list: {
    fontSize: '14px',
    color: 'var(--text-secondary)',
    lineHeight: '1.7',
    paddingLeft: '20px',
    marginBottom: '8px'
  },

  link: {
    color: 'var(--accent)',
    textDecoration: 'none'
  }
};