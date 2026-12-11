package com.algolab.engine;

import com.algolab.model.Api.BacktestMetrics;
import java.util.List;

/** Official metrics. Everything is derived from the same trades and equity curve the API returns. */
public final class MetricsCalculator {
    private MetricsCalculator() {}

    public static double[] drawdownPct(double[] equity, double initialCapital) {
        double[] dd = new double[equity.length];
        double peak = initialCapital;
        for (int i = 0; i < equity.length; i++) {
            peak = Math.max(peak, equity[i]);
            dd[i] = (equity[i] - peak) / peak * 100.0;
        }
        return dd;
    }

    public static BacktestMetrics compute(List<Simulator.TradeRow> trades, double[] equity, double initialCapital, Double benchmarkReturnPct) {
        double gross = 0;
        double costs = 0;
        double wins = 0;
        double losses = 0;
        int winners = 0;
        boolean anyLoss = false;
        for (Simulator.TradeRow t : trades) {
            gross += t.gross();
            costs += t.costs();
            if (t.net() > 0) {
                winners++;
                wins += t.net();
            } else if (t.net() < 0) {
                anyLoss = true;
                losses += -t.net();
            }
        }
        double net = gross - costs;
        double minDd = 0;
        for (double d : drawdownPct(equity, initialCapital)) minDd = Math.min(minDd, d);
        int count = trades.size();
        return new BacktestMetrics(
                initialCapital,
                initialCapital + net,
                gross,
                costs,
                net,
                net / initialCapital * 100.0,
                minDd,
                count == 0 ? null : winners * 100.0 / count,
                count,
                anyLoss ? wins / losses : null,
                benchmarkReturnPct);
    }
}
