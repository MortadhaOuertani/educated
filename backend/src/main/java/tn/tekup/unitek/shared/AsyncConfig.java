package tn.tekup.unitek.shared;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

/**
 * Runs the {@code @ApplicationModuleListener}s (emails, sign-in accounts) on their own threads after the commit, so a
 * request accepting many candidates does not wait for Keycloak or the mail server.
 */
@Configuration
@EnableAsync
class AsyncConfig {
}
