package com.algolab.auth;

import com.algolab.config.Db;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ResetTokenRepository {
    public record Token(UUID userId, Instant expiresAt, boolean used) {}

    private final JdbcClient jdbc;

    public ResetTokenRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(String tokenHash, UUID userId, Instant expiresAt) {
        jdbc.sql("insert into password_reset_token (token_hash, user_id, expires_at) values (:h, :u, :x)")
                .param("h", tokenHash).param("u", userId).param("x", Db.ts(expiresAt)).update();
    }

    public Optional<Token> find(String tokenHash) {
        return jdbc.sql("select user_id, expires_at, used_at from password_reset_token where token_hash = :h")
                .param("h", tokenHash)
                .query((rs, i) -> new Token(rs.getObject("user_id", UUID.class), Db.instant(rs, "expires_at"), rs.getObject("used_at") != null))
                .optional();
    }

    /** Returns true only for the single caller that consumed the token. */
    public boolean markUsed(String tokenHash) {
        return jdbc.sql("update password_reset_token set used_at = now() where token_hash = :h and used_at is null")
                .param("h", tokenHash).update() == 1;
    }
}
