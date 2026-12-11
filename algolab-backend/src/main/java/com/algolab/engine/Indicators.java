package com.algolab.engine;

import java.util.Arrays;

/** Indicator series. Values are NaN until enough history exists. All functions are deterministic. */
public final class Indicators {
    private Indicators() {}

    public static double[] sma(double[] v, int n) {
        double[] out = new double[v.length];
        Arrays.fill(out, Double.NaN);
        double sum = 0;
        for (int i = 0; i < v.length; i++) {
            sum += v[i];
            if (i >= n) sum -= v[i - n];
            if (i >= n - 1) out[i] = sum / n;
        }
        return out;
    }

    /** Seeded with the simple average of the first n values, then alpha = 2 / (n + 1). */
    public static double[] ema(double[] v, int n) {
        double[] out = new double[v.length];
        Arrays.fill(out, Double.NaN);
        if (v.length < n) return out;
        double seed = 0;
        for (int i = 0; i < n; i++) seed += v[i];
        out[n - 1] = seed / n;
        double alpha = 2.0 / (n + 1);
        for (int i = n; i < v.length; i++) out[i] = alpha * v[i] + (1 - alpha) * out[i - 1];
        return out;
    }

    /** Wilder's RSI. The first value appears at index n. */
    public static double[] rsi(double[] v, int n) {
        double[] out = new double[v.length];
        Arrays.fill(out, Double.NaN);
        if (v.length <= n) return out;
        double gain = 0;
        double loss = 0;
        for (int i = 1; i <= n; i++) {
            double d = v[i] - v[i - 1];
            if (d > 0) gain += d;
            else loss -= d;
        }
        gain /= n;
        loss /= n;
        out[n] = fromAverages(gain, loss);
        for (int i = n + 1; i < v.length; i++) {
            double d = v[i] - v[i - 1];
            gain = (gain * (n - 1) + Math.max(d, 0)) / n;
            loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
            out[i] = fromAverages(gain, loss);
        }
        return out;
    }

    private static double fromAverages(double gain, double loss) {
        if (loss == 0) return gain == 0 ? 50 : 100;
        return 100 - 100 / (1 + gain / loss);
    }
}
