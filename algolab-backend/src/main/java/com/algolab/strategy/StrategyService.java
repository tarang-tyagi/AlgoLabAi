package com.algolab.strategy;

import com.algolab.auth.AuditRepository;
import com.algolab.config.Json;
import com.algolab.model.Api.*;
import com.algolab.validation.StrategyValidator;
import com.algolab.web.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class StrategyService {
    private static final Set<String> STATUSES = Set.of("draft", "needs_review", "approved", "invalid");

    private final StrategyRepository repo;
    private final StrategyValidator validator;
    private final AuditRepository audit;
    private final Json json;

    public StrategyService(StrategyRepository repo, StrategyValidator validator, AuditRepository audit, Json json) {
        this.repo = repo;
        this.validator = validator;
        this.audit = audit;
        this.json = json;
    }

    static UUID parseId(String id) {
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Strategy not found.");
        }
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public List<StoredStrategy> list(UUID userId) {
        return repo.findAll(userId);
    }

    public StoredStrategy get(UUID userId, String id) {
        return repo.find(userId, parseId(id)).map(StrategyRepository.Row::dto)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Strategy not found."));
    }

    public ValidationResult validate(StrategyConfig config) {
        List<ValidationIssue> issues = validator.validate(config);
        return new ValidationResult(issues.isEmpty(), issues);
    }

    /** Decides the stored status. The server never trusts "approved" for a configuration that fails validation. */
    private String resolveStatus(StrategyWrite w, List<ValidationIssue> issues) {
        if (w == null || w.config() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "A strategy configuration is required.");
        if (w.status() == null || !STATUSES.contains(w.status())) throw new ApiException(HttpStatus.BAD_REQUEST, "The status is not recognised.");
        if (w.status().equals("approved") && !issues.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "A strategy with validation issues cannot be approved.", issues);
        }
        if (w.status().equals("needs_review") && !issues.isEmpty()) return "invalid";
        return w.status();
    }

    public StoredStrategy create(UUID userId, StrategyWrite w) {
        List<ValidationIssue> issues = w != null && w.config() != null ? validator.validate(w.config()) : List.of();
        String status = resolveStatus(w, issues);
        String cfg = json.write(w.config());
        Instant now = Instant.now();
        UUID id = UUID.randomUUID();
        boolean approved = status.equals("approved");
        repo.insert(userId, id, cfg, status, approved ? now : null, approved ? sha256(cfg) : null, now);
        if (approved) audit.record(userId, "strategy.approve", id.toString());
        return get(userId, id.toString());
    }

    public StoredStrategy update(UUID userId, String rawId, StrategyWrite w) {
        UUID id = parseId(rawId);
        var existing = repo.find(userId, id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Strategy not found."));
        List<ValidationIssue> issues = w != null && w.config() != null ? validator.validate(w.config()) : List.of();
        String status = resolveStatus(w, issues);
        String cfg = json.write(w.config());
        boolean changed = !cfg.equals(existing.configJson());
        int version = changed ? existing.dto().version() + 1 : existing.dto().version();
        boolean approved = status.equals("approved");
        Instant now = Instant.now();
        // Approval is only kept when the configuration is unchanged from the approved one, or is freshly approved.
        repo.update(userId, id, cfg, status, version, approved ? now : null, approved ? sha256(cfg) : null, now);
        if (approved && (changed || !"approved".equals(existing.dto().status()))) audit.record(userId, "strategy.approve", id.toString());
        return get(userId, id.toString());
    }

    public void delete(UUID userId, String rawId) {
        UUID id = parseId(rawId);
        if (!repo.delete(userId, id)) throw new ApiException(HttpStatus.NOT_FOUND, "Strategy not found.");
        audit.record(userId, "strategy.delete", id.toString());
    }
}
