package tn.tekup.unitek.pedagogie.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.pedagogie.domain.TeacherGrade;
import tn.tekup.unitek.pedagogie.domain.TeacherRepository;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** A grade still given to teachers cannot be deleted: change their grade first. */
@Component
class TeacherGradeArchiveGuard implements ArchiveGuard {

    private final TeacherRepository teachers;

    TeacherGradeArchiveGuard(TeacherRepository teachers) {
        this.teachers = teachers;
    }

    @Override
    public String type() {
        return "TeacherGrade";
    }

    @Override
    public void check(Object entity) {
        if (teachers.existsByGrade_Id(((TeacherGrade) entity).getId())) {
            throw new BusinessRuleException("teacherGrade.used", "Teachers still have this grade.");
        }
    }
}
