package com.algolab.auth;

import com.algolab.auth.UserRepository.UserRecord;
import com.algolab.config.AppProperties;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    private final UserRepository users;
    private final AuditRepository audit;
    private final AppProperties props;

    public AuthService(UserRepository users, AuditRepository audit, AppProperties props) {
        this.users = users;
        this.audit = audit;
        this.props = props;
    }

    static String normaliseEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * Authenticates or provisions a user from a verified Google identity.
     * Existing email-based accounts are linked by verified email so strategies and backtests stay intact.
     */
    public UserRecord authenticateWithGoogle(String googleSub, String rawEmail, String rawName) {
        String email = normaliseEmail(rawEmail);
        String name = rawName == null || rawName.isBlank() ? email : rawName.trim();
        if (name.length() > 200) name = name.substring(0, 200);

        var bySub = users.findByGoogleSub(googleSub);
        if (bySub.isPresent()) {
            audit.record(bySub.get().id(), "auth.login_google", null);
            return bySub.get();
        }

        var byEmail = users.findByEmail(email);
        if (byEmail.isPresent()) {
            UserRecord existing = byEmail.get();
            users.linkGoogle(existing.id(), googleSub, name);
            audit.record(existing.id(), "auth.link_google", null);
            return users.findById(existing.id()).orElse(existing);
        }

        UUID id = UUID.randomUUID();
        try {
            users.insertGoogleUser(id, googleSub, email, name, props.termsVersion());
        } catch (DuplicateKeyException race) {
            return users.findByGoogleSub(googleSub)
                    .or(() -> users.findByEmail(email))
                    .orElseThrow(() -> race);
        }
        audit.record(id, "auth.signup_google", null);
        return users.findById(id).orElseThrow();
    }
}
