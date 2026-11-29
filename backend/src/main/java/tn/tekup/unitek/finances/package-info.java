/** Finances: Fees, payments, reminders and teacher pay. */
@ApplicationModule(displayName = "Finances", allowedDependencies = {"shared", "parametrage::api", "assiduite::api", "pedagogie::api", "scolarite::api", "emploidutemps::api", "examens::api", "stages::api"})
package tn.tekup.unitek.finances;

import org.springframework.modulith.ApplicationModule;
