package com.algolab.engine;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class IndicatorsTest {
    @Test
    void smaIsUndefinedDuringWarmUpThenAveragesTheWindow() {
        double[] sma = Indicators.sma(new double[] {1, 2, 3, 4, 5}, 3);
        assertTrue(Double.isNaN(sma[0]) && Double.isNaN(sma[1]));
        assertEquals(2.0, sma[2], 1e-12);
        assertEquals(3.0, sma[3], 1e-12);
        assertEquals(4.0, sma[4], 1e-12);
    }

    @Test
    void emaIsSeededWithTheSimpleAverageThenSmoothed() {
        double[] ema = Indicators.ema(new double[] {1, 2, 3, 4, 5}, 3);
        assertTrue(Double.isNaN(ema[1]));
        assertEquals(2.0, ema[2], 1e-12); // mean of 1, 2, 3
        assertEquals(3.0, ema[3], 1e-12); // alpha 0.5: 0.5*4 + 0.5*2
        assertEquals(4.0, ema[4], 1e-12);
    }

    @Test
    void rsiMatchesAnIndependentSumFormOfWildersSmoothing() {
        double[] closes = {44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28,
                46.28, 46.00, 46.03, 46.41, 46.22, 45.64, 46.21, 46.25, 45.71, 46.45, 45.78, 45.35, 44.03, 44.18, 44.22, 44.57};
        int n = 14;
        double[] rsi = Indicators.rsi(closes, n);
        // Reference: smooth running SUMS (S = S - S/n + x) instead of averages. RSI is scale-invariant, so it must agree.
        double gains = 0;
        double losses = 0;
        for (int i = 1; i <= n; i++) {
            double d = closes[i] - closes[i - 1];
            gains += Math.max(d, 0);
            losses += Math.max(-d, 0);
        }
        assertEquals(100 - 100 / (1 + gains / losses), rsi[n], 1e-9);
        for (int i = n + 1; i < closes.length; i++) {
            double d = closes[i] - closes[i - 1];
            gains = gains - gains / n + Math.max(d, 0);
            losses = losses - losses / n + Math.max(-d, 0);
            assertEquals(100 - 100 / (1 + gains / losses), rsi[i], 1e-9, "index " + i);
        }
        for (int i = n; i < closes.length; i++) assertTrue(rsi[i] >= 0 && rsi[i] <= 100);
    }

    @Test
    void rsiIsHundredWhenThereAreOnlyGains() {
        double[] up = new double[20];
        for (int i = 0; i < up.length; i++) up[i] = 10 + i;
        assertEquals(100.0, Indicators.rsi(up, 14)[19], 1e-12);
    }
}
