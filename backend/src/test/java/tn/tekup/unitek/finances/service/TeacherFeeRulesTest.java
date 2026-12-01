package tn.tekup.unitek.finances.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import org.junit.jupiter.api.Test;

/** Who is paid for what: vacataires for everything, permanent teachers for evening work and extra PFE students. */
class TeacherFeeRulesTest {

    private static final LocalTime EVENING = LocalTime.of(18, 0);

    @Test
    void workPlannedAfterTodayIsNotCountedYet() {
        LocalDate today = LocalDate.of(2026, 11, 29);
        assertThat(TeacherFeeRules.doneBy(LocalDate.of(2027, 1, 31), today)).isEqualTo(today);
        assertThat(TeacherFeeRules.doneBy(LocalDate.of(2026, 10, 31), today)).isEqualTo(LocalDate.of(2026, 10, 31));
    }

    @Test
    void aMonthCanBeApprovedOnceItHasStarted() {
        LocalDate today = LocalDate.of(2026, 11, 30);
        assertThat(TeacherFeeRules.hasStarted(YearMonth.of(2026, 10), today)).isTrue();
        assertThat(TeacherFeeRules.hasStarted(YearMonth.of(2026, 11), today)).isTrue();
        assertThat(TeacherFeeRules.hasStarted(YearMonth.of(2026, 12), today)).isFalse();
    }

    @Test
    void aSemesterIsPaidFromSeptemberToFebruaryThenFromMarchToAugust() {
        assertThat(TeacherFeeRules.semesterFirstMonth(YearMonth.of(2026, 9))).isEqualTo(YearMonth.of(2026, 9));
        assertThat(TeacherFeeRules.semesterFirstMonth(YearMonth.of(2027, 2))).isEqualTo(YearMonth.of(2026, 9));
        assertThat(TeacherFeeRules.semesterFirstMonth(YearMonth.of(2027, 3))).isEqualTo(YearMonth.of(2027, 3));
        assertThat(TeacherFeeRules.semesterFirstMonth(YearMonth.of(2027, 8))).isEqualTo(YearMonth.of(2027, 3));
        // A Semestre 1 ending in January pays up to the end of February; a Semestre 2 ending in July, up to August.
        assertThat(TeacherFeeRules.semesterEnd(LocalDate.of(2027, 1, 31))).isEqualTo(LocalDate.of(2027, 2, 28));
        assertThat(TeacherFeeRules.semesterStart(LocalDate.of(2027, 7, 31))).isEqualTo(LocalDate.of(2027, 3, 1));
        assertThat(TeacherFeeRules.semesterEnd(LocalDate.of(2027, 7, 31))).isEqualTo(LocalDate.of(2027, 8, 31));
    }

    @Test
    void workFromTheFirstEveningSlotIsEveningWork() {
        assertThat(TeacherFeeRules.isEvening(LocalTime.of(17, 59), EVENING)).isFalse();
        assertThat(TeacherFeeRules.isEvening(LocalTime.of(18, 0), EVENING)).isTrue();
        assertThat(TeacherFeeRules.isEvening(null, EVENING)).isFalse();
    }

    @Test
    void aPermanentTeacherIsPaidOnlyForEveningWork() {
        assertThat(TeacherFeeRules.paysWork(true, false)).isFalse();
        assertThat(TeacherFeeRules.paysWork(true, true)).isTrue();
    }

    @Test
    void aVacataireIsPaidForDayAndEveningWork() {
        assertThat(TeacherFeeRules.paysWork(false, false)).isTrue();
        assertThat(TeacherFeeRules.paysWork(false, true)).isTrue();
    }

    @Test
    void aPermanentTeacherIsPaidFromThePfeStudentAfterHisGradesNumber() {
        assertThat(TeacherFeeRules.paysSupervision(true, 12, 12)).isFalse();
        assertThat(TeacherFeeRules.paysSupervision(true, 13, 12)).isTrue();
        // Without a number on the grade, 12 students are included in the salary.
        assertThat(TeacherFeeRules.paysSupervision(true, 12, null)).isFalse();
        assertThat(TeacherFeeRules.paysSupervision(true, 13, null)).isTrue();
    }

    @Test
    void aPermanentTeacherIsPaidForTheDayHoursBeyondHisGradesHours() {
        BigDecimal session = new BigDecimal("1.5");
        // 294 h per semester: at 292 h done, half an hour of this session is still due, one hour is extra.
        assertThat(TeacherFeeRules.extraDayHours(new BigDecimal("290"), session, new BigDecimal("294"))).isEqualByComparingTo("0");
        assertThat(TeacherFeeRules.extraDayHours(new BigDecimal("293.5"), session, new BigDecimal("294"))).isEqualByComparingTo("1");
        assertThat(TeacherFeeRules.extraDayHours(new BigDecimal("300"), session, new BigDecimal("294"))).isEqualByComparingTo("1.5");
        // Without hours on the grade, no day hour is paid.
        assertThat(TeacherFeeRules.extraDayHours(new BigDecimal("500"), session, null)).isEqualByComparingTo("0");
    }

    @Test
    void aVacataireIsPaidForEveryPfeStudent() {
        assertThat(TeacherFeeRules.paysSupervision(false, 1, 12)).isTrue();
    }

    @Test
    void anExamLastsItsDurationOrFromStartToEnd() {
        assertThat(TeacherFeeRules.examHours(90, null, null)).isEqualByComparingTo("1.5");
        assertThat(TeacherFeeRules.examHours(null, LocalTime.of(9, 0), LocalTime.of(11, 0))).isEqualByComparingTo("2");
    }

    @Test
    void theAmountIsQuantityTimesPriceAndZeroWithoutAPrice() {
        assertThat(TeacherFeeRules.amount(new BigDecimal("1.5"), new BigDecimal("45"))).isEqualByComparingTo("67.5");
        assertThat(TeacherFeeRules.amount(BigDecimal.ONE, null)).isEqualByComparingTo("0");
    }

    @Test
    void aVacataireTurnedPermanentIsPermanentFromHisContractMonday() {
        var monday = java.time.LocalDate.of(2026, 10, 19);
        var turned = new tn.tekup.unitek.pedagogie.api.TeacherPayTerms(java.util.UUID.randomUUID(), "A", null, true,
                "MA", null, null, null, null, null, null, null, null, 192, monday);
        assertThat(turned.permanentOn(monday.minusDays(1))).isFalse();
        assertThat(turned.permanentOn(monday)).isTrue();
        assertThat(turned.permanentOn(monday.plusWeeks(3))).isTrue();
        var fromStart = new tn.tekup.unitek.pedagogie.api.TeacherPayTerms(java.util.UUID.randomUUID(), "B", null, true,
                "MA", null, null, null, null, null, null, null, null, 192, null);
        assertThat(fromStart.permanentOn(monday.minusYears(5))).isTrue();
        var visiting = new tn.tekup.unitek.pedagogie.api.TeacherPayTerms(java.util.UUID.randomUUID(), "C", null, false,
                "AS", null, null, null, null, null, null, null, null, null, null);
        assertThat(visiting.permanentOn(monday)).isFalse();
    }

    @Test
    void aContractSignedDuringTheSemesterOwesTheGradesHoursForTheWeeksLeft() {
        var start = java.time.LocalDate.of(2026, 9, 14);
        var end = start.plusWeeks(15).minusDays(1);
        // One week taught as a vacataire, fourteen left of fifteen: 192 x 14 / 15.
        assertThat(TeacherFeeRules.charge(192, start.plusWeeks(1), start, end)).isEqualByComparingTo("179.20");
        assertThat(TeacherFeeRules.hoursText(new BigDecimal("179.20"))).isEqualTo("179 h 12");
        // Permanent from the start, or before the semester: the whole charge.
        assertThat(TeacherFeeRules.charge(192, null, start, end)).isEqualByComparingTo("192");
        assertThat(TeacherFeeRules.charge(192, start.minusWeeks(3), start, end)).isEqualByComparingTo("192");
        // A contract after the semester's teaching: nothing owed in it.
        assertThat(TeacherFeeRules.charge(192, end.plusDays(3), start, end)).isEqualByComparingTo("0");
        assertThat(TeacherFeeRules.charge(null, start.plusWeeks(1), start, end)).isNull();
    }

    @Test
    void aContractSignedDuringTheYearIncludesTheGradesStudentsForTheWeeksLeft() {
        var start = java.time.LocalDate.of(2026, 9, 14);
        var end = start.plusWeeks(40).minusDays(1);
        // Ten weeks as a vacataire, thirty left of forty: 12 x 30 / 40 = 9.
        assertThat(TeacherFeeRules.includedStudents(12, start.plusWeeks(10), start, end)).isEqualTo(9);
        assertThat(TeacherFeeRules.includedStudents(null, null, start, end)).isEqualTo(12);
        assertThat(TeacherFeeRules.includedStudents(12, start.minusDays(7), start, end)).isEqualTo(12);
        assertThat(TeacherFeeRules.includedStudents(12, end.plusDays(1), start, end)).isZero();
    }

    @Test
    void theWeeksAsAVacataireArePricedAtTheGradeHeHadThen() {
        var monday = java.time.LocalDate.of(2026, 10, 19);
        var assistant = new tn.tekup.unitek.pedagogie.api.TeacherPayTerms.Rates("Assistant", new BigDecimal("40"),
                new BigDecimal("50"), null, null, null, null, null);
        var terms = new tn.tekup.unitek.pedagogie.api.TeacherPayTerms(java.util.UUID.randomUUID(), "A", null, true,
                "Maître assistant", new BigDecimal("45"), new BigDecimal("55"), null, null, null, 12, null, null, 192,
                monday, assistant);
        assertThat(terms.on(monday.minusDays(3)).dayRate()).isEqualByComparingTo("40");
        assertThat(terms.on(monday.minusDays(3)).gradeLabel()).isEqualTo("Assistant");
        assertThat(terms.on(monday).dayRate()).isEqualByComparingTo("45");
        assertThat(terms.asVisiting().eveningRate()).isEqualByComparingTo("50");
    }
}
