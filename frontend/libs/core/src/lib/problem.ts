import { HttpErrorResponse } from '@angular/common/http';

/** A readable message for an API error (the backend answers with RFC 9457 problem details). */
/** French text for the backend's generic error codes (its own detail is in English). */
const GENERIC: Record<string, string> = {
  duplicateOrInvalidReference: 'Cet enregistrement existe déjà, ou il fait référence à un élément qui n’existe plus.',
  concurrentChange: 'Quelqu’un d’autre a modifié cet élément entre-temps. Rechargez la page puis recommencez.',
  validation: 'Certains champs sont invalides.',
  invalidBody: 'La demande envoyée n’est pas valide.',
  'slot.published': 'Cette séance est déjà publiée : annulez ses dates dans le calendrier plutôt que de la retirer.',
  'slot.nothingToPublish': 'Rien à publier : ses dates sont déjà publiées, passées ou sur des jours off.',
  'slot.weeks': 'Les numéros de semaine doivent faire partie du semestre.',
  'timetable.datesOutsidePeriod': 'Les dates du calendrier doivent rester dans la période d’étude.',
  'archive.notAllowed': 'Cet élément ne peut pas être supprimé ici.',
  'teacherGrade.used': 'Des enseignants ont encore ce grade : changez d’abord leur grade.',
  'teacherGrade.code': 'Un grade porte déjà ce code.',
  'assignment.level': "Cette matière n'est pas dans un plan d'étude du niveau de la classe.",
  'assignment.duplicate': 'Cette matière est déjà affectée à la classe pour ce type de séance.',
  'academicYear.current': 'L’année en cours ne peut être ni supprimée ni clôturée : ouvrez-en une autre d’abord.',
  'academicYear.closed': 'Rouvrez cette année avant d’en faire l’année en cours.',
  'academicYear.notClosed': 'Cette année n’est pas clôturée.',
  'academicYear.dates': 'Le début de l’année doit être avant sa fin.',
  'academicYear.duplicate': 'Une année porte déjà ce code.',
  'academicPeriod.dates': 'Chaque semestre doit rester dans les dates de l’année.',
  'room.duplicate': 'Une salle porte déjà ce code.',
  'state.notAllowed': 'Cette action n’existe pas pour cet élément.',
  'student.emailUsed': 'Cette adresse email est déjà utilisée par un autre étudiant.',
  'student.nameRequired': 'Le nom et le prénom sont obligatoires.',
  'student.emailInvalid': 'L’adresse email n’est pas valide (exemple : nom@domaine.tn).',
  'student.used': 'Cet étudiant a des inscriptions, des demandes ou des sanctions : changez plutôt son statut.',
  'documentType.used': 'Des demandes utilisent ce document : désactivez-le plutôt.',
  'internshipNature.used': 'Des stages de cette nature existent : elle ne peut pas être supprimée.',
  'internshipNature.code': 'Une nature de stage porte déjà ce code.',
  'timetable.notPublished': 'Cet emploi du temps n’est pas publié.',
  'internship.defense': 'Ce stage a une soutenance : supprimez-la d’abord.',
  'internship.noCampaign': 'Aucune session de demande n’est ouverte pour ce stage et votre niveau.',
  'internship.duration': 'Ce stage est trop court pour sa durée minimale.',
  'internship.dates': 'Le stage doit se terminer après son début.',
  'internship.duplicate': 'Vous avez déjà déclaré ce stage cette année.',
  'internship.supervisorRequired': 'Choisissez l’encadrant académique.',
  'internship.locked': 'Ce stage a déjà été traité : il ne peut plus être modifié.',
  'internship.title': 'Indiquez le sujet du stage.',
  'internship.campaignOpen': 'Attendez la fin de la session de demande avant d’affecter ses demandes.',
  'internship.notPermanent': 'Les demandes s’affectent aux enseignants permanents uniquement.',
  'internship.assignStatus': 'Seules les demandes en attente de validation s’affectent à un enseignant.',
  'internship.assignEmpty': 'Choisissez les demandes et les enseignants.',
  'internship.reason': 'Indiquez le motif du refus.',
  'internship.transition': 'Cette étape n’est pas encore possible pour ce stage.',
  'internship.reportMissing': 'Déposez votre rapport avant de demander la soutenance.',
  'internship.certificateMissing': 'Validation impossible : l’attestation de stage n’est pas encore déposée.',
  'internship.validationReportMissing': 'Validation impossible : le rapport de stage n’est pas encore déposé.',
  'internship.closed': 'Ce stage est terminé : ses documents ne peuvent plus être changés.',
  'internship.requestsClosed': 'Les demandes de soutenance sont fermées pour cette session.',
  'internship.noDefense': 'Ce type de stage n’a pas de soutenance.',
  'internshipCampaign.used': 'Des étudiants ont déjà déposé une demande dans cette session : elle ne peut pas être supprimée.',
  'internshipCampaign.dates': 'La session doit se fermer après son ouverture.',
  'internshipCampaign.year': 'Le niveau est une année de 1 à 5.',
  'internshipCampaign.name': 'Donnez un nom à la session.',
  'jury.president': 'Un jury a exactement un président.',
  'jury.size': 'Un jury a au moins deux membres.',
  'jury.twice': 'Un enseignant ne siège qu’une fois dans un jury.',
  'jury.date': 'La date du jury doit être dans la session de soutenance.',
  'jury.member': 'Chaque membre est un enseignant ou un membre externe nommé.',
  'company.name': 'Choisissez l’entreprise ou indiquez son nom.',
  'teacherPayment.notCancelled': 'Annulez ce paiement avant de le supprimer.',
  'enrollment.cancelled': 'Cette inscription est déjà annulée.',
  'enrollment.notCancelled': 'Cette inscription n’est pas annulée.',
  'enrollment.duplicate': 'L’étudiant est déjà inscrit pour cette année.',
  'enrollment.sameClass': 'L’étudiant est déjà dans cette classe.',
  'grades.locked': 'Ces notes sont confirmées : rouvrez la saisie pour les changer.',
  'grades.notConfirmed': 'Confirmez d’abord les notes.',
  'grades.notPublished': 'Ces notes ne sont pas publiées.',
  'grades.incomplete': 'Chaque étudiant doit avoir une note ou un motif.',
  'grades.assessmentType': 'Cette matière n’a pas ce type d’évaluation dans son plan d’étude.',
  'examSession.published': 'Ce calendrier est publié : dépubliez-le pour le changer.',
  'examSession.empty': 'Ajoutez des examens avant de publier le calendrier.',
  'reportCards.noGrades': 'Aucune note de cette classe n’est encore publiée.',
  'user.protected': 'Seul un Super Admin peut modifier ce compte.',
  'user.selfChange': 'Vous ne pouvez pas modifier vos propres accès.',
  'user.exists': 'Cet identifiant ou cet e-mail est déjà utilisé.',
  'timetable.notDeletable': 'Seul un brouillon dont aucune séance n’a encore eu lieu peut être supprimé.',
  'diploma.codeTaken': 'Un diplôme porte déjà ce code.',
  'timetable.dates': 'La fin du calendrier doit être après son début.',
  'statement.teacherFirst': 'Attendez que l’enseignant valide son mois avant de l’approuver.',
  'statement.claimed': 'L’enseignant a signalé des erreurs : corrigez-les et renvoyez-lui le mois d’abord.',
  'statement.approved': 'Ce mois est approuvé : désapprouvez-le d’abord.',
  'statement.notApproved': 'Ce mois n’est pas approuvé.',
  'statement.inSheet': 'Ce mois est dans une fiche de paiement du semestre : annulez-la d’abord.',
  'statement.notOpen': 'Ce mois n’attend pas votre réponse.',
  'statement.claimComment': 'Dites ce qui ne va pas sur chaque ligne signalée.',
  'statement.claimEmpty': 'Signalez une ligne ou décrivez le problème sur le mois.',
  'statement.minutes': 'La durée doit être entre 0 et 1440 minutes.',
  'statement.notTeacherApproved': 'Ce mois n’est pas approuvé par l’enseignant.',
  'statement.reminderPending': 'L’enseignant n’a pas encore lu la dernière notification.',
  'preRegistration.consent': 'Cochez la case du règlement intérieur pour envoyer votre préinscription.',
  'preRegistration.closed': 'Les préinscriptions sont fermées pour le moment.',
  'preRegistration.duplicateEmail': 'Une préinscription existe déjà avec cet email pour cette année.',
  'preRegistration.duplicateId': 'Une préinscription existe déjà avec cette pièce d’identité pour cette année.',
  'preRegistration.level': 'Choisissez un niveau proposé dans la liste.',
  'preRegistration.decided': 'Cette préinscription est acceptée : modifiez plutôt le dossier de l’étudiant.',
  'preRegistration.transition': 'Ce changement de statut n’est pas possible pour cette préinscription.',
  'preRegistration.reason': 'Indiquez le motif du refus.',
  'preRegistration.paymentMode': 'Choisissez le mode de paiement.',
  'preRegistration.studentExists': 'Un étudiant avec cette pièce d’identité existe déjà.',
  'paymentMode.invalid': 'Choisissez un mode de paiement actif.',
  'paymentMode.code': 'Indiquez un code (20 caractères au plus).',
  'paymentMode.duplicate': 'Un mode de paiement porte déjà ce code.',
  'paymentMode.label': 'Indiquez un libellé.',
  'paymentMode.steps': 'Ajoutez au moins une tranche.',
  'paymentMode.percent': 'Chaque tranche est comprise entre 0 et 100 %.',
  'paymentMode.afterGraduation': 'Indiquez le nombre de mois après le diplôme (0 à 120).',
  'paymentMode.dueDate': 'Indiquez le jour et le mois de chaque tranche.',
  'paymentMode.total': 'Le total des tranches doit faire 100 %.',
  'paymentMode.paidAlready': 'Des paiements sont déjà enregistrés : seul le Super Admin peut changer le mode.',
  'feePlan.notActive': 'Ce plan de frais est soldé ou annulé.',
  'reminder.deferred': 'Cette tranche est due après le diplôme : pas de relance.',
  'enrollment.notPending': 'Cette inscription n’attend pas de validation.',
  'enrollment.otherLevel': 'La classe n’est pas du niveau de l’inscription.',
  'enrollment.otherYear': 'La classe est d’une autre année universitaire.',
  'enrollment.active': 'Une inscription validée ne peut pas être supprimée : annulez-la.',
  'enrollment.paid': 'Des paiements sont enregistrés pour cette inscription : annulez-la plutôt.',
  'access.reason': 'Indiquez le motif du blocage.',
  'statement.superAdminOnly': 'Seul le Super Admin peut valider un mois à la place de l’enseignant.',
};

/** The French text of a backend error code, or the backend's own text. */
export function messageOfCode(code: string, detail: string): string {
  return GENERIC[code] ?? (code.startsWith('preRegistration.field.') ? 'Un champ est manquant ou invalide.' : detail);
}

export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Le serveur est injoignable. Vérifiez que le backend est démarré.';
    }
    if (error.status === 403) {
      return "Vous n'avez pas la permission pour cette action.";
    }
    const code: string | undefined = error.error?.code;
    if (code?.startsWith('preRegistration.field.')) {
      return 'Un champ du formulaire est manquant ou invalide.';
    }
    if (error.status === 429) {
      return 'Trop de demandes depuis cette connexion : réessayez dans une heure.';
    }
    const generic = GENERIC[error.error?.code];
    if (generic) {
      return generic;
    }
    const detail = error.error?.detail;
    if (typeof detail === 'string' && detail.length > 0) {
      return detail;
    }
    return `Erreur ${error.status}.`;
  }
  return 'Une erreur inattendue est survenue.';
}
