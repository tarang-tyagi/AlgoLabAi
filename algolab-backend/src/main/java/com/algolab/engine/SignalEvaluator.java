package com.algolab.engine;

import com.algolab.model.Api.*;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Evaluates entry and exit groups on completed bars. A signal is false while any input is undefined (warm-up). */
public final class SignalEvaluator {
    private final double[] open;
    private final double[] high;
    private final double[] low;
    private final double[] close;
    private final Map<String, double[]> cache = new HashMap<>();

    public SignalEvaluator(List<Bar> bars) {
        int n = bars.size();
        open = new double[n];
        high = new double[n];
        low = new double[n];
        close = new double[n];
        for (int i = 0; i < n; i++) {
            Bar b = bars.get(i);
            open[i] = b.open();
            high[i] = b.high();
            low[i] = b.low();
            close[i] = b.close();
        }
    }

    public boolean[] evaluate(ConditionGroup group) {
        boolean[] out = new boolean[close.length];
        if (group == null || group.conditions() == null || group.conditions().isEmpty()) return out;
        boolean and = "AND".equals(group.operator());
        for (int t = 0; t < out.length; t++) {
            boolean acc = and;
            for (Condition c : group.conditions()) {
                boolean v = test(c, t);
                acc = and ? (acc && v) : (acc || v);
            }
            out[t] = acc;
        }
        return out;
    }

    private boolean test(Condition c, int t) {
        return switch (c) {
            case CompareCondition x -> compare(value(x.left(), t), x.op(), value(x.right(), t));
            case CrossoverCondition x -> {
                if (t < 1) yield false;
                double f0 = value(x.fast(), t - 1);
                double f1 = value(x.fast(), t);
                double s0 = value(x.slow(), t - 1);
                double s1 = value(x.slow(), t);
                yield crossed(f0, f1, s0, s1, x.direction());
            }
            case RsiCrossCondition x -> {
                if (t < 1) yield false;
                double[] rsi = series("rsi", x.period().intValue());
                yield crossed(rsi[t - 1], rsi[t], x.level(), x.level(), x.direction());
            }
        };
    }

    /** Above: previous value at or below the line and current value above it. Below mirrors this. */
    static boolean crossed(double a0, double a1, double b0, double b1, String direction) {
        if (Double.isNaN(a0) || Double.isNaN(a1) || Double.isNaN(b0) || Double.isNaN(b1)) return false;
        return "above".equals(direction) ? (a0 <= b0 && a1 > b1) : (a0 >= b0 && a1 < b1);
    }

    private static boolean compare(double l, String op, double r) {
        if (Double.isNaN(l) || Double.isNaN(r)) return false;
        return switch (op) {
            case "gt" -> l > r;
            case "gte" -> l >= r;
            case "lt" -> l < r;
            case "lte" -> l <= r;
            default -> false;
        };
    }

    private double value(Operand o, int t) {
        return switch (o) {
            case PriceOperand p -> switch (p.field()) {
                case "open" -> open[t];
                case "high" -> high[t];
                case "low" -> low[t];
                default -> close[t];
            };
            case SmaOperand s -> series("sma", s.period().intValue())[t];
            case EmaOperand e -> series("ema", e.period().intValue())[t];
            case RsiOperand r -> series("rsi", r.period().intValue())[t];
            case ValueOperand v -> v.value();
        };
    }

    private double[] series(String kind, int period) {
        return cache.computeIfAbsent(kind + ":" + period, k -> switch (kind) {
            case "sma" -> Indicators.sma(close, period);
            case "ema" -> Indicators.ema(close, period);
            default -> Indicators.rsi(close, period);
        });
    }
}
