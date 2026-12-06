package tn.tekup.unitek.scolarite.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.scolarite.domain.Guardian;
import tn.tekup.unitek.scolarite.domain.GuardianRepository;
import tn.tekup.unitek.scolarite.domain.Kinship;
import tn.tekup.unitek.scolarite.domain.KinshipRepository;
import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.scolarite.domain.StudentGuardian;
import tn.tekup.unitek.scolarite.domain.StudentGuardianRepository;
import tn.tekup.unitek.scolarite.domain.StudentRepository;
import tn.tekup.unitek.scolarite.domain.StudentStatus;
import tn.tekup.unitek.shared.domain.PersonInfo;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

@Service
@Transactional
public class StudentService {

    public record StudentData(PersonInfo person, String matricule, LocalDate admissionDate, String baccalaureateSection,
            BigDecimal baccalaureateAverage, Integer baccalaureateYear, String previousInstitution) {
    }

    public record GuardianData(PersonInfo person, String profession, String employer, String workPhone,
            String preferredLanguage, boolean smsOptIn) {
    }

    private final StudentRepository students;
    private final GuardianRepository guardians;
    private final StudentGuardianRepository studentGuardians;
    private final KinshipRepository kinships;

    public StudentService(StudentRepository students, GuardianRepository guardians,
            StudentGuardianRepository studentGuardians, KinshipRepository kinships) {
        this.students = students;
        this.guardians = guardians;
        this.studentGuardians = studentGuardians;
        this.kinships = kinships;
    }

    @Transactional(readOnly = true)
    public Page<Student> search(String text, Pageable pageable) {
        return students.search(text == null ? "" : text.trim(), pageable);
    }

    @Transactional(readOnly = true)
    public Student get(UUID id) {
        return students.findById(id).orElseThrow(() -> new NotFoundException("Student", id));
    }

    public Student create(StudentData data) {
        if (students.findByMatricule(data.matricule()).isPresent()) {
            throw new BusinessRuleException("student.matricule", "Matricule " + data.matricule() + " is already used.");
        }
        checkEmail(data.person(), null);
        Student student = new Student();
        student.setStatus(StudentStatus.ACTIVE);
        apply(student, data);
        return students.save(student);
    }

    public Student update(UUID id, StudentData data) {
        Student student = get(id);
        if (!student.getMatricule().equals(data.matricule())
                && students.findByMatricule(data.matricule()).isPresent()) {
            throw new BusinessRuleException("student.matricule", "Matricule " + data.matricule() + " is already used.");
        }
        checkEmail(data.person(), id);
        apply(student, data);
        return student;
    }

    private static final java.util.regex.Pattern EMAIL =
            java.util.regex.Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    /** A student's email must look like an address and belong to no other student (it is their sign-in email). */
    private void checkEmail(PersonInfo person, UUID self) {
        String email = person == null || person.email() == null ? "" : person.email().trim();
        if (email.isEmpty()) {
            return;
        }
        if (email.length() > 255 || !EMAIL.matcher(email).matches()) {
            throw new BusinessRuleException("student.emailInvalid", "The email address " + email + " is not valid.");
        }
        boolean used = self == null ? students.existsByPerson_EmailIgnoreCase(email)
                : students.existsByPerson_EmailIgnoreCaseAndIdNot(email, self);
        if (used) {
            throw new BusinessRuleException("student.emailUsed",
                    "The email address " + email + " is already used by another student.");
        }
    }

    /**
     * The student changes their own details from their profile. The sign-in email and the photo stay as they are
     * (the email is the account's, changed by the school; the photo has its own endpoint).
     */
    public Student updateOwnDetails(UUID id, PersonInfo details) {
        Student student = get(id);
        PersonInfo p = student.getPerson();
        if (blank(details.firstName()) || blank(details.lastName())) {
            throw new BusinessRuleException("student.nameRequired", "First name and last name are required.");
        }
        student.setPerson(new PersonInfo(details.firstName().trim(), details.lastName().trim(),
                trim(details.firstNameAr()), trim(details.lastNameAr()), details.gender(), details.birthDate(),
                trim(details.birthPlace()), trim(details.nationality()), trim(details.nationalIdNumber()),
                trim(details.passportNumber()), p.email(), trim(details.phone()), trim(details.mobile()),
                details.address(), p.photoFileId()));
        return student;
    }

    private static boolean blank(String text) {
        return text == null || text.isBlank();
    }

    private static String trim(String text) {
        return blank(text) ? null : text.trim();
    }

    public Student changeStatus(UUID id, StudentStatus status) {
        Student student = get(id);
        student.setStatus(status);
        return student;
    }

    @Transactional(readOnly = true)
    public List<StudentGuardian> guardiansOf(UUID studentId) {
        get(studentId);
        return studentGuardians.findAllByStudent_Id(studentId);
    }

    /** Creates a guardian and links them to the student. Only one guardian can be the primary contact. */
    public StudentGuardian addGuardian(UUID studentId, GuardianData data, String kinshipCode, boolean primaryContact,
            boolean financialResponsible) {
        Student student = get(studentId);
        Kinship kinship = kinships.findByCode(kinshipCode)
                .orElseThrow(() -> new NotFoundException("Kinship", kinshipCode));
        Guardian guardian = new Guardian();
        guardian.setPerson(data.person());
        guardian.setProfession(data.profession());
        guardian.setEmployer(data.employer());
        guardian.setWorkPhone(data.workPhone());
        guardian.setPreferredLanguage(data.preferredLanguage());
        guardian.setSmsOptIn(data.smsOptIn());
        guardian = guardians.save(guardian);

        if (primaryContact) {
            studentGuardians.findAllByStudent_Id(studentId).forEach(link -> link.setPrimaryContact(false));
            studentGuardians.flush();
        }
        StudentGuardian link = new StudentGuardian();
        link.setStudent(student);
        link.setGuardian(guardian);
        link.setKinship(kinship);
        link.setPrimaryContact(primaryContact);
        link.setFinancialResponsible(financialResponsible);
        link.setNotifyPush(true);
        link.setNotifySms(data.smsOptIn());
        return studentGuardians.save(link);
    }

    /** Changes a guardian of the student and their link (kinship, primary contact, who pays). */
    /** The guardian is no longer linked to this student (they stay with their other children). */
    public void removeGuardian(UUID studentId, UUID guardianId) {
        boolean removed = get(studentId).getGuardians().removeIf(l -> l.getGuardian().getId().equals(guardianId));
        if (!removed) {
            throw new NotFoundException("Guardian", guardianId);
        }
    }

    public StudentGuardian updateGuardian(UUID studentId, UUID guardianId, GuardianData data, String kinshipCode,
            boolean primaryContact, boolean financialResponsible) {
        StudentGuardian link = studentGuardians.findAllByStudent_Id(studentId).stream()
                .filter(l -> l.getGuardian().getId().equals(guardianId)).findFirst()
                .orElseThrow(() -> new NotFoundException("Guardian", guardianId));
        Kinship kinship = kinships.findByCode(kinshipCode)
                .orElseThrow(() -> new NotFoundException("Kinship", kinshipCode));
        Guardian guardian = link.getGuardian();
        guardian.setPerson(data.person());
        guardian.setProfession(data.profession());
        guardian.setEmployer(data.employer());
        guardian.setWorkPhone(data.workPhone());
        guardian.setPreferredLanguage(data.preferredLanguage());
        guardian.setSmsOptIn(data.smsOptIn());
        if (primaryContact) {
            studentGuardians.findAllByStudent_Id(studentId).forEach(l -> l.setPrimaryContact(false));
        }
        link.setKinship(kinship);
        link.setPrimaryContact(primaryContact);
        link.setFinancialResponsible(financialResponsible);
        link.setNotifySms(data.smsOptIn());
        return link;
    }

    @Transactional(readOnly = true)
    public List<Kinship> kinships() {
        return kinships.findAllByOrderByCode();
    }

    private static void apply(Student student, StudentData data) {
        student.setPerson(data.person());
        student.setMatricule(data.matricule());
        student.setAdmissionDate(data.admissionDate());
        student.setBaccalaureateSection(data.baccalaureateSection());
        student.setBaccalaureateAverage(data.baccalaureateAverage());
        student.setBaccalaureateYear(data.baccalaureateYear());
        student.setPreviousInstitution(data.previousInstitution());
    }
}
