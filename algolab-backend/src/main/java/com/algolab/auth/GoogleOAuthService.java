package com.algolab.auth;

import com.algolab.config.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Implements Google OAuth 2.0 Authorization Code flow with PKCE (S256), state, and nonce verification.
 */
@Service
public class GoogleOAuthService {
    private static final Logger log = LoggerFactory.getLogger(GoogleOAuthService.class);
    private static final String ATTR_STATE = "algolab.oauth.state";
    private static final String ATTR_NONCE = "algolab.oauth.nonce";
    private static final String ATTR_VERIFIER = "algolab.oauth.verifier";
    private static final Set<String> VALID_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final SecureRandom RANDOM = new SecureRandom();

    public record GoogleIdentity(String sub, String email, String name) {}

    private final AppProperties props;
    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public GoogleOAuthService(AppProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
    }

    public boolean isConfigured() {
        var g = props.google();
        return g != null && g.clientId() != null && !g.clientId().isBlank()
                && g.clientSecret() != null && !g.clientSecret().isBlank()
                && g.redirectUri() != null && !g.redirectUri().isBlank();
    }

    public String buildAuthorizationUrl(HttpSession session) {
        String state = randomToken(32);
        String nonce = randomToken(32);
        String verifier = randomToken(48);
        String challenge = sha256Base64Url(verifier);

        session.setAttribute(ATTR_STATE, state);
        session.setAttribute(ATTR_NONCE, nonce);
        session.setAttribute(ATTR_VERIFIER, verifier);

        var g = props.google();
        return "https://accounts.google.com/o/oauth2/v2/auth"
                + "?client_id=" + enc(g.clientId().trim())
                + "&redirect_uri=" + enc(g.redirectUri().trim())
                + "&response_type=code"
                + "&scope=" + enc("openid email profile")
                + "&state=" + enc(state)
                + "&nonce=" + enc(nonce)
                + "&code_challenge=" + enc(challenge)
                + "&code_challenge_method=S256"
                + "&prompt=select_account";
    }

    public Optional<GoogleIdentity> exchangeAndVerify(String code, String state, HttpSession session) {
        String expectedState = takeAttribute(session, ATTR_STATE);
        String expectedNonce = takeAttribute(session, ATTR_NONCE);
        String verifier = takeAttribute(session, ATTR_VERIFIER);

        if (expectedState == null || state == null || !MessageDigest.isEqual(
                expectedState.getBytes(StandardCharsets.UTF_8), state.getBytes(StandardCharsets.UTF_8))) {
            log.warn("Google OAuth state mismatch");
            return Optional.empty();
        }
        if (code == null || code.isBlank() || verifier == null || expectedNonce == null) {
            return Optional.empty();
        }

        var g = props.google();
        String form = "code=" + enc(code)
                + "&client_id=" + enc(g.clientId().trim())
                + "&client_secret=" + enc(g.clientSecret().trim())
                + "&redirect_uri=" + enc(g.redirectUri().trim())
                + "&grant_type=authorization_code"
                + "&code_verifier=" + enc(verifier);

        try {
            HttpRequest tokenReq = HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/token"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            HttpResponse<String> tokenResp = http.send(tokenReq, HttpResponse.BodyHandlers.ofString());
            if (tokenResp.statusCode() != 200) {
                log.warn("Google token exchange failed with status {}", tokenResp.statusCode());
                return Optional.empty();
            }
            String idToken = mapper.readTree(tokenResp.body()).path("id_token").asText("");
            if (idToken.isBlank()) {
                log.warn("Google token response missing id_token");
                return Optional.empty();
            }

            HttpRequest infoReq = HttpRequest.newBuilder(
                    URI.create("https://oauth2.googleapis.com/tokeninfo?id_token=" + enc(idToken)))
                    .timeout(Duration.ofSeconds(15))
                    .GET()
                    .build();
            HttpResponse<String> infoResp = http.send(infoReq, HttpResponse.BodyHandlers.ofString());
            if (infoResp.statusCode() != 200) {
                log.warn("Google tokeninfo rejected token with status {}", infoResp.statusCode());
                return Optional.empty();
            }
            JsonNode claims = mapper.readTree(infoResp.body());
            String aud = claims.path("aud").asText("");
            String iss = claims.path("iss").asText("");
            String nonce = claims.path("nonce").asText("");
            String emailVerified = claims.path("email_verified").asText("");
            String sub = claims.path("sub").asText("");
            String email = claims.path("email").asText("");
            String name = claims.path("name").asText("");

            if (!g.clientId().trim().equals(aud) || !VALID_ISSUERS.contains(iss)) {
                log.warn("Google ID token aud/iss mismatch");
                return Optional.empty();
            }
            if (!expectedNonce.equals(nonce) || !"true".equalsIgnoreCase(emailVerified)) {
                log.warn("Google ID token nonce or email_verified check failed");
                return Optional.empty();
            }
            if (sub.isBlank() || email.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(new GoogleIdentity(sub, email, name));
        } catch (IOException e) {
            log.warn("Google OAuth network error: {}", e.getClass().getSimpleName());
            return Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        }
    }

    private static String takeAttribute(HttpSession session, String name) {
        if (session == null) return null;
        Object val = session.getAttribute(name);
        session.removeAttribute(name);
        return val instanceof String s ? s : null;
    }

    private static String randomToken(int bytes) {
        byte[] buf = new byte[bytes];
        RANDOM.nextBytes(buf);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
    }

    private static String sha256Base64Url(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
