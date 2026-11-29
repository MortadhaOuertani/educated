package tn.tekup.unitek.administration.service;

import java.net.URI;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/**
 * Creates sign-in accounts in Keycloak through its admin REST API, with the "unitek-admin" client (a service
 * account allowed to manage the realm's users). The person gets a temporary password and must choose their own
 * at the first sign-in.
 */
@Component
public class KeycloakAccounts {

    private static final String LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String DIGITS = "23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final RestClient http = RestClient.create();
    private final String issuer;
    private final String adminUsersUrl;
    private final String clientId;
    private final String clientSecret;

    KeycloakAccounts(@Value("${spring.security.oauth2.resourceserver.jwt.issuer-uri}") String issuer,
            @Value("${unitek.keycloak.admin-client-id:unitek-admin}") String clientId,
            @Value("${unitek.keycloak.admin-client-secret:}") String clientSecret) {
        this.issuer = issuer;
        int realms = issuer.indexOf("/realms/");
        this.adminUsersUrl = issuer.substring(0, realms) + "/admin" + issuer.substring(realms) + "/users";
        this.clientId = clientId;
        this.clientSecret = clientSecret;
    }

    /** Creates the Keycloak user and returns its id (the subject of its future tokens). */
    public UUID create(String username, String email, String firstName, String lastName, String temporaryPassword) {
        Map<String, Object> user = Map.of(
                "username", username,
                "email", email,
                "firstName", firstName,
                "lastName", lastName,
                "enabled", true,
                "emailVerified", true,
                "requiredActions", List.of("UPDATE_PASSWORD"),
                "credentials", List.of(Map.of("type", "password", "value", temporaryPassword, "temporary", true)));
        try {
            URI location = http.post().uri(adminUsersUrl)
                    .headers(h -> h.setBearerAuth(token()))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(user)
                    .retrieve()
                    .toBodilessEntity()
                    .getHeaders().getLocation();
            String path = location == null ? "" : location.getPath();
            return UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.CONFLICT) {
                throw new BusinessRuleException("user.exists", "This username or email is already used in Keycloak.");
            }
            throw unavailable(e);
        } catch (RestClientException | IllegalArgumentException e) {
            throw unavailable(e);
        }
    }

    /** Changes the sign-in's e-mail and name; a blank name keeps the one it has. */
    public void update(UUID keycloakId, String email, String firstName, String lastName) {
        Map<String, Object> change = new HashMap<>(Map.of("email", email));
        if (firstName != null && !firstName.isBlank()) {
            change.put("firstName", firstName.trim());
        }
        if (lastName != null && !lastName.isBlank()) {
            change.put("lastName", lastName.trim());
        }
        put(adminUsersUrl + "/" + keycloakId, change);
    }

    /** Gives a temporary password, to be changed at the next sign-in. */
    public void resetPassword(UUID keycloakId, String temporaryPassword) {
        put(adminUsersUrl + "/" + keycloakId + "/reset-password",
                Map.of("type", "password", "value", temporaryPassword, "temporary", true));
    }

    /** Removes the sign-in; one already gone is fine. */
    public void delete(UUID keycloakId) {
        try {
            http.delete().uri(adminUsersUrl + "/" + keycloakId).headers(h -> h.setBearerAuth(token())).retrieve()
                    .toBodilessEntity();
        } catch (HttpClientErrorException.NotFound e) {
            return;
        } catch (RestClientException e) {
            throw unavailable(e);
        }
    }

    private void put(String url, Map<String, Object> body) {
        try {
            http.put().uri(url).headers(h -> h.setBearerAuth(token())).contentType(MediaType.APPLICATION_JSON)
                    .body(body).retrieve().toBodilessEntity();
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.CONFLICT) {
                throw new BusinessRuleException("user.exists", "This username or email is already used in Keycloak.");
            }
            throw unavailable(e);
        } catch (RestClientException e) {
            throw unavailable(e);
        }
    }

    /** A 12-character password with lower and upper case letters and digits, without look-alike characters. */
    public static String temporaryPassword() {
        StringBuilder password = new StringBuilder();
        for (int i = 0; i < 12; i++) {
            String pool = i % 4 == 3 ? DIGITS : LETTERS;
            password.append(pool.charAt(RANDOM.nextInt(pool.length())));
        }
        return password.toString();
    }

    private String token() {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("grant_type", "client_credentials");
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        Map<?, ?> answer = http.post().uri(issuer + "/protocol/openid-connect/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);
        return (String) answer.get("access_token");
    }

    private static BusinessRuleException unavailable(Exception cause) {
        return new BusinessRuleException("keycloak.unavailable",
                "The sign-in account could not be saved in Keycloak: " + cause.getMessage());
    }
}
