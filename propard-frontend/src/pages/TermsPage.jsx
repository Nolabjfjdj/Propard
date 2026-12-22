export default function TermsPage() {
  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <a href="/help" style={styles.back}>← Retour</a>

        <h1 style={styles.title}>Conditions Générales d'Utilisation</h1>
        <p style={styles.date}>En vigueur depuis le 22 décembre 2026</p>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>1. Présentation du service</h2>

          <p style={styles.text}>
            Propard (<a href="https://propard.site" style={styles.link}>propard.site</a>)
            est une plateforme de messagerie instantanée permettant à des utilisateurs
            de communiquer via des adresses IP aliases anonymes.
          </p>

          <p style={styles.text}>
            Le service est développé et exploité par BananeVR, particulier domicilié en France.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>2. Acceptation des CGU</h2>

          <p style={styles.text}>
            En créant un compte sur Propard, vous acceptez les présentes Conditions
            Générales d'Utilisation. Si vous n'acceptez pas ces conditions, vous ne
            devez pas utiliser le service.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>3. Accès au service</h2>

          <p style={styles.text}>
            L'accès à Propard est gratuit et ouvert aux personnes âgées d'au moins 13 ans.
          </p>

          <p style={styles.text}>
            Chaque utilisateur est responsable de la confidentialité de ses identifiants
            de connexion et de l'utilisation effectuée depuis son compte.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>4. Règles de comportement</h2>

          <p style={styles.text}>
            En utilisant Propard, vous vous engagez à ne pas :
          </p>

          <ul style={styles.list}>
            <li>Harceler, menacer ou intimider d'autres utilisateurs</li>
            <li>Diffuser des contenus ou utiliser le service à des fins illégales</li>
            <li>Diffuser des contenus haineux, pornographiques ou faisant l'apologie de violences</li>
            <li>Usurper l'identité d'une autre personne</li>
            <li>Tenter de pirater, compromettre ou surcharger les serveurs du service, notamment par DDoS ou injection</li>
            <li>Exploiter une vulnérabilité ou contourner volontairement les mesures de sécurité du service</li>
            <li>Utiliser le service à des fins commerciales sans autorisation</li>
            <li>Créer ou utiliser des comptes automatisés (bots) sans autorisation explicite</li>
            <li>Diffuser des logiciels malveillants, du phishing ou des liens frauduleux</li>
            <li>Utiliser Propard pour porter atteinte aux droits ou à la sécurité d'autrui</li>
          </ul>

          <p style={styles.text}>
            Ces règles s'appliquent également aux groupes, à leurs profils et
            aux messages qui y sont échangés. Le fait qu'un contenu soit envoyé
            dans un groupe ne dispense pas son auteur du respect des présentes CGU.
          </p>

          <p style={styles.text}>
            Tout manquement aux présentes règles peut entraîner la suspension,
            la restriction ou la suppression définitive du compte concerné.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>5. Groupes et messages de groupe</h2>

          <p style={styles.text}>
            Propard permet aux utilisateurs de créer et de rejoindre des groupes
            avec certains de leurs amis. Les groupes peuvent comporter un propriétaire,
            des administrateurs et des membres, selon les fonctionnalités disponibles.
          </p>

          <p style={styles.text}>
            Le propriétaire et les administrateurs disposent de certaines possibilités
            de gestion du groupe, notamment concernant les membres et les paramètres
            prévus par le service. Les membres doivent respecter les présentes CGU dans
            les groupes auxquels ils participent.
          </p>

          <p style={styles.text}>
            Les messages de groupe sont chiffrés côté client dans le fonctionnement
            normal du service. Propard stocke le contenu des messages de groupe sous
            une forme chiffrée et ne reçoit normalement pas leur contenu en clair.
            Le système utilise des clés de groupe et des paquets de clés chiffrés
            associés aux membres autorisés.
          </p>

          <p style={styles.text}>
            Lorsqu'un membre est retiré d'un groupe, le service peut procéder à une
            rotation de la clé du groupe afin que les nouveaux messages soient protégés
            avec une nouvelle version de clé et que le membre retiré ne puisse plus
            recevoir les nouvelles clés du groupe.
          </p>

          <p style={styles.text}>
            Les messages de groupe peuvent être modifiés ou supprimés selon les
            fonctionnalités disponibles. Une suppression peut conserver certaines
            informations techniques ou historiques nécessaires au fonctionnement,
            à la sécurité ou au traitement d'un signalement.
          </p>

          <p style={styles.text}>
            Un message de groupe peut être signalé par un utilisateur lorsqu'il estime
            qu'il contrevient aux présentes CGU ou à la réglementation applicable.
            Comme pour les messages privés signalés, le contenu fourni volontairement
            dans le cadre d'un signalement peut être transmis et examiné par Propard
            lorsque cela est nécessaire au traitement du signalement.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>
            6. Messages privés, chiffrement et signalements
          </h2>

          <p style={styles.text}>
            Les communications privées échangées sur Propard utilisent un système
            de chiffrement de bout en bout (E2EE).
          </p>

          <p style={styles.text}>
            Dans le fonctionnement normal du service, le contenu des messages privés
            chiffrés n'est pas accessible en clair à Propard. Le chiffrement a notamment
            pour objectif de protéger la confidentialité des communications entre les
            utilisateurs.
          </p>

          <p style={styles.text}>
            Propard ne procède pas à une lecture ou à une modération préalable du contenu
            des conversations privées.
          </p>

          <p style={styles.text}>
            Les clés privées nécessaires au fonctionnement du chiffrement sont générées
            et utilisées côté client. Elles ne sont pas transmises au serveur en clair.
            Afin de permettre la récupération de l'identité E2EE sur un autre navigateur
            ou appareil, Propard peut également stocker une sauvegarde chiffrée de la
            clé privée. Cette sauvegarde est chiffrée côté client avant sa transmission
            au serveur et n'est pas accompagnée du mot de passe permettant de la
            déchiffrer.
          </p>

          <p style={styles.text}>
            Cette sauvegarde permet notamment de retrouver la même identité
            cryptographique lors d'une nouvelle connexion sur un autre navigateur
            ou appareil, lorsque les informations nécessaires à sa récupération sont
            disponibles. Propard ne reçoit pas le mot de passe utilisé pour protéger
            cette sauvegarde.
          </p>

          <p style={styles.text}>
            Les utilisateurs restent responsables de l'utilisation qu'ils font du service
            et doivent respecter les présentes CGU ainsi que les lois et règlements
            applicables.
          </p>

          <p style={styles.text}>
            Propard permet aux utilisateurs de signaler certains contenus qu'ils estiment
            contraires aux présentes CGU ou à la réglementation applicable.
          </p>

          <p style={styles.text}>
            Lorsqu'un utilisateur signale un message privé, un message de groupe ou une
            conversation entière depuis son en-tête, les informations transmises à Propard
            peuvent inclure jusqu'à 2 000 messages présents dans l'historique chargé au
            moment du signalement. Pour une conversation entière, cela peut inclure les
            messages envoyés par la personne qui effectue le signalement ainsi que ceux
            des autres participants. Le contenu et les informations associées sont
            enregistrés avec le signalement afin de permettre son examen par la modération.
            Cette transmission intervient à la suite de l'action volontaire de l'utilisateur.
          </p>

          <p style={styles.text}>
            Le contenu transmis dans le cadre d'un signalement peut être examiné afin de
            déterminer s'il constitue une violation des présentes CGU ou de la réglementation
            applicable et afin de permettre à Propard de prendre les mesures appropriées.
          </p>

          <p style={styles.text}>
            Les informations relatives aux signalements peuvent être conservées pendant
            la durée nécessaire à leur traitement, à la gestion d'une contestation éventuelle,
            à la sécurité du service ou au respect d'une obligation légale.
          </p>
        </div>


        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Fichiers joints et stockage</h2>
          <p style={styles.text}>
            Propard permet l'envoi de fichiers dans les conversations privées et les groupes,
            sous réserve des limites techniques affichées par le service. Les fichiers sont
            chiffrés côté client par morceaux avant leur transfert. Le nom, le type et certaines
            métadonnées du fichier sont également chiffrés côté client. Les clés de fichier
            sont distribuées aux destinataires autorisés sous forme de paquets chiffrés.
          </p>
          <p style={styles.text}>
            Le serveur conserve des informations techniques nécessaires au transfert, au
            contrôle d'accès, à la vérification d'intégrité et à la suppression des fichiers.
            Les objets chiffrés sont stockés auprès de Filebase. Le chiffrement côté client
            ne dispense pas les utilisateurs de respecter les présentes CGU et la loi.
          </p>
          <p style={styles.text}>
            Pour prévenir les abus, Propard applique notamment une limite de 10 fichiers et
            2 Go sur une période glissante de 5 minutes pour les fichiers finalisés, ainsi
            qu'une limitation spécifique des envois volumineux. Ces limites peuvent évoluer
            pour des raisons de sécurité et de capacité.
          </p>
          <p style={styles.text}>
            L'utilisateur doit disposer des droits nécessaires sur les fichiers transmis.
            Il est interdit d'envoyer des fichiers malveillants, illicites, portant atteinte
            aux droits de tiers ou destinés à contourner les protections du service.
          </p>
        </div>
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>7. Appels audio et vidéo</h2>

          <p style={styles.text}>
            Propard permet aux utilisateurs d'effectuer ou de recevoir des appels
            audio et vidéo privés ainsi que des appels audio et vidéo de groupe,
            selon les fonctionnalités disponibles.
          </p>

          <p style={styles.text}>
            Ces fonctionnalités peuvent utiliser le microphone et, pour les appels
            vidéo, la caméra de l'appareil. L'utilisateur doit disposer des
            autorisations nécessaires sur son appareil et utiliser ces fonctionnalités
            conformément aux présentes CGU.
          </p>

          <p style={styles.text}>
            Les communications en temps réel reposent sur des technologies WebRTC.
            Selon les conditions réseau, certains flux peuvent utiliser des serveurs
            de relais techniques nécessaires à l'établissement ou au maintien de la
            communication.
          </p>

          <p style={styles.text}>
            Les utilisateurs doivent respecter les mêmes règles de comportement
            pendant les appels que dans les autres fonctionnalités de Propard.
            Il est notamment interdit d'utiliser les appels pour harceler, menacer,
            diffuser des contenus interdits ou porter atteinte aux droits ou à la
            sécurité d'autrui.
          </p>

          <p style={styles.text}>
            Propard ne garantit pas que tous les appels puissent être établis ou
            maintenus dans toutes les conditions techniques ou réseaux.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>8. Modération et sanctions</h2>

          <p style={styles.text}>
            Propard propose également des demandes d'assistance et de récupération de compte.
            Chaque demande dispose d'une référence publique et d'un lien d'accès individuel
            associé à un jeton secret. Ce lien doit rester confidentiel : toute personne qui
            le détient peut potentiellement accéder aux informations de la demande. Les demandes
            peuvent être consultées et traitées par les membres du personnel autorisés. Une
            demande de récupération ne garantit pas que le compte pourra être récupéré.
          </p>

          <p style={styles.text}>
            En cas de non-respect des présentes CGU, Propard peut prendre des mesures
            adaptées à la situation, notamment une restriction de fonctionnalités,
            une suspension temporaire ou un bannissement permanent du compte.
          </p>

          <p style={styles.text}>
            Un bannissement peut être assorti d'une durée déterminée ou être permanent.
            La durée d'une mesure est déterminée en fonction de la nature et de la
            gravité des faits, de leur répétition, du contexte et des impératifs
            de sécurité du service. Les durées disponibles techniquement peuvent
            évoluer et ne constituent pas une liste exhaustive dans les présentes CGU.
          </p>

          <p style={styles.text}>
            Lorsqu'un compte est banni, l'accès au service peut être bloqué et les
            sessions actives peuvent être invalidées. Un bannissement peut également
            entraîner la déconnexion des connexions en cours.
          </p>

          <p style={styles.text}>
            Une mesure de modération peut être prise notamment à la suite d'un
            signalement, lorsqu'une violation est constatée ou lorsqu'elle est
            nécessaire à la sécurité du service.
          </p>

          <p style={styles.text}>
            Pour prévenir le spam, les abus et les actions automatisées, Propard peut
            appliquer des limites temporaires à certaines actions, notamment les demandes
            d'amis, la gestion des groupes, les signalements et certaines opérations de
            compte. Lorsqu'une limite est atteinte, une vérification anti-robot (CAPTCHA)
            peut être demandée. Le contournement de ces protections ou leur utilisation
            abusive est interdit.
          </p>
          <p style={styles.text}>
            Afin de protéger les comptes et le service contre les accès frauduleux,
            les tentatives de compromission et les abus, Propard enregistre l'adresse
            IP utilisée lors de la création d'un compte et des connexions réussies.
            Ces informations sont associées à l'événement de sécurité correspondant,
            chiffrées avant leur stockage et conservées pendant 180 jours, sauf
            conservation distincte nécessaire à la gestion d'un incident ou d'un
            contentieux dans les limites prévues par la loi. Elles ne sont pas
            utilisées comme identifiant public du compte.
          </p>

        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>
            7. Contenus des utilisateurs et mesures
          </h2>

          <p style={styles.text}>
            Les contenus transmis ou publiés par les utilisateurs demeurent sous la
            responsabilité de leurs auteurs.
          </p>

          <p style={styles.text}>
            Propard peut prendre les mesures appropriées lorsqu'il a connaissance d'un
            contenu ou d'une utilisation contraire aux présentes CGU ou à la réglementation
            applicable, dans les limites de ses possibilités techniques et de ses obligations
            légales.
          </p>

          <p style={styles.text}>
            Lorsqu'un contenu est signalé, Propard peut examiner les informations transmises
            dans le cadre du signalement et prendre les mesures appropriées en fonction de
            la situation.
          </p>

          <p style={styles.text}>
            Lorsque la loi applicable l'exige, Propard peut être amené à répondre aux
            demandes des autorités compétentes et à coopérer avec celles-ci dans les
            conditions prévues par la loi.
          </p>

          <p style={styles.text}>
            Les éventuelles mesures prises à l'encontre d'un compte ou d'un contenu peuvent
            notamment comprendre la suppression d'un contenu lorsque cela est techniquement
            possible, la restriction de certaines fonctionnalités, la suspension ou la
            suppression du compte.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>9. Propriété intellectuelle</h2>

          <p style={styles.text}>
            Le nom "Propard", le logo et le code source de la plateforme sont la propriété
            de BananeVR, sous réserve des composants, bibliothèques et éléments tiers
            utilisés par le service.
          </p>

          <p style={styles.text}>
            Les contenus créés et transmis par les utilisateurs restent la propriété de
            leurs auteurs, sous réserve des droits éventuellement accordés à Propard pour
            assurer le fonctionnement technique du service.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>10. Disponibilité du service</h2>

          <p style={styles.text}>
            Propard est fourni sans garantie de disponibilité continue. Des interruptions
            peuvent survenir notamment pour des raisons de maintenance, de sécurité ou de
            contraintes techniques.
          </p>

          <p style={styles.text}>
            Dans les limites autorisées par la réglementation applicable, Propard ne saurait
            être tenu responsable des conséquences résultant d'une interruption ou d'une
            indisponibilité du service.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>11. Modification des CGU</h2>

          <p style={styles.text}>
            Propard se réserve le droit de modifier les présentes CGU afin notamment de
            tenir compte de l'évolution du service, de ses fonctionnalités ou de la
            réglementation applicable.
          </p>

          <p style={styles.text}>
            Les utilisateurs seront informés des modifications importantes dans des
            conditions appropriées. La poursuite de l'utilisation du service après
            l'entrée en vigueur des nouvelles conditions vaut acceptation de celles-ci,
            sous réserve des règles impératives applicables.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>12. Droit applicable</h2>

          <p style={styles.text}>
            Les présentes CGU sont soumises au droit français, sous réserve des dispositions
            impératives du droit applicable aux utilisateurs.
          </p>

          <p style={styles.text}>
            En cas de litige, les parties rechercheront en priorité une résolution amiable.
            Les règles de compétence juridictionnelle applicables déterminent la juridiction
            pouvant être saisie.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>13. Demandes d'assistance et de récupération de compte</h2>

          <p style={styles.text}>
            Propard propose un formulaire permettant d'envoyer une demande d'assistance
            ou de récupération de mot de passe sans adresse e-mail. La demande comprend
            le pseudo indiqué, le type de demande et le message transmis. Une référence
            publique et une clé d'accès secrète sont générées afin de permettre de
            consulter la conversation et les réponses du personnel sur une page dédiée.
          </p>

          <p style={styles.text}>
            La clé d'accès doit être conservée confidentiellement : toute personne qui
            dispose à la fois de la référence et de cette clé peut accéder aux informations
            de la demande. Le serveur ne conserve que le hachage de la clé d'accès. Le
            personnel habilité peut consulter et traiter la demande, répondre dans la
            conversation et, pour une demande de récupération, fournir un code temporaire
            lorsque cette fonction est utilisée. Une demande marquée comme résolue ne
            peut plus recevoir de nouveaux messages dans la même conversation.
          </p>

          <p style={styles.text}>
            N'inclus pas de mot de passe actuel, de clé privée E2EE ni d'autres secrets
            dans le message. Le formulaire ne garantit pas à lui seul que la personne
            demandant la récupération est titulaire du compte ; les demandes sont
            examinées par le personnel avant toute action.
          </p>
        </div>


        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>14. Utilisation de Propard AI</h2>

          <p style={styles.text}>
            Propard AI est une fonctionnalité facultative d'assistance. Les
            réponses sont générées automatiquement à partir des demandes et
            du contexte disponible ; elles peuvent être incomplètes ou inexactes
            et ne constituent pas une garantie ni un conseil professionnel.
            L'utilisateur doit vérifier les informations importantes avant
            de s'y fier.
          </p>

          <p style={styles.text}>
            À la demande de l'utilisateur, Propard AI peut consulter certaines
            informations de son propre profil, de sa liste d'amis ou des groupes
            auxquels il appartient. Il peut également préparer un brouillon de
            message privé ou de groupe. Un brouillon n'est pas envoyé
            automatiquement : l'utilisateur doit confirmer explicitement
            l'envoi dans l'interface.
          </p>

          <p style={styles.text}>
            Lorsqu'un utilisateur demande la lecture du dernier message d'une
            conversation privée ou d'un groupe, le navigateur effectue le
            déchiffrement localement sur son appareil. Le texte déchiffré n'est
            pas transmis au prestataire d'IA par ce mécanisme.
          </p>

          <p style={styles.text}>
            L'utilisation de Propard AI implique le traitement des demandes,
            de l'historique récent et de certaines informations contextuelles
            par le prestataire Groq, dans les conditions décrites dans la
            Politique de Confidentialité. N'y saisissez pas de mot de passe,
            de clé privée, de code de récupération ou d'autres secrets.
          </p>

          <p style={styles.text}>
            L'utilisateur reste responsable des instructions qu'il donne à
            Propard AI, des contenus qu'il choisit d'envoyer et de la vérification
            des réponses obtenues. L'utilisation de l'IA ne permet pas de
            contourner les règles de comportement et de sécurité des présentes CGU.
          </p>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>15. Contact</h2>

          <p style={styles.text}>
            Pour toute question relative aux présentes CGU :
            {' '}
            <a
              href="mailto:support@propard.site"
              style={styles.link}
            >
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