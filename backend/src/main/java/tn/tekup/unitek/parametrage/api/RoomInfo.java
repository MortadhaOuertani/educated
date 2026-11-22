package tn.tekup.unitek.parametrage.api;

import java.util.UUID;

public record RoomInfo(UUID id, String code, String name, Integer capacity, String roomType) {
}
