package com.algolab.auth;

import com.algolab.config.Db;
import java.sql.Types;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AuditRepository {
    private final JdbcClient jdbc;

    public AuditRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Keep detail free of passwords, tokens, and prompt text. */
    public void record(UUID userId, String event, String detail) {
        jdbc.sql("insert into audit_event (user_id, event, detail) values (:u, :e, :d)")
                .param("u", userId, Types.OTHER).param("e", event).param("d", detail, Types.VARCHAR).update();
    }

    public int countSince(UUID userId, String event, Instant since) {
        Integer n = jdbc.sql("select count(*) from audit_event where user_id = :u and event = :e and created_at >= :s")
                .param("u", userId).param("e", event).param("s", Db.ts(since)).query(Integer.class).single();
        return n == null ? 0 : n;
    }
}
