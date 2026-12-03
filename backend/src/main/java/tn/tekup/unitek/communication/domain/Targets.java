package tn.tekup.unitek.communication.domain;

import java.util.Arrays;
import java.util.List;

/** Recipient targets kept in one text column, separated by commas. */
final class Targets {

    private Targets() {
    }

    static List<String> split(String value) {
        return value == null || value.isBlank() ? List.of()
                : Arrays.stream(value.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    static String join(List<String> targets) {
        return targets == null || targets.isEmpty() ? null : String.join(",", targets.stream().distinct().toList());
    }
}
