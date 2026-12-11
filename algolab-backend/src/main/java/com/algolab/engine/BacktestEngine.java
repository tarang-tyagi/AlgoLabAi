package com.algolab.engine;

import com.algolab.model.Api.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.TreeSet;
import org.springframework.stereotype.Component;

/**
 * Deterministic backtest. The same configuration, settings, and bars always give the same output.
 * No randomness and no wall-clock reads happen in here.
 */
@Component
public class BacktestEngine {
    public static final int MAX_CURVE_POINTS = 2000;

    public record Result(List<Trade> trades, List<EquityPoint> curve, BacktestMetrics metrics, String dataFingerprint, int skippedTrades) {}

    public Result run(String runId, StrategyConfig config, SimulationSettings settings, List<Bar> bars, List<Bar> benchmarkBars) {
        SignalEvaluator evaluator = new SignalEvaluator(bars);
        boolean[] entry = evaluator.evaluate(config.entry());
        boolean[] exit = evaluator.evaluate(config.exit());
        Double stop = enabled(config.stopLoss()) ? config.stopLoss().percent() : null;
        Double take = enabled(config.takeProfit()) ? config.takeProfit().percent() : null;

        Simulator.Result sim = Simulator.run(bars, entry, exit, stop, take, settings);
        double initial = settings.initialCapital();
        double[] drawdown = MetricsCalculator.drawdownPct(sim.equity(), initial);
        double[] benchmark = benchmarkEquity(bars, benchmarkBars, initial);
        Double benchmarkReturn = benchmark == null ? null : (benchmark[benchmark.length - 1] / initial - 1) * 100.0;

        BacktestMetrics metrics = MetricsCalculator.compute(sim.trades(), sim.equity(), initial, benchmarkReturn);

        List<EquityPoint> curve = new ArrayList<>();
        for (int i : sampleIndices(drawdown, bars.size())) {
            curve.add(new EquityPoint(bars.get(i).ts().toString(), sim.equity()[i], benchmark == null ? null : benchmark[i], drawdown[i]));
        }
        List<Trade> trades = new ArrayList<>();
        for (Simulator.TradeRow t : sim.trades()) {
            trades.add(new Trade(runId + "-t" + t.number(), t.number(), bars.get(t.entryIndex()).ts().toString(), bars.get(t.exitIndex()).ts().toString(),
                    "long", t.entryPrice(), t.exitPrice(), t.quantity(), t.gross(), t.costs(), t.net(), t.returnPct(), t.reason()));
        }
        return new Result(trades, curve, metrics, fingerprint(bars, benchmarkBars), sim.skippedTrades());
    }

    private static boolean enabled(OptionalRule r) {
        return r != null && Boolean.TRUE.equals(r.enabled()) && r.percent() != null;
    }

    /** Buy and hold of the benchmark from the first bar, aligned to the strategy's bars by as-of timestamp. Null when unavailable. */
    static double[] benchmarkEquity(List<Bar> bars, List<Bar> bench, double initial) {
        if (bench == null || bench.isEmpty()) return null;
        double[] out = new double[bars.size()];
        int j = -1;
        double units = 0;
        for (int i = 0; i < bars.size(); i++) {
            while (j + 1 < bench.size() && !bench.get(j + 1).ts().isAfter(bars.get(i).ts())) j++;
            if (j < 0) return null;
            if (i == 0) units = initial / bench.get(j).close();
            out[i] = units * bench.get(j).close();
        }
        return out;
    }

    /** Keeps at most MAX_CURVE_POINTS, always including the first point, last point, and the deepest drawdown. */
    static List<Integer> sampleIndices(double[] drawdown, int n) {
        TreeSet<Integer> keep = new TreeSet<>();
        if (n <= MAX_CURVE_POINTS) {
            for (int i = 0; i < n; i++) keep.add(i);
        } else {
            int step = (int) Math.ceil(n / (double) (MAX_CURVE_POINTS - 3));
            for (int i = 0; i < n; i += step) keep.add(i);
            keep.add(0);
            keep.add(n - 1);
            int trough = 0;
            for (int i = 1; i < n; i++) if (drawdown[i] < drawdown[trough]) trough = i;
            keep.add(trough);
        }
        return new ArrayList<>(keep);
    }

    static String fingerprint(List<Bar> bars, List<Bar> bench) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (List<Bar> series : List.of(bars, bench == null ? List.<Bar>of() : bench)) {
                for (Bar b : series) {
                    md.update((b.ts() + "|" + b.open() + "|" + b.high() + "|" + b.low() + "|" + b.close() + "|" + b.volume() + ";")
                            .getBytes(StandardCharsets.UTF_8));
                }
                md.update((byte) '#');
            }
            return HexFormat.of().formatHex(md.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
