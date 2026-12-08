package tn.tekup.unitek.communication.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.administration.api.AccountDirectory;
import tn.tekup.unitek.administration.api.AccountDirectory.AccountInfo;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;
import tn.tekup.unitek.pedagogie.api.TeacherInfo;
import tn.tekup.unitek.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.unitek.pedagogie.api.TeachingDirectory;
import tn.tekup.unitek.scolarite.api.StudentDirectory;
import tn.tekup.unitek.shared.domain.PersonType;
import tn.tekup.unitek.shared.security.CurrentUser;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/**
 * Who can receive a message or an actualité, and from whom. A target is a group or a person of the current year:
 * "staff:all", "staff:{userId}", "ens:all", "ens:yr:{year}", "ens:lvl:{levelId}", "ens:cls:{classId}",
 * "ens:mine" (a student's teachers), "ens:{teacherId}", "etu:all", "etu:yr:{year}", "etu:lvl:{levelId}",
 * "etu:cls:{classId}", "etu:{studentId}".
 * <p>
 * A study level is one specialty of one year (ING-5-S-GLSI): it is the "spécialité". The "niveau" is the year
 * across specialties (ING-5), read from the start of the level codes.
 * <ul>
 * <li>The administration writes to the staff (all, one), the teachers (all, by niveau, spécialité or class, one)
 * and the students (all, by niveau, spécialité or class, one); its actualités go to the same groups.</li>
 * <li>A teacher writes to the administration, the other teachers and the students of their own classes; their
 * actualités only go to their classes or students of them.</li>
 * <li>A student writes to the administration and their own teachers, never to other students, and publishes no
 * actualité.</li>
 * </ul>
 * Parents are not part of the messagerie.
 */
@Service
@Transactional(readOnly = true)
public class RecipientDirectory {

    /** MEETING: the participants of a meeting (réunions), also by fonction (staff roles) and by department. */
    public enum Mode {
        MESSAGE, NEWS, MEETING
    }

    /** A person who can be chosen: key, name, what they do ("Bases de données", "2A-INFO-1") and kind. */
    public record Person(String key, String name, String detail, String role, UUID userId) {
    }

    /** One choice of the picker: a group (count = its people) or a person (count 1). */
    public record Option(String key, String label, String detail, String role, int count, boolean person) {
    }

    /** "chips" for groups, "search" for a searchable list of people. */
    public record Section(String title, String kind, String placeholder, List<Option> items) {
    }

    public record Tab(String id, String label, List<Section> sections) {
    }

    public record Picker(String helper, List<Tab> tabs) {
    }

    private final AccountDirectory accounts;
    private final StudentDirectory students;
    private final TeachingDirectory teaching;
    private final ParametrageDirectory parametrage;
    private final ContactService contacts;

    public RecipientDirectory(AccountDirectory accounts, StudentDirectory students, TeachingDirectory teaching,
            ParametrageDirectory parametrage, ContactService contacts) {
        this.accounts = accounts;
        this.students = students;
        this.teaching = teaching;
        this.parametrage = parametrage;
        this.contacts = contacts;
    }

    /** The people and groups of the current year, as seen by this user. Build it once per request. */
    public Catalogue catalogue(CurrentUser me) {
        return new Catalogue(me);
    }

    /**
     * The targets that reach this student, without building the whole catalogue: everyone, their class, its
     * spécialité and niveau, and themselves. Like the catalogue, a student in no class of the current year has none.
     */
    public Set<String> targetsReachingStudent(UUID studentId) {
        var year = parametrage.currentAcademicYear().orElse(null);
        UUID classId = students.currentClassId(studentId).orElse(null);
        if (year == null || classId == null) {
            return Set.of();
        }
        Set<String> keys = new LinkedHashSet<>(List.of("etu:all", "etu:" + studentId, "etu:cls:" + classId));
        parametrage.schoolClassesOf(year.id()).stream().filter(c -> c.id().equals(classId)).findFirst()
                .map(SchoolClassInfo::studyLevelId).ifPresent(levelId -> {
                    keys.add("etu:lvl:" + levelId);
                    parametrage.studyLevelCode(levelId).ifPresent(code -> keys.add("etu:yr:" + yearOf(code)));
                });
        return keys;
    }

    /** "adm", "ens" or "etu": the kind of person behind an account. */
    public String roleOf(UUID userId) {
        return accounts.findAccount(userId).map(a -> roleOf(a.personType())).orElse("adm");
    }

    /** The niveau of a study level code: "ING-5-S-GLSI" gives "ING-5" (the code itself when it has no year). */
    static String yearOf(String levelCode) {
        String[] parts = levelCode.split("-");
        return parts.length >= 2 ? parts[0] + "-" + parts[1] : levelCode;
    }

    public static String roleOf(PersonType type) {
        if (type == PersonType.STUDENT) {
            return "etu";
        }
        return type == PersonType.TEACHER ? "ens" : "adm";
    }

    public final class Catalogue {

        private final CurrentUser me;
        private final Map<String, Person> people = new LinkedHashMap<>();
        private final Map<String, String> labels = new LinkedHashMap<>();
        private final Map<String, Set<String>> groups = new LinkedHashMap<>();
        private final List<String> staffKeys = new ArrayList<>();
        private final List<String> teacherKeys = new ArrayList<>();
        private final List<String> studentKeys = new ArrayList<>();
        private final List<SchoolClassInfo> classes = new ArrayList<>();
        private final Map<UUID, String> levels = new LinkedHashMap<>();
        private final Map<String, Set<UUID>> years = new LinkedHashMap<>();
        private final Set<UUID> myClassIds = new LinkedHashSet<>();
        private final Set<String> myTeacherKeys = new LinkedHashSet<>();
        private final List<String> roleKeys = new ArrayList<>();
        private final List<String> departmentKeys = new ArrayList<>();

        private Catalogue(CurrentUser me) {
            this.me = me;
            for (UUID userId : accounts.usersOfEstablishment(PersonType.STAFF)) {
                String key = "staff:" + userId;
                people.put(key, new Person(key, contacts.nameOf(userId), "Administration", "adm", userId));
                staffKeys.add(key);
            }
            group("staff:all", "Tout le personnel", staffKeys);
            accounts.staffByRole().forEach((role, userIds) -> {
                String key = "staff:fn:" + role;
                group(key, role, userIds.stream().map(id -> "staff:" + id).filter(people::containsKey).toList());
                roleKeys.add(key);
            });

            Map<UUID, Set<UUID>> classesOfTeacher = new LinkedHashMap<>();
            Map<UUID, String> subjectOfTeacher = new LinkedHashMap<>();
            Map<UUID, Set<String>> studentsOfLevel = new LinkedHashMap<>();
            var year = parametrage.currentAcademicYear().orElse(null);
            if (year != null) {
                classes.addAll(parametrage.schoolClassesOf(year.id()));
            }
            Map<UUID, UUID> userOfStudent = new LinkedHashMap<>();
            Map<UUID, List<UUID>> studentsOfClass = new LinkedHashMap<>();
            Set<UUID> allStudentIds = new LinkedHashSet<>();
            for (SchoolClassInfo c : classes) {
                List<UUID> ids = students.studentIdsInClass(c.id());
                studentsOfClass.put(c.id(), ids);
                allStudentIds.addAll(ids);
                if (c.studyLevelId() != null) {
                    levels.computeIfAbsent(c.studyLevelId(),
                            id -> parametrage.studyLevelCode(id).orElse("Niveau"));
                }
                for (TeachingAssignmentInfo a : teaching.assignmentsOfClass(c.id())) {
                    if (a.teacherId() != null) {
                        classesOfTeacher.computeIfAbsent(a.teacherId(), k -> new LinkedHashSet<>()).add(c.id());
                        subjectOfTeacher.putIfAbsent(a.teacherId(), a.subjectName());
                    }
                }
            }
            for (AccountInfo a : accounts.accountsOf(PersonType.STUDENT, allStudentIds)) {
                userOfStudent.put(a.personId(), a.userId());
            }
            Map<UUID, UUID> userOfTeacher = new LinkedHashMap<>();
            List<TeacherInfo> teachers = teaching.activeTeachers();
            for (AccountInfo a : accounts.accountsOf(PersonType.TEACHER,
                    teachers.stream().map(TeacherInfo::id).toList())) {
                userOfTeacher.put(a.personId(), a.userId());
            }

            Map<UUID, String> classCode = new LinkedHashMap<>();
            classes.forEach(c -> classCode.put(c.id(), c.code()));
            for (SchoolClassInfo c : classes) {
                List<String> keys = new ArrayList<>();
                for (UUID studentId : studentsOfClass.get(c.id())) {
                    String key = "etu:" + studentId;
                    if (!people.containsKey(key)) {
                        String name = students.findStudent(studentId).map(s -> s.fullName()).orElse("Étudiant");
                        people.put(key, new Person(key, name, c.code(), "etu", userOfStudent.get(studentId)));
                        studentKeys.add(key);
                    }
                    keys.add(key);
                }
                group("etu:cls:" + c.id(), c.code(), keys);
                if (c.studyLevelId() != null) {
                    studentsOfLevel.computeIfAbsent(c.studyLevelId(), k -> new LinkedHashSet<>()).addAll(keys);
                }
            }
            group("etu:all", "Tous les étudiants", studentKeys);
            levels.forEach((id, code) -> years.computeIfAbsent(yearOf(code), k -> new LinkedHashSet<>()).add(id));
            years.forEach((niveau, levelIds) -> {
                Set<String> keys = new LinkedHashSet<>();
                levelIds.forEach(id -> keys.addAll(studentsOfLevel.getOrDefault(id, Set.of())));
                group("etu:yr:" + niveau, "Étudiants · " + niveau, keys);
            });
            levels.forEach((id, code) -> group("etu:lvl:" + id, "Étudiants · " + code,
                    studentsOfLevel.getOrDefault(id, Set.of())));

            for (TeacherInfo t : teachers) {
                String key = "ens:" + t.id();
                String subject = subjectOfTeacher.get(t.id());
                people.put(key, new Person(key, t.fullName(), subject == null ? "Enseignant" : subject, "ens",
                        userOfTeacher.get(t.id())));
                teacherKeys.add(key);
            }
            group("ens:all", "Tous les enseignants", teacherKeys);
            Map<UUID, UUID> departmentOfTeacher = teaching.departmentsOfTeachers();
            parametrage.departments().forEach(d -> {
                String key = "ens:dep:" + d.id();
                List<String> members = new ArrayList<>();
                departmentOfTeacher.forEach((teacherId, departmentId) -> {
                    if (departmentId.equals(d.id()) && people.containsKey("ens:" + teacherId)) {
                        members.add("ens:" + teacherId);
                    }
                });
                group(key, "Département " + d.name(), members);
                departmentKeys.add(key);
            });
            years.forEach((niveau, levelIds) -> group("ens:yr:" + niveau, "Enseignants · " + niveau,
                    teachersOf(classesOfTeacher, c -> levelIds.contains(c.studyLevelId()))));
            levels.forEach((levelId, code) -> group("ens:lvl:" + levelId, "Enseignants · " + code,
                    teachersOf(classesOfTeacher, c -> levelId.equals(c.studyLevelId()))));
            classes.forEach(c -> group("ens:cls:" + c.id(), "Enseignants · " + c.code(),
                    teachersOf(classesOfTeacher, other -> other.id().equals(c.id()))));

            if (me.is(PersonType.TEACHER)) {
                myClassIds.addAll(classesOfTeacher.getOrDefault(me.personId(), Set.of()));
            }
            if (me.is(PersonType.STUDENT)) {
                students.currentClassId(me.personId()).ifPresent(classId -> {
                    myClassIds.add(classId);
                    classesOfTeacher.forEach((teacherId, classIds) -> {
                        if (classIds.contains(classId) && people.containsKey("ens:" + teacherId)) {
                            myTeacherKeys.add("ens:" + teacherId);
                        }
                    });
                });
                group("ens:mine", "Tous mes enseignants", myTeacherKeys);
            }
        }

        /** The teachers (with a person in the catalogue) of at least one class that matches. */
        private List<String> teachersOf(Map<UUID, Set<UUID>> classesOfTeacher,
                java.util.function.Predicate<SchoolClassInfo> matches) {
            List<String> keys = new ArrayList<>();
            classesOfTeacher.forEach((teacherId, classIds) -> {
                boolean teaches = classes.stream().anyMatch(c -> classIds.contains(c.id()) && matches.test(c));
                if (teaches && people.containsKey("ens:" + teacherId)) {
                    keys.add("ens:" + teacherId);
                }
            });
            return keys;
        }

        private void group(String key, String label, Collection<String> members) {
            labels.put(key, label);
            groups.put(key, new LinkedHashSet<>(members));
        }

        /** The key of the signed-in person. */
        public String myKey() {
            if (me.is(PersonType.STUDENT)) {
                return "etu:" + me.personId();
            }
            if (me.is(PersonType.TEACHER)) {
                return "ens:" + me.personId();
            }
            return "staff:" + me.userId();
        }

        /** The key of the person behind an account (a staff key when the account is not a student or teacher). */
        public String keyOf(UUID userId) {
            return people.values().stream().filter(p -> userId.equals(p.userId())).map(Person::key).findFirst()
                    .orElse("staff:" + userId);
        }

        /** The people a target stands for. */
        public Set<String> members(String key) {
            if (groups.containsKey(key)) {
                return groups.get(key);
            }
            return people.containsKey(key) ? Set.of(key) : Set.of();
        }

        public Set<String> members(Collection<String> keys) {
            Set<String> all = new LinkedHashSet<>();
            keys.forEach(k -> all.addAll(members(k)));
            return all;
        }

        /** The accounts reached by these targets, without the signed-in user (who is sending). */
        public Set<UUID> userIds(Collection<String> keys) {
            return userIds(keys, false);
        }

        /**
         * The accounts reached by these targets; with includeMe, the signed-in user too when they are among them (a
         * programmée actualité notified while someone else, maybe one of its recipients, reads the actualités).
         */
        public Set<UUID> userIds(Collection<String> keys, boolean includeMe) {
            Set<UUID> ids = new LinkedHashSet<>();
            for (String key : members(keys)) {
                UUID userId = people.get(key).userId();
                if (userId != null && (includeMe || !userId.equals(me.userId()))) {
                    ids.add(userId);
                }
            }
            return ids;
        }

        public boolean reaches(Collection<String> keys, String personKey) {
            return members(keys).contains(personKey);
        }

        /** How a target reads: "2A-INFO-1", "Tous les enseignants", "Karim TRABELSI". */
        public String label(String key) {
            if (labels.containsKey(key)) {
                return labels.get(key);
            }
            if ("ens:mine".equals(key)) {
                return "Ses enseignants";
            }
            Person p = people.get(key);
            return p == null ? "Destinataire retiré" : p.name();
        }

        public Person person(String key) {
            return people.get(key);
        }

        public String role(String key) {
            if (key.startsWith("staff:")) {
                return "adm";
            }
            return key.startsWith("ens:") ? "ens" : "etu";
        }

        /** What this user may choose from, for a message or an actualité. */
        public Picker picker(Mode mode) {
            if (mode == Mode.MEETING) {
                return meetingPicker();
            }
            boolean news = mode == Mode.NEWS;
            List<Tab> tabs = new ArrayList<>();
            List<String> levelIds = levels.keySet().stream().map(UUID::toString).toList();
            if (me.is(PersonType.STUDENT)) {
                if (news) {
                    return new Picker("", List.of());
                }
                tabs.add(new Tab("staff", "Administration", List.of(chips("Groupe", List.of("staff:all")),
                        search("Un membre du personnel", "Nom ou service", without(staffKeys)))));
                tabs.add(new Tab("ens", "Mes enseignants", List.of(chips("Groupe", List.of("ens:mine")),
                        search("Un de mes enseignants", "Nom ou matière", List.copyOf(myTeacherKeys)))));
                return new Picker("Administration et vos enseignants", tabs);
            }
            List<String> myClasses = classes.stream().filter(c -> myClassIds.contains(c.id()))
                    .map(c -> "etu:cls:" + c.id()).toList();
            List<String> myStudents = List.copyOf(members(myClasses));
            if (me.is(PersonType.TEACHER)) {
                if (!news) {
                    tabs.add(new Tab("staff", "Administration", List.of(chips("Groupe", List.of("staff:all")),
                            search("Un membre du personnel", "Nom ou service", without(staffKeys)))));
                    tabs.add(new Tab("ens", "Enseignants", List.of(chips("Groupe", List.of("ens:all")),
                            search("Un enseignant", "Nom ou matière", without(teacherKeys)))));
                }
                tabs.add(new Tab("cls", "Mes classes", List.of(chips("Une classe entière", myClasses),
                        search(news ? "Des étudiants de mes classes" : "Un étudiant de mes classes", "Nom ou classe",
                                myStudents))));
                return new Picker(news ? "Uniquement vos classes et leurs étudiants"
                        : "Administration, enseignants et étudiants de vos classes", tabs);
            }
            List<String> classIds = classes.stream().map(c -> c.id().toString()).toList();
            List<String> yearCodes = List.copyOf(years.keySet());
            List<Section> staff = new ArrayList<>(List.of(chips("Groupe", List.of("staff:all"))));
            List<Section> ens = new ArrayList<>(List.of(chips("Groupe", List.of("ens:all")),
                    chips("Par niveau", prefixed("ens:yr:", yearCodes)),
                    chips("Par spécialité", prefixed("ens:lvl:", levelIds)),
                    chips("Par classe", prefixed("ens:cls:", classIds))));
            List<Section> etu = new ArrayList<>(List.of(chips("Groupe", List.of("etu:all")),
                    chips("Par niveau", prefixed("etu:yr:", yearCodes)),
                    chips("Par spécialité", prefixed("etu:lvl:", levelIds)),
                    chips("Par classe", prefixed("etu:cls:", classIds))));
            staff.add(search(news ? "Des membres du personnel" : "Un membre du personnel", "Nom ou service",
                    without(staffKeys)));
            ens.add(search(news ? "Des enseignants précis" : "Un enseignant", "Nom ou matière", teacherKeys));
            etu.add(search(news ? "Des étudiants précis" : "Un étudiant", "Nom ou classe", studentKeys));
            tabs.add(new Tab("staff", "Personnel", staff));
            tabs.add(new Tab("ens", "Enseignants", ens));
            tabs.add(new Tab("etu", "Étudiants", etu));
            return new Picker("Personnel, enseignants et étudiants", tabs);
        }

        /**
         * The participants of a meeting: everyone, by group, by fonction (staff roles), by department, niveau,
         * spécialité or class, or one by one. Students do not organise meetings.
         */
        private Picker meetingPicker() {
            if (me.is(PersonType.STUDENT)) {
                return new Picker("", List.of());
            }
            List<String> levelIds = levels.keySet().stream().map(UUID::toString).toList();
            List<String> classIds = classes.stream().map(c -> c.id().toString()).toList();
            List<String> yearCodes = List.copyOf(years.keySet());
            List<Tab> tabs = new ArrayList<>();
            tabs.add(new Tab("staff", "Personnel", List.of(chips("Groupe", List.of("staff:all")),
                    chips("Par fonction", roleKeys), search("Des membres du personnel", "Nom ou service",
                            without(staffKeys)))));
            tabs.add(new Tab("ens", "Enseignants", List.of(chips("Groupe", List.of("ens:all")),
                    chips("Par département", departmentKeys), chips("Par niveau", prefixed("ens:yr:", yearCodes)),
                    chips("Par spécialité", prefixed("ens:lvl:", levelIds)),
                    chips("Par classe", prefixed("ens:cls:", classIds)),
                    search("Des enseignants précis", "Nom ou matière", without(teacherKeys)))));
            tabs.add(new Tab("etu", "Étudiants", List.of(chips("Par classe", prefixed("etu:cls:", classIds)),
                    search("Des étudiants précis (délégués...)", "Nom ou classe", studentKeys))));
            return new Picker("Personnel, enseignants (par fonction ou département) et étudiants", tabs);
        }

        /** Refuses any target this user may not choose; returns them without duplicates. */
        public List<String> check(Collection<String> keys, Mode mode) {
            Set<String> allowed = new LinkedHashSet<>();
            picker(mode).tabs().forEach(t -> t.sections().forEach(s -> s.items().forEach(o -> allowed.add(o.key()))));
            List<String> clean = keys == null ? List.of() : keys.stream().distinct().toList();
            if (clean.isEmpty()) {
                throw new BusinessRuleException("message.noTarget", "Choisissez au moins un destinataire.");
            }
            for (String key : clean) {
                if (!allowed.contains(key)) {
                    throw new BusinessRuleException("message.targetNotAllowed",
                            "Vous ne pouvez pas écrire à ce destinataire : " + label(key) + ".");
                }
            }
            return clean;
        }

        private static List<String> prefixed(String prefix, List<String> ids) {
            return ids.stream().map(id -> prefix + id).toList();
        }

        private List<String> without(List<String> keys) {
            String mine = myKey();
            return keys.stream().filter(k -> !k.equals(mine)).toList();
        }

        private Section chips(String title, List<String> keys) {
            return new Section(title, "chips", null, keys.stream().map(this::option).toList());
        }

        private Section search(String title, String placeholder, List<String> keys) {
            return new Section(title, "search", placeholder, keys.stream().map(this::option).toList());
        }

        private Option option(String key) {
            Person p = people.get(key);
            if (p != null) {
                return new Option(key, p.name(), p.detail(), p.role(), 1, true);
            }
            return new Option(key, label(key), null, role(key), members(key).size(), false);
        }
    }
}
