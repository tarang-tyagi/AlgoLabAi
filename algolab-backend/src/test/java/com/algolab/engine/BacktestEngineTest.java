package com.algolab.engine;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.algolab.model.Api.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class BacktestEngineTest {
    private final BacktestEngine engine = new BacktestEngine();
    private static final OptionalRule NO_STOP = new OptionalRule(false, 5.0);

    private static List<Bar> bars(double[][] ohlc) {
        List<Bar> out = new ArrayList<>();
        Instant t = Instant.parse("2023-01-02T00:00:00Z");
        for (double[] r : ohlc) {
            out.add(new Bar(t, r[0], r[1], r[2], r[3], null));
            t = t.plusSeconds(86_400);
        }
        return out;
    }

    private static List<Bar> flat(double... closes) {
        double[][] o = new double[closes.length][];
        for (int i = 0; i < closes.length; i++) o[i] = new double[] {closes[i], closes[i], closes[i], closes[i]};
        return bars(o);
    }

    private static Condition closeGt(double v) {
        return new CompareCondition("e", new PriceOperand("close"), "gt", new ValueOperand(v));
    }

    private static Condition closeLt(double v) {
        return new CompareCondition("x", new PriceOperand("close"), "lt", new ValueOperand(v));
    }

    private static StrategyConfig cfg(Condition entry, Condition exit, OptionalRule stop) {
        return new StrategyConfig("t", "", "SPY", "NYSE", "1d", "other", new ConditionGroup("AND", List.of(entry)),
                new ConditionGroup("AND", List.of(exit)), stop, new OptionalRule(false, 10.0),
                new PositionSizing("percent_equity", 100.0), 10000.0, 10.0);
    }

    private static SimulationSettings settings(String timing, double cost, double slippage) {
        return new SimulationSettings(10000.0, new PositionSizing("percent_equity", 100.0), cost, slippage, timing, null);
    }

    private static final List<Bar> SCENARIO = flat(10, 10, 10, 12, 12, 12, 9, 9);

    @Test
    void crossAboveIsDetectedOnlyOnTheCrossingBar() {
        Condition cross = new CrossoverCondition("c", new SmaOperand(2.0), new SmaOperand(3.0), "above");
        boolean[] sig = new SignalEvaluator(flat(5, 4, 3, 4, 5, 6)).evaluate(new ConditionGroup("AND", List.of(cross)));
        assertEquals("[false, false, false, false, true, false]", Arrays.toString(sig));
    }

    @Test
    void nextBarOpenFillsOneBarAfterTheSignal() {
        var r = engine.run("run", cfg(closeGt(11), closeLt(10), NO_STOP), settings("next_bar_open", 0, 0), SCENARIO, List.of());
        assertEquals(1, r.trades().size());
        Trade t = r.trades().get(0);
        assertEquals(12.0, t.entryPrice(), 1e-12);
        assertEquals(9.0, t.exitPrice(), 1e-12);
        assertEquals(833, t.quantity(), 1e-12);
        assertEquals(-2499.0, t.netPnl(), 1e-9);
        assertEquals(SCENARIO.get(4).ts().toString(), t.entryDate()); // signal on bar 3, fill on bar 4
        assertEquals(7501.0, r.metrics().finalEquity(), 1e-9);
        assertEquals(-24.99, r.metrics().maxDrawdownPct(), 1e-9);
        assertEquals(0.0, r.metrics().winRatePct(), 1e-12);
    }

    @Test
    void signalBarCloseFillsOnTheSignalBar() {
        var r = engine.run("run", cfg(closeGt(11), closeLt(10), NO_STOP), settings("signal_bar_close", 0, 0), SCENARIO, List.of());
        assertEquals(SCENARIO.get(3).ts().toString(), r.trades().get(0).entryDate());
        assertEquals(SCENARIO.get(6).ts().toString(), r.trades().get(0).exitDate());
    }

    @Test
    void costsAndSlippageAreChargedPerSideAndCapTheQuantity() {
        var r = engine.run("run", cfg(closeGt(11), closeLt(10), NO_STOP), settings("next_bar_open", 10, 5), SCENARIO, List.of());
        Trade t = r.trades().get(0);
        assertEquals(832, t.quantity(), 1e-12); // 833 would not fit with costs
        assertEquals(-2496.0, t.grossPnl(), 1e-9);
        assertEquals((12.0 * 832 + 9.0 * 832) * 0.0015, t.costs(), 1e-9);
        assertEquals(t.grossPnl() - t.costs(), t.netPnl(), 1e-9);
        assertEquals(r.metrics().grossProfit() - r.metrics().totalCosts(), r.metrics().netProfit(), 1e-9);
    }

    @Test
    void stopLossFillsAtTheStopPriceAndWinsOverTakeProfit() {
        List<Bar> sb = bars(new double[][] {{10, 10, 10, 10}, {12, 12, 12, 12}, {12, 12, 10.5, 11}, {11, 11, 11, 11}});
        var r = engine.run("run", cfg(closeGt(11), closeLt(5), new OptionalRule(true, 10.0)), settings("next_bar_open", 0, 0), sb, List.of());
        Trade t = r.trades().get(0);
        assertEquals(10.8, t.exitPrice(), 1e-12);
        assertEquals("Stop-loss", t.exitReason());
    }

    @Test
    void anOpenPositionIsClosedOnTheLastBar() {
        var r = engine.run("run", cfg(closeGt(11), closeLt(5), NO_STOP), settings("next_bar_open", 0, 0), flat(10, 10, 10, 12, 12, 12), List.of());
        assertEquals("End of test period", r.trades().get(0).exitReason());
    }

    @Test
    void zeroTradesGivesNullRatiosNotZero() {
        var r = engine.run("run", cfg(closeGt(99), closeLt(5), NO_STOP), settings("next_bar_open", 0, 0), SCENARIO, List.of());
        assertEquals(0, r.trades().size());
        assertNull(r.metrics().winRatePct());
        assertNull(r.metrics().profitFactor());
        assertEquals(10000.0, r.metrics().finalEquity(), 1e-12);
    }

    @Test
    void sameInputsGiveIdenticalOutput() {
        var a = engine.run("run", cfg(closeGt(11), closeLt(10), NO_STOP), settings("next_bar_open", 10, 5), SCENARIO, List.of());
        var b = engine.run("run", cfg(closeGt(11), closeLt(10), NO_STOP), settings("next_bar_open", 10, 5), SCENARIO, List.of());
        assertEquals(a.metrics(), b.metrics());
        assertEquals(a.trades(), b.trades());
        assertEquals(a.dataFingerprint(), b.dataFingerprint());
    }

    @Test
    void benchmarkIsBuyAndHoldScaledToInitialCapital() {
        var r = engine.run("run", cfg(closeGt(99), closeLt(5), NO_STOP), settings("next_bar_open", 0, 0), flat(10, 11, 12), flat(100, 110, 120));
        assertEquals(20.0, r.metrics().benchmarkReturnPct(), 1e-9);
        assertEquals(12000.0, r.curve().get(2).benchmarkEquity(), 1e-6);
    }
}
