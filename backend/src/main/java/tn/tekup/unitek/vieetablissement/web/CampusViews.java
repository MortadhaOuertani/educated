package tn.tekup.unitek.vieetablissement.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tn.tekup.unitek.vieetablissement.domain.AccessEvent;
import tn.tekup.unitek.vieetablissement.domain.AccessPoint;
import tn.tekup.unitek.vieetablissement.domain.CanteenMenu;
import tn.tekup.unitek.vieetablissement.domain.EntryTicket;
import tn.tekup.unitek.vieetablissement.domain.InfirmaryVisit;
import tn.tekup.unitek.vieetablissement.domain.MealReservation;
import tn.tekup.unitek.vieetablissement.domain.Survey;

/** JSON views of the school-life module. */
final class CampusViews {

    private CampusViews() {
    }

    record QuestionDto(UUID id, Long recordNumber, Integer orderIndex, String text, String questionType, String optionsJson,
            boolean required) {
    }

    record SurveyDto(UUID id, Long recordNumber, String title, String description, String purpose, String audience, Instant opensAt,
            Instant closesAt, boolean anonymous, List<QuestionDto> questions, Long responseCount, Boolean answered) {
        static SurveyDto from(Survey s, Long responseCount, Boolean answered) {
            return new SurveyDto(s.getId(), s.getRecordNumber(), s.getTitle(), s.getDescription(), s.getPurpose().name(),
                    s.getAudience().name(), s.getOpensAt(), s.getClosesAt(), s.isAnonymous(),
                    s.getQuestions().stream().map(q -> new QuestionDto(q.getId(), q.getRecordNumber(), q.getOrderIndex(), q.getText(),
                            q.getQuestionType().name(), q.getOptionsJson(), q.isRequired())).toList(),
                    responseCount, answered);
        }
    }

    record MenuDto(UUID id, Long recordNumber, LocalDate menuDate, String mealType, String items, BigDecimal price, Long reserved) {
        static MenuDto from(CanteenMenu m, Long reserved) {
            return new MenuDto(m.getId(), m.getRecordNumber(), m.getMenuDate(), m.getMealType().name(), m.getItems(),
                    m.getPrice() == null ? null : m.getPrice().amount(), reserved);
        }
    }

    record ReservationDto(UUID id, Long recordNumber, UUID menuId, LocalDate menuDate, String mealType, String status) {
        static ReservationDto from(MealReservation r) {
            return new ReservationDto(r.getId(), r.getRecordNumber(), r.getMenu().getId(), r.getMenu().getMenuDate(),
                    r.getMenu().getMealType().name(), r.getStatus().name());
        }
    }

    record VisitDto(UUID id, Long recordNumber, UUID studentId, Instant visitedAt, String reason, String careGiven,
            boolean guardiansNotified, String followUp) {
        static VisitDto from(InfirmaryVisit v) {
            return new VisitDto(v.getId(), v.getRecordNumber(), v.getStudentId(), v.getVisitedAt(), v.getReason(), v.getCareGiven(),
                    v.isGuardiansNotified(), v.getFollowUp());
        }
    }

    record TicketDto(UUID id, Long recordNumber, UUID studentId, String reason, LocalDate validForDate, String note) {
        static TicketDto from(EntryTicket t) {
            return new TicketDto(t.getId(), t.getRecordNumber(), t.getStudentId(), t.getReason().name(), t.getValidForDate(), t.getNote());
        }
    }

    record AccessPointDto(UUID id, Long recordNumber, String code, String name, UUID siteId, boolean active) {
        static AccessPointDto from(AccessPoint p) {
            return new AccessPointDto(p.getId(), p.getRecordNumber(), p.getCode(), p.getName(), p.getSiteId(), p.isActive());
        }
    }

    record AccessEventDto(UUID id, Long recordNumber, String accessPointCode, String personType, UUID personId, Instant occurredAt,
            String direction, String method, boolean granted) {
        static AccessEventDto from(AccessEvent e) {
            return new AccessEventDto(e.getId(), e.getRecordNumber(), e.getAccessPoint().getCode(), e.getPersonType().name(),
                    e.getPersonId(), e.getOccurredAt(), e.getDirection().name(), e.getMethod().name(), e.isGranted());
        }
    }
}
