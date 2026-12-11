package com.algolab.backtest;

import com.algolab.auth.AuditRepository;
import com.algolab.config.AppProperties;
import com.algolab.engine.BacktestEngine;
import com.algolab.engine.Bar;
import com.algolab.marketdata.MarketDataProvider;
import com.algolab.model.Api.*;
import com.algolab.strategy.StrategyRepository;
import com.algolab.validation.StrategyValidator;
import com.algolab.web.ApiException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class BacktestService {
    private static final Logger log = LoggerFactory.getLogger(BacktestService.class);
    private static final Set<String> TIMINGS = Set.of("next_bar_open", "signal_bar_close");
    private static final int MAX_CONCURRENT_PER_USER = 2;
    private static final int LIST_LIMIT = 500;

    private final StrategyRepository strategies;
    private final RunRepository runs;
    private final MarketDataProvider data;
    private final StrategyValidator validator;
    private final BacktestEngine engine;
    private final AppProperties props;
    private final AuditRepository audit;
    private final TransactionTemplate tx;
    private final ConcurrentHashMap<UUID, AtomicInteger> active = new ConcurrentHashMap<>();

    public BacktestService(StrategyRepository strategies, RunRepository runs, MarketDataProvider data, StrategyValidator validator,
                           BacktestEngine engine, AppProperties props, AuditRepository audit, TransactionTemplate tx) {
        this.strategies = strategies;
        this.runs = runs;
        this.data = data;
        this.validator = validator;
        this.engine = engine;
        this.props = props;
        this.audit = audit;
        this.tx = tx;
    }

    private static ApiException unprocessable(List<ValidationIssue> issues) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, issues.get(0).message(), issues);
    }

    private static ApiException unprocessable(String path, String message) {
        return unprocessable(List.of(new ValidationIssue(path, message)));
    }

    public BacktestRun create(UUID userId, BacktestRequest req) {
        AtomicInteger counter = active.computeIfAbsent(userId, k -> new AtomicInteger());
        if (counter.incrementAndGet() > MAX_CONCURRENT_PER_USER) {
            counter.decrementAndGet();
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "You already have backtests running. Wait for one to finish.");
        }
        try {
            return doCreate(userId, req);
        } finally {
            counter.decrementAndGet();
        }
    }

    private BacktestRun doCreate(UUID userId, BacktestRequest req) {
        if (req == null || req.settings() == null || req.strategyId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "A strategy and simulation settings are required.");
        }
        UUID strategyId;
        try {
            strategyId = UUID.fromString(req.strategyId());
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Strategy not found.");
        }
        var stored = strategies.find(userId, strategyId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Strategy not found."));
        if (!"approved".equals(stored.dto().status())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Only approved strategies can be backtested.");
        }
        List<ValidationIssue> configIssues = validator.validate(stored.dto().config());
        if (!configIssues.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "The strategy configuration is no longer valid. Review and approve it again.", configIssues);
        }

        List<ValidationIssue> issues = new ArrayList<>();
        SimulationSettings s = req.settings();
        String symbol = req.instrument() == null ? "" : req.instrument().trim().toUpperCase(Locale.ROOT);
        if (!StrategyValidator.SYMBOL.matcher(symbol).matches()) issues.add(new ValidationIssue("instrument", "Enter a valid instrument symbol."));
        if (req.timeframe() == null || !props.supportedTimeframes().contains(req.timeframe())) issues.add(new ValidationIssue("timeframe", "Select a supported timeframe."));
        LocalDate start = null;
        LocalDate end = null;
        try {
            start = LocalDate.parse(req.startDate());
        } catch (DateTimeParseException | NullPointerException e) {
            issues.add(new ValidationIssue("startDate", "Choose a valid start date."));
        }
        try {
            end = LocalDate.parse(req.endDate());
        } catch (DateTimeParseException | NullPointerException e) {
            issues.add(new ValidationIssue("endDate", "Choose a valid end date."));
        }
        boolean intraday = "15m".equals(req.timeframe());
        if (start != null && end != null && (intraday ? start.isAfter(end) : !start.isBefore(end))) {
            issues.add(new ValidationIssue("endDate", intraday ? "The end date must be on or after the start date." : "The end date must be after the start date."));
        }
        if (end != null && end.isAfter(LocalDate.now(ZoneId.of("Asia/Kolkata")))) issues.add(new ValidationIssue("endDate", "The end date cannot be in the future."));
        if (!StrategyValidator.inRange(s.initialCapital(), 100, 1_000_000_000)) issues.add(new ValidationIssue("settings.initialCapital", "Enter an amount between 100 and 1,000,000,000."));
        validator.validateSizing("settings.positionSizing", s.positionSizing(), issues);
        if (!StrategyValidator.inRange(s.transactionCostBps(), 0, 1000)) issues.add(new ValidationIssue("settings.transactionCostBps", "Enter 0 to 1000 basis points."));
        if (!StrategyValidator.inRange(s.slippageBps(), 0, 1000)) issues.add(new ValidationIssue("settings.slippageBps", "Enter 0 to 1000 basis points."));
        if (s.executionTiming() == null || !TIMINGS.contains(s.executionTiming())) issues.add(new ValidationIssue("settings.executionTiming", "Choose a supported execution timing."));
        String benchmark = s.benchmarkSymbol() == null || s.benchmarkSymbol().isBlank() ? null : s.benchmarkSymbol().trim().toUpperCase(Locale.ROOT);
        if (benchmark != null && !StrategyValidator.SYMBOL.matcher(benchmark).matches()) issues.add(new ValidationIssue("settings.benchmarkSymbol", "Enter a valid benchmark symbol."));
        if (!issues.isEmpty()) throw unprocessable(issues);

        InstrumentInfo info = data.find(symbol).orElseThrow(() -> unprocessable("instrument", "No data is available for " + symbol + "."));
        var range = data.coverage(info.symbol(), req.timeframe())
                .orElseThrow(() -> unprocessable("timeframe", info.symbol() + " has no " + req.timeframe() + " data."));
        if (start.isBefore(range.start())) {
            String msg = intraday
                    ? "15-minute intraday data for " + info.symbol() + " starts on " + range.start() + " (Yahoo Finance ~60-day intraday limit). Choose a later start date or use Daily (1d) for a yearly backtest."
                    : "Data for " + info.symbol() + " starts on " + range.start() + ".";
            throw unprocessable("startDate", msg);
        }
        if (end.isAfter(range.end())) throw unprocessable("endDate", "Data for " + info.symbol() + " ends on " + range.end() + ".");

        List<Bar> bars = data.bars(info.symbol(), req.timeframe(), start, end);
        if (bars.size() < 2) throw unprocessable("startDate", "There is not enough data in this period to run a backtest.");
        if (bars.size() > props.backtest().maxCandles()) {
            throw unprocessable("endDate", "This period has " + bars.size() + " bars. The limit is " + props.backtest().maxCandles() + ". Choose a shorter period.");
        }
        List<Bar> benchBars = List.of();
        if (benchmark != null) {
            if (data.find(benchmark).isEmpty() || data.coverage(benchmark, req.timeframe()).isEmpty()) {
                throw unprocessable("settings.benchmarkSymbol", "No " + req.timeframe() + " data is available for benchmark " + benchmark + ".");
            }
            benchBars = data.bars(benchmark, req.timeframe(), start, end);
        }

        SimulationSettings settings = new SimulationSettings(s.initialCapital(), s.positionSizing(), s.transactionCostBps(), s.slippageBps(), s.executionTiming(), benchmark);
        UUID runId = UUID.randomUUID();
        Instant now = Instant.now();
        StrategyConfig config = stored.dto().config();
        String provider = data.name();
        String engineVersion = props.engineVersion();

        BacktestEngine.Result result;
        try {
            result = engine.run(runId.toString(), config, settings, bars, benchBars);
        } catch (RuntimeException e) {
            log.error("Backtest engine failed for strategy {}", strategyId, e);
            BacktestRun failed = new BacktestRun(runId.toString(), strategyId.toString(), config.name(), config, settings, info.symbol(), info.market(),
                    req.timeframe(), start.toString(), end.toString(), "failed", "The simulation failed unexpectedly. No result was produced.", now.toString(),
                    info.currency(), benchmark, provider, engineVersion, false, null);
            tx.executeWithoutResult(status -> runs.insertRun(userId, failed, null));
            return failed;
        }

        BacktestRun run = new BacktestRun(runId.toString(), strategyId.toString(), config.name(), config, settings, info.symbol(), info.market(),
                req.timeframe(), start.toString(), end.toString(), "completed", null, now.toString(), info.currency(), benchmark, provider,
                engineVersion, false, result.metrics());
        tx.executeWithoutResult(status -> {
            runs.insertRun(userId, run, result.dataFingerprint());
            runs.insertTrades(runId, result.trades());
            runs.insertCurve(runId, result.curve());
            strategies.setLastBacktest(userId, strategyId, runId);
        });
        audit.record(userId, "backtest.run", runId.toString());
        return run;
    }

    public List<BacktestRun> list(UUID userId) {
        return runs.list(userId, LIST_LIMIT);
    }

    private UUID ownedRun(UUID userId, String id) {
        try {
            UUID uuid = UUID.fromString(id);
            if (runs.find(userId, uuid).isPresent()) return uuid;
        } catch (IllegalArgumentException ignored) {
            // falls through to not found
        }
        throw new ApiException(HttpStatus.NOT_FOUND, "Backtest not found.");
    }

    public BacktestRun get(UUID userId, String id) {
        return runs.find(userId, ownedRun(userId, id)).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Backtest not found."));
    }

    public List<Trade> trades(UUID userId, String id) {
        return runs.trades(ownedRun(userId, id));
    }

    public List<EquityPoint> curve(UUID userId, String id) {
        return runs.curve(ownedRun(userId, id));
    }
}
