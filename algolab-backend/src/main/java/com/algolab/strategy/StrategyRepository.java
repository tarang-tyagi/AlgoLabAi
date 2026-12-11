package com.algolab.strategy;

import com.algolab.config.Db;
import com.algolab.config.Json;
import com.algolab.model.Api.StoredStrategy;
import com.algolab.model.Api.StrategyConfig;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class StrategyRepository {
    public record Row(StoredStrategy dto, String configJson, String approvedHash) {}

    private static final String COLUMNS = "id, config_json, status, version, approved_config_hash, last_backtest_id, created_at, updated_at";
    private final JdbcClient jdbc;
    private final Json json;

    public StrategyRepository(JdbcClient jdbc, Json json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    private Row map(ResultSet rs, int i) throws SQLException {
        String cfgJson = rs.getString("config_json");
        UUID last = rs.getObject("last_backtest_id", UUID.class);
        StoredStrategy dto = new StoredStrategy(
                rs.getObject("id", UUID.class).toString(), json.read(cfgJson, StrategyConfig.class), rs.getString("status"),
                rs.getInt("version"), Db.iso(Db.instant(rs, "created_at")), Db.iso(Db.instant(rs, "updated_at")),
                last == null ? null : last.toString());
        return new Row(dto, cfgJson, rs.getString("approved_config_hash"));
    }

    public List<StoredStrategy> findAll(UUID userId) {
        return jdbc.sql("select " + COLUMNS + " from strategy where user_id = :u order by updated_at desc")
                .param("u", userId).query(this::map).list().stream().map(Row::dto).toList();
    }

    public Optional<Row> find(UUID userId, UUID id) {
        return jdbc.sql("select " + COLUMNS + " from strategy where user_id = :u and id = :id")
                .param("u", userId).param("id", id).query(this::map).optional();
    }

    public void insert(UUID userId, UUID id, String configJson, String status, Instant approvedAt, String approvedHash, Instant now) {
        jdbc.sql("insert into strategy (id, user_id, config_json, status, version, approved_at, approved_config_hash, created_at, updated_at) "
                        + "values (:id, :u, :c, :s, 1, :aa, :ah, :now, :now)")
                .param("id", id).param("u", userId).param("c", configJson).param("s", status)
                .param("aa", Db.ts(approvedAt), Types.TIMESTAMP_WITH_TIMEZONE).param("ah", approvedHash, Types.VARCHAR)
                .param("now", Db.ts(now)).update();
    }

    public void update(UUID userId, UUID id, String configJson, String status, int version, Instant approvedAt, String approvedHash, Instant now) {
        jdbc.sql("update strategy set config_json = :c, status = :s, version = :v, approved_at = :aa, approved_config_hash = :ah, updated_at = :now "
                        + "where id = :id and user_id = :u")
                .param("c", configJson).param("s", status).param("v", version)
                .param("aa", Db.ts(approvedAt), Types.TIMESTAMP_WITH_TIMEZONE).param("ah", approvedHash, Types.VARCHAR)
                .param("now", Db.ts(now)).param("id", id).param("u", userId).update();
    }

    public boolean delete(UUID userId, UUID id) {
        return jdbc.sql("delete from strategy where id = :id and user_id = :u").param("id", id).param("u", userId).update() == 1;
    }

    public void setLastBacktest(UUID userId, UUID strategyId, UUID runId) {
        jdbc.sql("update strategy set last_backtest_id = :r where id = :id and user_id = :u")
                .param("r", runId).param("id", strategyId).param("u", userId).update();
    }
}
