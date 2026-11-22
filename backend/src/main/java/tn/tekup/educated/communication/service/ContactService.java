package tn.tekup.educated.communication.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.educated.administration.api.AccountDirectory;
import tn.tekup.educated.administration.api.AccountDirectory.AccountInfo;
import tn.tekup.educated.pedagogie.api.TeacherInfo;
import tn.tekup.educated.pedagogie.api.TeachingAssignmentInfo;
import tn.tekup.educated.pedagogie.api.TeachingDirectory;
import tn.tekup.educated.scolarite.api.StudentDirectory;
import tn.tekup.educated.scolarite.api.StudentInfo;
import tn.tekup.educated.shared.domain.PersonType;
import tn.tekup.educated.shared.security.CurrentUser;

/**
 * Who a user may start a discussion with, and the name to show for an account. A student writes to the teachers of
 * their class and to the staff; a teacher to the students of their classes and to the staff; staff to everyone
 * with an account.
 */
@Service
@Transactional(readOnly = true)
public class ContactService {

    public record Contact(UUID userId, String name, String kind) {
    }

    private final AccountDirectory accounts;
    private final StudentDirectory students;
    private final TeachingDirectory teaching;

    public ContactService(AccountDirectory accounts, StudentDirectory students, TeachingDirectory teaching) {
        this.accounts = accounts;
        this.students = students;
        this.teaching = teaching;
    }

    public List<Contact> contactsOf(CurrentUser user) {
        Map<UUID, Contact> contacts = new LinkedHashMap<>();
        if (user.is(PersonType.STUDENT)) {
            students.currentClassId(user.personId()).ifPresent(classId -> {
                Set<UUID> teacherIds = new LinkedHashSet<>();
                for (TeachingAssignmentInfo assignment : teaching.assignmentsOfClass(classId)) {
                    if (assignment.teacherId() != null) {
                        teacherIds.add(assignment.teacherId());
                    }
                }
                accounts.accountsOf(PersonType.TEACHER, teacherIds).forEach(a -> add(contacts, a));
            });
        } else if (user.is(PersonType.TEACHER)) {
            Set<UUID> studentIds = new LinkedHashSet<>();
            teaching.assignmentsOfTeacher(user.personId()).stream().map(TeachingAssignmentInfo::schoolClassId)
                    .distinct().forEach(classId -> studentIds.addAll(students.studentIdsInClass(classId)));
            accounts.accountsOf(PersonType.STUDENT, studentIds).forEach(a -> add(contacts, a));
        } else {
            for (PersonType type : List.of(PersonType.TEACHER, PersonType.STUDENT)) {
                accounts.usersOfEstablishment(type).forEach(id -> accounts.findAccount(id).ifPresent(a -> add(contacts, a)));
            }
        }
        accounts.usersOfEstablishment(PersonType.STAFF)
                .forEach(id -> accounts.findAccount(id).ifPresent(a -> add(contacts, a)));
        contacts.remove(user.userId());
        List<Contact> sorted = new ArrayList<>(contacts.values());
        sorted.sort(Comparator.comparing(Contact::kind).thenComparing(Contact::name));
        return sorted;
    }

    public boolean mayWriteTo(CurrentUser user, UUID otherUserId) {
        return contactsOf(user).stream().anyMatch(c -> c.userId().equals(otherUserId));
    }

    /** "NOM Prénom" of the student or teacher behind the account, or its username for staff. */
    public String nameOf(UUID userId) {
        return accounts.findAccount(userId).map(this::nameOf).orElse("Compte supprimé");
    }

    private String nameOf(AccountInfo account) {
        if (account.personType() == PersonType.STUDENT && account.personId() != null) {
            return students.findStudent(account.personId()).map(StudentInfo::fullName).orElse(account.username());
        }
        if (account.personType() == PersonType.TEACHER && account.personId() != null) {
            return teaching.findTeacher(account.personId()).map(TeacherInfo::fullName).orElse(account.username());
        }
        return account.username();
    }

    private void add(Map<UUID, Contact> contacts, AccountInfo account) {
        String kind = account.personType() == PersonType.STUDENT ? "STUDENT"
                : account.personType() == PersonType.TEACHER ? "TEACHER" : "STAFF";
        contacts.putIfAbsent(account.userId(), new Contact(account.userId(), nameOf(account), kind));
    }
}
