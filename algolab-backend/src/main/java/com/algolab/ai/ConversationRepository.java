package com.algolab.ai;

import com.algolab.config.Db;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ConversationRepository {
    private final JdbcClient jdbc;

    public ConversationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public UUID create(UUID userId) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        jdbc.sql("insert into assistant_conversation (id, user_id, created_at, updated_at) values (:id, :u, :n, :n)")
                .param("id", id).param("u", userId).param("n", Db.ts(now)).update();
        return id;
    }

    public boolean ownedBy(UUID userId, UUID conversationId) {
        Integer n = jdbc.sql("select count(*) from assistant_conversation where id = :id and user_id = :u")
                .param("id", conversationId).param("u", userId).query(Integer.class).single();
        return n != null && n > 0;
    }

    public List<LlmClient.Message> recent(UUID conversationId, int limit) {
        return jdbc.sql("select role, content from (select id, role, content from assistant_message where conversation_id = :c order by id desc limit :n) t order by id")
                .param("c", conversationId).param("n", limit)
                .query((rs, i) -> new LlmClient.Message(rs.getString("role"), rs.getString("content"))).list();
    }

    public void add(UUID conversationId, String role, String content) {
        jdbc.sql("insert into assistant_message (conversation_id, role, content, created_at) values (:c, :r, :t, :n)")
                .param("c", conversationId).param("r", role).param("t", content).param("n", Db.ts(Instant.now())).update();
        jdbc.sql("update assistant_conversation set updated_at = :n where id = :c")
                .param("n", Db.ts(Instant.now())).param("c", conversationId).update();
    }

    public int countUserMessagesSince(UUID userId, Instant since) {
        Integer n = jdbc.sql("select count(*) from assistant_message m join assistant_conversation c on c.id = m.conversation_id "
                        + "where c.user_id = :u and m.role = 'user' and m.created_at >= :s")
                .param("u", userId).param("s", Db.ts(since)).query(Integer.class).single();
        return n == null ? 0 : n;
    }
}
