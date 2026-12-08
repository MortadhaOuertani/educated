package tn.tekup.unitek.reunions.service;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tn.tekup.unitek.reunions.domain.MeetingRepository;
import tn.tekup.unitek.reunions.domain.MeetingType;
import tn.tekup.unitek.reunions.domain.StructuralProject;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** A type of meeting or a project that meetings use cannot be deleted (it can be deactivated). */
@Configuration
class ReunionsArchiveGuards {

    @Bean
    ArchiveGuard meetingTypeGuard(MeetingRepository meetings) {
        return new ArchiveGuard() {
            @Override
            public String type() {
                return "MeetingType";
            }

            @Override
            public void check(Object entity) {
                if (meetings.existsByType_Id(((MeetingType) entity).getId())) {
                    throw new BusinessRuleException("meetingType.used",
                            "Des réunions sont de ce type : désactivez-le plutôt.");
                }
            }
        };
    }

    @Bean
    ArchiveGuard structuralProjectGuard(MeetingRepository meetings) {
        return new ArchiveGuard() {
            @Override
            public String type() {
                return "StructuralProject";
            }

            @Override
            public void check(Object entity) {
                if (meetings.existsByProject_Id(((StructuralProject) entity).getId())) {
                    throw new BusinessRuleException("project.used",
                            "Des réunions suivent ce projet : désactivez-le plutôt.");
                }
            }
        };
    }
}
