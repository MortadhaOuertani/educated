# Unitek face à Educated 7.0 — affichage des écrans et fonctionnalités manquantes

**Source :** parcours en lecture seule de `tekup.educated.tn` (Educated 7.0) le 22 novembre 2026, avec un compte de
l'administration qui voit les modules Scolarité, Pédagogie, Emplois du temps, Stages et Communication (Vie de
l'établissement apparaît seulement sur le tableau de bord). Rien n'a été créé, modifié ni envoyé.
**Règle :** Unitek garde ses propres couleurs et son design. On reprend d'Educated la façon d'organiser les écrans et
les fonctionnalités, pas son apparence.

---

## 1. Comment Educated affiche ses écrans

| Élément | Ce qu'on observe | Dans Unitek |
|---|---|---|
| **Tableau de bord d'accueil** | « Bonjour …, 12 points à traiter. Dont 2 critiques — commencez par … ». Des pastilles *à traiter / critiques / à surveiller / infos* filtrent la liste. Une carte par module avec son état (« 1 critique · 3 à surveiller », « ✓ À jour »). Des indicateurs (apprenants actifs, enseignants actifs, taux d'absence avec le seuil, appels faits) avec un petit histogramme et la tendance. Une section « Aujourd'hui » (épreuves, soutenances, séances sans enseignant). Une liste « À traiter » : chaque point a son module, sa phrase et son nombre, et ouvre l'écran qui le règle. | Tableau de bord avec raccourcis et demandes en attente, **sans points à traiter ni indicateurs** → à faire (§3, lot 1) |
| **Tableau de bord par module** | Chaque module a son propre tableau de bord (premier élément de son menu). | À faire avec les points à traiter (lot 1) |
| **Menu** | Rail des modules (avec pastilles d'alerte), puis le menu du module : groupes repliables (Apprenants, Inscriptions, Assiduité et discipline…), favoris épinglés, recherche dans le menu, bouton « + Nouveau » du module. | Menu par module repliable, recherche Ctrl K ✅. Pas de favoris ni de « + Nouveau » global. |
| **Écran de liste** | Barre d'outils (Nouveau, Supprimer, Exporter vers…, Process), compteur, recherche dans la liste, filtres, choix des colonnes, vues enregistrées. | Barre de filtres, compteur, popups, icônes ✅. Pas d'export ni de choix des colonnes. |
| **Écrans de contrôle** | « Contrôle des créneaux » : un total à corriger, des tuiles (conflits de salle, sans enseignant, sans salle, hors contrôle), les conflits regroupés par classe / enseignant / salle, « Où ça coince », répartition par jour, et un encadré « Comment corriger ». | À faire (lot 1) |
| **Pilotage** | « Pilotage des absences » : période (semaine, mois, semestre, année, dates), filtres niveau / classe / matière, seuil 25 %, appels confirmés seulement. | Statistiques par apprenant seulement → à faire (lot 1) |
| **Onglets d'écrans ouverts** | Les écrans s'ouvrent dans des onglets en haut de page. | Écarté à votre demande |

## 2. Fonctionnalités : ce qu'Unitek a déjà et ce qui manque

✅ présent · 🟡 en partie · ❌ manquant

### Scolarité
| Écran Educated | Unitek |
|---|---|
| Apprenants (actifs, liste détaillée, tous) | ✅ Apprenants, fiche apprenant |
| Responsables | 🟡 par apprenant seulement, pas de liste globale |
| Fratries | ❌ |
| Liens de parenté (référentiel) | 🟡 liste en lecture, pas d'écran de gestion |
| Demandes de préinscription (candidature, bac, moyennes, établissement d'origine, « Valider préinscription ») | ❌ |
| Historique d'affectation | 🟡 par apprenant seulement |
| Pilotage des absences | ✅ |
| Absences (toutes les absences) | 🟡 par apprenant seulement |
| Demandes d'absence apprenants | ✅ |
| Sanctions (liste globale) | 🟡 par apprenant seulement |
| Demandes de documents | ✅ |
| Éditions : registres des fiches de présence et d'inscription imprimées | ❌ |

### Pédagogie
| Écran Educated | Unitek |
|---|---|
| Plans d'étude, Matières | ✅ |
| Enseignants | ✅ |
| Fiches de charge, Répartition des matières | 🟡 affectations et charge annuelle |
| Vœux matières, Vœux emploi du temps (souhaits des enseignants) | ❌ |
| Spécialités des enseignants | ❌ |
| Présence des enseignants | 🟡 heures des enseignants (validation) |
| États d'avancement, Programmes d'enseignement | ❌ |
| Cahier de texte, Devoirs, Supports de cours | 🟡 côté enseignant ; pas de liste de contrôle au back-office |
| Charge par matière | ✅ volume horaire prévu / planifié / réalisé par matière |
| Séances de rattrapage | ✅ |
| Rendez-vous enseignants et leurs créneaux | ❌ |
| Observations (journal d'observations) | ❌ |
| Formation continue | ❌ |

### Emplois du temps
| Écran Educated | Unitek |
|---|---|
| Emplois du temps, Programmes des séances | ✅ (calendrier, versions, publication) |
| Contrôle des créneaux (conflits de salle, d'enseignant, de classe, séances sans enseignant ou sans salle) | ✅ |
| Règles pédagogiques (description, s'applique à, début, fin, dépendance des salles) | ❌ |
| Calendrier universitaire (jours fériés, vacances : pas de séance ces jours-là) | ✅ |

### Stages
| Écran Educated | Unitek |
|---|---|
| Demandes de stage, Soutenances, Jurys, Sessions, Entreprises | ✅ |
| Encadrants professionnels | ❌ |
| Rapports de stage déposés / non déposés | ❌ |

### Communication
| Écran Educated | Unitek |
|---|---|
| Messages reçus, envoyés, nouveau message, discussions, notifications, actualités | ✅ |
| Chat enseignants – apprenants (supervision) | 🟡 discussions entre personnes, sans écran de supervision |
| Notifications envoyées (envoi manuel de notifications) | ❌ |
| Demandes des responsables (parents) | ❌ (pas de portail parents) |

## 3. Ordre de développement proposé

**Lot 1 — piloter au quotidien** ✅ fait (23 novembre 2026)
1. Tableau de bord « À traiter » : points critiques / à surveiller / infos calculés à partir des données (appels non
   faits, conflits de salle, séances sans enseignant, rattrapages manquants, heures à valider, demandes en attente,
   échéances en retard), indicateurs et « Aujourd'hui ».
2. Contrôle des créneaux : conflits de salle, d'enseignant et de classe, séances sans enseignant ou sans salle, regroupés
   et expliqués.
3. Calendrier universitaire : jours fériés et vacances, que la publication d'un emploi du temps saute.
4. Pilotage des absences : taux par classe et par matière sur une période, avec le seuil.

S'y ajoute le **volume horaire par matière** : heures de cours, TD, TP et projet dans le plan d'étude (modifiables
matière par matière), et pour chaque matière d'une classe les heures prévues, planifiées, réalisées, annulées et
restantes (écran Plans d'étude et affectations, et `GET /api/emploidutemps/hour-volumes`).

**Lot 2 — scolarité** : demandes de préinscription (et leur validation en apprenant), listes globales des absences,
sanctions et responsables, fratries.

**Lot 3 — pédagogie** : vœux des enseignants, spécialités, programmes et états d'avancement, contrôle du cahier de
texte, rendez-vous, observations, formation continue.

**Lot 4 — stages et communication** : encadrants professionnels, rapports de stage, envoi manuel de notifications,
exports des listes.
