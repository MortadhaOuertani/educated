package tn.tekup.unitek.communication.service;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Live updates pushed to the browser (Server-Sent Events): each signed-in person keeps one connection per open
 * portal tab, and receives new notifications and discussion messages as they happen, without reloading.
 *
 * Connections are kept in memory, so this works with one backend instance. With several instances the events would
 * have to go through RabbitMQ (already in the stack) to reach every instance.
 */
@Service
public class LiveUpdates {

    private static final Logger log = LoggerFactory.getLogger(LiveUpdates.class);

    /** A connection is closed by the server after this long; the browser simply opens a new one. */
    private static final long CONNECTION_TIMEOUT_MS = TimeUnit.MINUTES.toMillis(30);

    /** A comment line sent this often keeps proxies from closing a quiet connection. */
    private static final long HEARTBEAT_SECONDS = 25;

    private final Map<UUID, List<SseEmitter>> connections = new ConcurrentHashMap<>();
    private final ScheduledExecutorService heartbeat = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "live-updates-heartbeat");
        thread.setDaemon(true);
        return thread;
    });

    public LiveUpdates() {
        heartbeat.scheduleAtFixedRate(this::sendHeartbeat, HEARTBEAT_SECONDS, HEARTBEAT_SECONDS, TimeUnit.SECONDS);
    }

    /** Opens a live connection for the signed-in user. */
    public SseEmitter connect(UUID userId) {
        SseEmitter emitter = new SseEmitter(CONNECTION_TIMEOUT_MS);
        connections.computeIfAbsent(userId, id -> new CopyOnWriteArrayList<>()).add(emitter);
        Runnable remove = () -> remove(userId, emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(error -> remove.run());
        try {
            emitter.send(SseEmitter.event().name("ready").data("{}"));
        } catch (IOException e) {
            remove.run();
        }
        return emitter;
    }

    /**
     * Sends an event to the users once the current transaction has committed (so nobody is told about something
     * that was rolled back), or right away when there is no transaction.
     */
    public void sendAfterCommit(Iterable<UUID> userIds, String eventName, Object data) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(userIds, eventName, data);
                }
            });
        } else {
            send(userIds, eventName, data);
        }
    }

    /** Number of open connections of a user (used by tests). */
    public int connectionCount(UUID userId) {
        return connections.getOrDefault(userId, List.of()).size();
    }

    private void send(Iterable<UUID> userIds, String eventName, Object data) {
        for (UUID userId : userIds) {
            for (SseEmitter emitter : connections.getOrDefault(userId, List.of())) {
                try {
                    emitter.send(SseEmitter.event().name(eventName).data(data));
                } catch (IOException | IllegalStateException e) {
                    log.debug("Live connection of {} closed: {}", userId, e.getMessage());
                    remove(userId, emitter);
                }
            }
        }
    }

    private void sendHeartbeat() {
        connections.forEach((userId, emitters) -> {
            for (SseEmitter emitter : emitters) {
                try {
                    emitter.send(SseEmitter.event().comment("keep-alive"));
                } catch (IOException | IllegalStateException e) {
                    remove(userId, emitter);
                }
            }
        });
    }

    private void remove(UUID userId, SseEmitter emitter) {
        connections.computeIfPresent(userId, (id, emitters) -> {
            emitters.remove(emitter);
            return emitters.isEmpty() ? null : emitters;
        });
    }
}
