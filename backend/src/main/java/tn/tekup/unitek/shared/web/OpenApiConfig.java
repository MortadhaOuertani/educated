package tn.tekup.unitek.shared.web;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

/**
 * Swagger UI (/swagger-ui.html): every endpoint needs a Keycloak access token, so the UI gets an
 * "Authorize" button that sends it as a bearer token.
 */
// shortcut: paste a token by hand; switch to an OAuth2 flow if people need to sign in from the UI.
@Configuration
@OpenAPIDefinition(
        info = @Info(title = "Unitek API", version = "v1",
                description = "Student, teacher and back-office APIs of the Unitek platform."),
        security = @SecurityRequirement(name = "keycloak"))
@SecurityScheme(name = "keycloak", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
class OpenApiConfig {
}
