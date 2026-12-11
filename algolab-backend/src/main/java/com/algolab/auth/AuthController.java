package com.algolab.auth;

import com.algolab.auth.UserRepository.UserRecord;
import com.algolab.config.AppProperties;
import com.algolab.model.Api.SessionUser;
import com.algolab.security.AppPrincipal;
import com.algolab.web.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    private final GoogleOAuthService googleOAuth;
    private final UserRepository users;
    private final SecurityContextRepository contextRepository;
    private final AppProperties props;

    public AuthController(AuthService auth, GoogleOAuthService googleOAuth, UserRepository users,
                          SecurityContextRepository contextRepository, AppProperties props) {
        this.auth = auth;
        this.googleOAuth = googleOAuth;
        this.users = users;
        this.contextRepository = contextRepository;
        this.props = props;
    }

    private String frontendBase() {
        String base = props.appBaseUrl() == null ? "" : props.appBaseUrl().trim();
        return base.replaceAll("/+$", "");
    }

    private static SessionUser dto(UserRecord u) {
        return new SessionUser(u.id().toString(), u.email(), u.name());
    }

    private void startSession(UserRecord user, HttpServletRequest request, HttpServletResponse response) {
        if (request.getSession(false) != null) request.changeSessionId();
        var authentication = UsernamePasswordAuthenticationToken.authenticated(
                new AppPrincipal(user.id(), user.email()), null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);
    }

    @GetMapping("/me")
    SessionUser me(@AuthenticationPrincipal AppPrincipal principal) {
        return users.findById(principal.id()).map(AuthController::dto)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Sign in required."));
    }

    @GetMapping("/google/start")
    void googleStart(HttpServletRequest request, HttpServletResponse response) throws IOException {
        if (!googleOAuth.isConfigured()) {
            response.sendRedirect(frontendBase() + "/login?error=not_configured");
            return;
        }
        HttpSession session = request.getSession(true);
        response.sendRedirect(googleOAuth.buildAuthorizationUrl(session));
    }

    @GetMapping("/google/callback")
    void googleCallback(@RequestParam(required = false) String code,
                        @RequestParam(required = false) String state,
                        @RequestParam(required = false) String error,
                        HttpServletRequest request,
                        HttpServletResponse response) throws IOException {
        if (error != null && !error.isBlank()) {
            String reason = "access_denied".equals(error) ? "cancelled" : "failed";
            response.sendRedirect(frontendBase() + "/login?error=" + reason);
            return;
        }
        if (!googleOAuth.isConfigured()) {
            response.sendRedirect(frontendBase() + "/login?error=not_configured");
            return;
        }
        HttpSession session = request.getSession(false);
        var identity = googleOAuth.exchangeAndVerify(code, state, session);
        if (identity.isEmpty()) {
            response.sendRedirect(frontendBase() + "/login?error=failed");
            return;
        }
        var g = identity.get();
        UserRecord user = auth.authenticateWithGoogle(g.sub(), g.email(), g.name());
        startSession(user, request, response);
        response.sendRedirect(frontendBase() + "/app/dashboard");
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent().build();
    }
}
