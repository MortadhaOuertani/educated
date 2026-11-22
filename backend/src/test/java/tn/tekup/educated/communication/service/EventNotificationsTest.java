package tn.tekup.educated.communication.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.Test;

/** Dates and times in notifications are written in French, as people read them. */
class EventNotificationsTest {

    @Test
    void writesDatesInFrench() {
        assertThat(EventNotifications.day(LocalDate.of(2026, 11, 16))).isEqualTo("lundi 16 novembre 2026");
        assertThat(EventNotifications.hour(LocalTime.of(8, 30))).isEqualTo("08:30");
        assertThat(EventNotifications.day(null)).isEmpty();
    }
}
