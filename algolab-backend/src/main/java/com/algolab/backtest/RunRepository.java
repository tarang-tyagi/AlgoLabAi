package com.algolab.backtest;

import com.algolab.config.Db;
import com.algolab.config.Json;
import com.algolab.model.Api.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class RunRepository {
    private static final String RUN_COLUMNS = "id, strategy_id, strategy_name, config_json, settings_json, instrument, market, timeframe, "
            + "start_date, end_date, status, error, created_at, currency, benchmark_symbol, data_provider, engine_version, metrics_json";

    private final JdbcClient jdbc;
    private final JdbcTemplate template;
    private final Json json;

    public RunRepository(JdbcClient jdbc, JdbcTemplate template, Json json) {
        this.jdbc = jdbc;
        this.template = template;
        this.json = json;
    }

    public void insertRun(UUID userId, BacktestRun run, String fingerprint) {
        UUID strategyId = run.strategyId() == null ? null : UUID.fromString(run.strategyId());
        jdbc.sql("insert into backtest_run (id, user_id, strategy_id, strategy_name, config_json, settings_json, instrument, market, timeframe, "
                        + "start_date, end_date, status, error, currency, benchmark_symbol, data_provider, engine_version, data_fingerprint, metrics_json, created_at) "
                        + "values (:id, :u, :sid, :sname, :cfg, :set, :inst, :mkt, :tf, :sd, :ed, :status, :err, :cur, :bench, :prov, :eng, :fp, :met, :created)")
                .param("id", UUID.fromString(run.id())).param("u", userId).param("sid", strategyId, Types.OTHER)
                .param("sname", run.strategyName()).param("cfg", json.write(run.config())).param("set", json.write(run.settings()))
                .param("inst", run.instrument()).param("mkt", run.market()).param("tf", run.timeframe())
                .param("sd", LocalDate.parse(run.startDate())).param("ed", LocalDate.parse(run.endDate()))
                .param("status", run.status()).param("err", run.error(), Types.VARCHAR).param("cur", run.currency(), Types.VARCHAR)
                .param("bench", run.benchmarkSymbol(), Types.VARCHAR).param("prov", run.dataProvider(), Types.VARCHAR)
                .param("eng", run.engineVersion()).param("fp", fingerprint, Types.VARCHAR)
                .param("met", run.metrics() == null ? null : json.write(run.metrics()), Types.VARCHAR)
                .param("created", Db.ts(Instant.parse(run.createdAt())))
                .update();
    }

    public void insertTrades(UUID runId, List<Trade> trades) {
        template.batchUpdate("insert into trade (run_id, trade_number, entry_ts, exit_ts, side, entry_price, exit_price, quantity, gross_pnl, costs, net_pnl, return_pct, exit_reason) "
                + "values (?,?,?,?,?,?,?,?,?,?,?,?,?)", trades, 500, (ps, t) -> {
            ps.setObject(1, runId);
            ps.setInt(2, t.number());
            ps.setObject(3, Db.ts(Instant.parse(t.entryDate())));
            ps.setObject(4, Db.ts(Instant.parse(t.exitDate())));
            ps.setString(5, t.side());
            ps.setDouble(6, t.entryPrice());
            ps.setDouble(7, t.exitPrice());
            ps.setDouble(8, t.quantity());
            ps.setDouble(9, t.grossPnl());
            ps.setDouble(10, t.costs());
            ps.setDouble(11, t.netPnl());
            ps.setDouble(12, t.returnPct());
            ps.setString(13, t.exitReason());
        });
    }

    public void insertCurve(UUID runId, List<EquityPoint> points) {
        int[] seq = {0};
        template.batchUpdate("insert into equity_point (run_id, seq, ts, equity, benchmark_equity, drawdown_pct) values (?,?,?,?,?,?)", points, 500, (ps, p) -> {
            ps.setObject(1, runId);
            ps.setInt(2, seq[0]++);
            ps.setObject(3, Db.ts(Instant.parse(p.date())));
            ps.setDouble(4, p.equity());
            if (p.benchmarkEquity() == null) ps.setNull(5, Types.DOUBLE); else ps.setDouble(5, p.benchmarkEquity());
            if (p.drawdownPct() == null) ps.setNull(6, Types.DOUBLE); else ps.setDouble(6, p.drawdownPct());
        });
    }

    private BacktestRun mapRun(ResultSet rs, int i) throws SQLException {
        UUID strategyId = rs.getObject("strategy_id", UUID.class);
        String metrics = rs.getString("metrics_json");
        return new BacktestRun(
                rs.getObject("id", UUID.class).toString(), strategyId == null ? null : strategyId.toString(), rs.getString("strategy_name"),
                json.read(rs.getString("config_json"), StrategyConfig.class), json.read(rs.getString("settings_json"), SimulationSettings.class),
                rs.getString("instrument"), rs.getString("market"), rs.getString("timeframe"),
                rs.getObject("start_date", LocalDate.class).toString(), rs.getObject("end_date", LocalDate.class).toString(),
                rs.getString("status"), rs.getString("error"), Db.iso(Db.instant(rs, "created_at")), rs.getString("currency"),
                rs.getString("benchmark_symbol"), rs.getString("data_provider"), rs.getString("engine_version"), false,
                metrics == null ? null : json.read(metrics, BacktestMetrics.class));
    }

    public List<BacktestRun> list(UUID userId, int limit) {
        return jdbc.sql("select " + RUN_COLUMNS + " from backtest_run where user_id = :u order by created_at desc limit :n")
                .param("u", userId).param("n", limit).query(this::mapRun).list();
    }

    public Optional<BacktestRun> find(UUID userId, UUID id) {
        return jdbc.sql("select " + RUN_COLUMNS + " from backtest_run where user_id = :u and id = :id")
                .param("u", userId).param("id", id).query(this::mapRun).optional();
    }

    public List<Trade> trades(UUID runId) {
        return jdbc.sql("select trade_number, entry_ts, exit_ts, side, entry_price, exit_price, quantity, gross_pnl, costs, net_pnl, return_pct, exit_reason "
                        + "from trade where run_id = :r order by trade_number")
                .param("r", runId)
                .query((rs, i) -> new Trade(runId + "-t" + rs.getInt("trade_number"), rs.getInt("trade_number"),
                        Db.iso(Db.instant(rs, "entry_ts")), Db.iso(Db.instant(rs, "exit_ts")), rs.getString("side"),
                        rs.getDouble("entry_price"), rs.getDouble("exit_price"), rs.getDouble("quantity"), rs.getDouble("gross_pnl"),
                        rs.getDouble("costs"), rs.getDouble("net_pnl"), rs.getDouble("return_pct"), rs.getString("exit_reason")))
                .list();
    }

    public List<EquityPoint> curve(UUID runId) {
        return jdbc.sql("select ts, equity, benchmark_equity, drawdown_pct from equity_point where run_id = :r order by seq")
                .param("r", runId)
                .query((rs, i) -> new EquityPoint(Db.iso(Db.instant(rs, "ts")), rs.getDouble("equity"),
                        (Double) rs.getObject("benchmark_equity"), (Double) rs.getObject("drawdown_pct")))
                .list();
    }
}
