package com.algolab.auth;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    public record UserRecord(UUID id, String email, String name, String passwordHash, String googleSub) {}

    private final JdbcClient jdbc;

    public UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UserRecord> findByEmail(String email) {
        return jdbc.sql("select id, email, name, password_hash, google_sub from app_user where email = :e")
                .param("e", email)
                .query((rs, i) -> new UserRecord(
                        rs.getObject("id", UUID.class),
                        rs.getString("email"),
                        rs.getString("name"),
                        rs.getString("password_hash"),
                        rs.getString("google_sub")))
                .optional();
    }

    public Optional<UserRecord> findByGoogleSub(String googleSub) {
        return jdbc.sql("select id, email, name, password_hash, google_sub from app_user where google_sub = :s")
                .param("s", googleSub)
                .query((rs, i) -> new UserRecord(
                        rs.getObject("id", UUID.class),
                        rs.getString("email"),
                        rs.getString("name"),
                        rs.getString("password_hash"),
                        rs.getString("google_sub")))
                .optional();
    }

    public Optional<UserRecord> findById(UUID id) {
        return jdbc.sql("select id, email, name, password_hash, google_sub from app_user where id = :id")
                .param("id", id)
                .query((rs, i) -> new UserRecord(
                        rs.getObject("id", UUID.class),
                        rs.getString("email"),
                        rs.getString("name"),
                        rs.getString("password_hash"),
                        rs.getString("google_sub")))
                .optional();
    }

    public void insertGoogleUser(UUID id, String googleSub, String email, String name, String termsVersion) {
        Instant now = Instant.now();
        jdbc.sql("""
                insert into app_user (id, google_sub, email, name, password_hash, email_verified_at, accepted_terms_version, accepted_terms_at)
                values (:id, :sub, :e, :n, null, :va, :tv, :ta)
                """)
                .param("id", id)
                .param("sub", googleSub)
                .param("e", email)
                .param("n", name)
                .param("va", com.algolab.config.Db.ts(now))
                .param("tv", termsVersion)
                .param("ta", com.algolab.config.Db.ts(now))
                .update();
    }

    public void linkGoogle(UUID id, String googleSub, String name) {
        jdbc.sql("""
                update app_user
                set google_sub = :sub,
                    name = coalesce(nullif(name, ''), :n),
                    email_verified_at = coalesce(email_verified_at, :va)
                where id = :id
                """)
                .param("sub", googleSub)
                .param("n", name)
                .param("va", com.algolab.config.Db.ts(Instant.now()))
                .param("id", id)
                .update();
    }
}
